/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument -- supertest bodies are untyped by design */
// Cormier RMS — encaissement of a fiche (étape 2d: D-003, D-004, D-015),
// against a REAL, migrated + seeded Postgres. Opt-in:
//   CORMIER_POS_E2E=1 DATABASE_URL=... JWT_SECRET=x npx jest --config ./test/jest-e2e.json --runInBand cormier-billing
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';

const run = process.env.CORMIER_POS_E2E ? describe : describe.skip;
const BRANCH = 'demo-branch';
const q = `?branchId=${BRANCH}`;
const tag = randomUUID().slice(0, 6);
const rid = () => `test-${randomUUID()}`;
const r2 = (n: number) => Math.round(n * 100) / 100;

run('Cormier: encaissement (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let owner: ReturnType<typeof request.agent>;
  let cashier: ReturnType<typeof request.agent>;
  let waiter: ReturnType<typeof request.agent>;
  let items: { id: string; p: number }[];
  let cid: string;
  let rate: number;

  const agentFor = async (role: string) => {
    const roles = (await owner.get('/api/v1/users/roles').expect(200)).body as {
      id: string;
      name: string;
    }[];
    const email = `${role.toLowerCase()}-bill-${tag}@demo.local`;
    await owner
      .post('/api/v1/users')
      .send({
        name: `${role} ${tag}`,
        email,
        password: 'Password123!',
        roleId: roles.find((r) => r.name === role)!.id,
        branchIds: [BRANCH],
      })
      .expect(201);
    const a = request.agent(app.getHttpServer());
    await a
      .post('/api/v1/auth/login')
      .send({ email, password: 'Password123!' })
      .expect(201);
    return a;
  };
  const account = async () =>
    (await owner.get(`/api/v1/cormier/pos/bootstrap${q}`).expect(200)).body
      .accounts[cid];
  const send = (lines: { pid: string; q: number }[]) =>
    waiter
      .post(`/api/v1/cormier/pos/customers/${cid}/rounds${q}`)
      .send({ clientRequestId: rid(), items: lines })
      .expect(201);

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = mod.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api', { exclude: [] });
    await app.init();
    prisma = app.get(PrismaService);
    owner = request.agent(app.getHttpServer());
    await owner
      .post('/api/v1/auth/login')
      .send({ email: 'owner@demo.local', password: 'Password123!' })
      .expect(201);
    cashier = await agentFor('CASHIER');
    waiter = await agentFor('WAITER');
    const boot = (
      await owner.get(`/api/v1/cormier/pos/bootstrap${q}`).expect(200)
    ).body;
    items = boot.menu.filter((m: { p: number }) => m.p > 0);
    cid = (
      await waiter
        .post(`/api/v1/cormier/pos/customers${q}`)
        .send({ name: `Facture ${tag}`, type: 'passage' })
        .expect(201)
    ).body.id;
    await send([
      { pid: items[0].id, q: 20 },
      { pid: items[1].id, q: 10 },
    ]);
    await owner
      .post(`/api/v1/cormier/pos/rates${q}`)
      .send({ usd: 131.5 })
      .expect(201);
    rate = 131.5;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('rate is set by settings.manage only and shown to the POS', async () => {
    await cashier
      .post(`/api/v1/cormier/pos/rates${q}`)
      .send({ usd: 200 })
      .expect(403);
    expect(
      (await owner.get(`/api/v1/cormier/pos/bootstrap${q}`).expect(200)).body
        .rates.usd,
    ).toBe(131.5);
  });

  it('records a partial USD payment in USD with the rate frozen (TEST 06, 07)', async () => {
    const before = (await account()).tt;
    const r = await cashier
      .post(`/api/v1/cormier/pos/customers/${cid}/payments${q}`)
      .send({
        clientRequestId: rid(),
        lines: [{ method: 'Cash USD', currency: 'USD', amount: 10 }],
      })
      .expect(201);
    expect(r.body.closed).toBe(false);
    expect(r.body.tt.due).toBe(r2(before.due - 10 * rate));
    const acc = await account();
    expect(acc.pays).toEqual([
      { m: 'Cash USD', cur: 'USD', amt: 10, htg: 10 * rate },
    ]);
    // Rate changes later do not touch a recorded payment.
    await owner
      .post(`/api/v1/cormier/pos/rates${q}`)
      .send({ usd: 140 })
      .expect(201);
    expect((await account()).pays[0].htg).toBe(10 * rate);
    await owner
      .post(`/api/v1/cormier/pos/rates${q}`)
      .send({ usd: rate })
      .expect(201);
  });

  it('a round can still be added after a partial payment', async () => {
    const before = (await account()).tt.s;
    await send([{ pid: items[0].id, q: 1 }]);
    expect((await account()).tt.s).toBe(r2(before + items[0].p));
  });

  it('discount: waiter refused, cashier capped at 20 %, owner above', async () => {
    const d = (a: typeof owner, value: number) =>
      a
        .post(`/api/v1/cormier/pos/customers/${cid}/discount${q}`)
        .send({ type: 'pct', value, reason: 'Fidélité' });
    await d(waiter, 10).expect(403);
    const big = await d(cashier, 30).expect(403);
    expect(big.body.code ?? big.body.message?.code).toBeDefined();
    await d(cashier, 10).expect(201);
    const acc = await account();
    expect(acc.disc).toMatchObject({ type: 'pct', v: 10, why: 'Fidélité' });
    expect(acc.tt.disc).toBe(r2(acc.tt.s * 0.1));
    await owner
      .delete(`/api/v1/cormier/pos/customers/${cid}/discount${q}`)
      .expect(200);
    expect((await account()).disc).toBeNull();
  });

  it('removing TCA needs tax.exempt, a reason and a document (D-004)', async () => {
    const body = {
      tca: true,
      sc: false,
      reason: 'Organisation exonérée',
      ref: 'ATT-2026-14',
    };
    await cashier
      .post(`/api/v1/cormier/pos/customers/${cid}/tax-exempt${q}`)
      .send(body)
      .expect(403);
    await owner
      .post(`/api/v1/cormier/pos/customers/${cid}/tax-exempt${q}`)
      .send({ ...body, ref: '' })
      .expect(400);
    await owner
      .post(`/api/v1/cormier/pos/customers/${cid}/tax-exempt${q}`)
      .send(body)
      .expect(201);
    const acc = await account();
    expect(acc.tt.tx).toBe(0);
    expect(acc.tt.sc).toBeGreaterThan(0);
    expect(acc.ex).toMatchObject({ tca: true, sc: false, ref: 'ATT-2026-14' });
    await owner
      .delete(`/api/v1/cormier/pos/customers/${cid}/tax-exempt${q}`)
      .expect(200);
    expect((await account()).tt.tx).toBeGreaterThan(0);
  });

  it('card cannot exceed the balance; a method takes only its currencies', async () => {
    const due = (await account()).tt.due;
    await cashier
      .post(`/api/v1/cormier/pos/customers/${cid}/payments${q}`)
      .send({
        clientRequestId: rid(),
        lines: [
          {
            method: 'Carte bancaire',
            currency: 'HTG',
            amount: due + 100,
            reference: 'TPE-1',
          },
        ],
      })
      .expect(400);
    await cashier
      .post(`/api/v1/cormier/pos/customers/${cid}/payments${q}`)
      .send({
        clientRequestId: rid(),
        lines: [{ method: 'MonCash', currency: 'USD', amount: 5 }],
      })
      .expect(400);
  });

  it('settles with card + cash USD + cash HTG, gives change, closes once (TEST 05)', async () => {
    const due = (await account()).tt.due;
    const key = rid();
    const body = {
      clientRequestId: key,
      lines: [
        {
          method: 'Carte bancaire',
          currency: 'HTG',
          amount: 1000,
          reference: 'TPE-42',
        },
        { method: 'Cash USD', currency: 'USD', amount: 5 },
        {
          method: 'Cash HTG',
          currency: 'HTG',
          amount: Math.ceil(due - 1000 - 5 * rate) + 250,
        },
      ],
    };
    const r = await cashier
      .post(`/api/v1/cormier/pos/customers/${cid}/payments${q}`)
      .send(body)
      .expect(201);
    expect(r.body).toMatchObject({ closed: true, duplicate: false });
    expect(r.body.invoiceNo).toMatch(/^F-RMS-\d{4}$/);
    expect(Math.abs(r.body.tt.due)).toBeLessThanOrEqual(0.5);
    // Same request again: nothing recorded twice.
    const again = await cashier
      .post(`/api/v1/cormier/pos/customers/${cid}/payments${q}`)
      .send(body)
      .expect(201);
    expect(again.body).toMatchObject({
      duplicate: true,
      invoiceNo: r.body.invoiceNo,
    });

    const boot = (
      await owner.get(`/api/v1/cormier/pos/bootstrap${q}`).expect(200)
    ).body;
    expect(boot.accounts[cid]).toBeUndefined();
    const inv = boot.closed.find(
      (f: { id: string }) => f.id === r.body.invoiceNo,
    );
    expect(
      inv.pays.find((p: { m: string }) => p.m === 'Rendu monnaie').htg,
    ).toBeLessThan(0);

    const order = await prisma.order.findFirstOrThrow({
      where: { customerId: cid },
      include: { payments: true, cormierPayments: true },
    });
    expect(order.status).toBe('PAID');
    expect(Number(order.totalAmount)).toBe(inv.tot);
    const nodedrPaid = order.payments.reduce((x, p) => x + Number(p.amount), 0);
    const cormierPaid = order.cormierPayments.reduce(
      (x, p) => x + Number(p.amountHtg),
      0,
    );
    expect(r2(nodedrPaid)).toBe(r2(cormierPaid));
    expect(
      order.cormierPayments
        .filter((p) => p.currency === 'USD')
        .every((p) => Number(p.rate) === rate),
    ).toBe(true);
  });

  it('a held round blocks payment', async () => {
    const c2 = (
      await waiter
        .post(`/api/v1/cormier/pos/customers${q}`)
        .send({ name: `Hold ${tag}` })
        .expect(201)
    ).body.id;
    await waiter
      .post(`/api/v1/cormier/pos/customers/${c2}/rounds${q}`)
      .send({ clientRequestId: rid(), items: [{ pid: items[0].id, q: 1 }] })
      .expect(201);
    await waiter
      .post(`/api/v1/cormier/pos/customers/${c2}/rounds${q}`)
      .send({
        clientRequestId: rid(),
        hold: true,
        items: [{ pid: items[1].id, q: 1 }],
      })
      .expect(201);
    await cashier
      .post(`/api/v1/cormier/pos/customers/${c2}/payments${q}`)
      .send({
        clientRequestId: rid(),
        lines: [{ method: 'Cash HTG', currency: 'HTG', amount: 10 }],
      })
      .expect(409);
  });

  it('changes the zone of an open fiche', async () => {
    const c3 = (
      await waiter
        .post(`/api/v1/cormier/pos/customers${q}`)
        .send({ name: `Zone ${tag}` })
        .expect(201)
    ).body.id;
    await waiter
      .post(`/api/v1/cormier/pos/customers/${c3}/rounds${q}`)
      .send({ clientRequestId: rid(), items: [{ pid: items[0].id, q: 1 }] })
      .expect(201);
    const zones = (
      await owner.get(`/api/v1/cormier/pos/bootstrap${q}`).expect(200)
    ).body.zones as string[];
    if (!zones.length) return;
    await waiter
      .post(`/api/v1/cormier/pos/customers/${c3}/zone${q}`)
      .send({ zone: zones[0] })
      .expect(201);
    const boot = (
      await owner.get(`/api/v1/cormier/pos/bootstrap${q}`).expect(200)
    ).body;
    expect(boot.customers.find((c: { id: string }) => c.id === c3).zone).toBe(
      zones[0],
    );
  });
});
