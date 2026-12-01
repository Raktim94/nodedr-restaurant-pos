/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-return -- supertest bodies are untyped by design */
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
  let cashierId: string;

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
    cashierId = (await cashier.get('/api/v1/auth/me').expect(200)).body.user.id;
    // Cash goes through an open register (étape 3a).
    await owner
      .post(`/api/v1/cormier/pos/cash/open${q}`)
      .send({ cashierId, floatHtg: 5000, floatUsd: 100 })
      .expect(201);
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

  describe('caisse (étape 3a)', () => {
    const X = async () =>
      (await cashier.get(`/api/v1/cormier/pos/cash${q}`).expect(200)).body;

    it('only cash.manage opens or reassigns the register', async () => {
      await cashier
        .post(`/api/v1/cormier/pos/cash/open${q}`)
        .send({ cashierId, floatHtg: 0, floatUsd: 0 })
        .expect(403);
      const boot = (
        await cashier.get(`/api/v1/cormier/pos/bootstrap${q}`).expect(200)
      ).body;
      expect(boot.cash).toMatchObject({ open: true, cashierId });
      expect(boot.paylog.length).toBeGreaterThan(0);
    });

    it('expected cash per currency follows cash payments, change and cash in / out', async () => {
      const before = (await X()).x.expected;
      await cashier
        .post(`/api/v1/cormier/pos/cash/move${q}`)
        .send({
          kind: 'out',
          currency: 'HTG',
          amount: 1000,
          reason: 'Achat urgent',
        })
        .expect(201);
      await cashier
        .post(`/api/v1/cormier/pos/cash/move${q}`)
        .send({
          kind: 'in',
          currency: 'USD',
          amount: 20,
          reason: 'Fonds de change',
        })
        .expect(201);
      await cashier
        .post(`/api/v1/cormier/pos/cash/move${q}`)
        .send({ kind: 'nosale', reason: 'Faire de la monnaie' })
        .expect(201);
      await waiter
        .post(`/api/v1/cormier/pos/cash/move${q}`)
        .send({ kind: 'out', currency: 'HTG', amount: 1, reason: 'Essai' })
        .expect(403);
      const after = (await X()).x.expected;
      expect(after.HTG).toBe(r2(before.HTG - 1000));
      expect(after.USD).toBe(r2(before.USD + 20));
    });

    it('a variance needs a reason and a manager; the exact count closes (Z, TEST 21)', async () => {
      const exp = (await X()).x.expected;
      await cashier
        .post(`/api/v1/cormier/pos/cash/close${q}`)
        .send({ countedHtg: exp.HTG - 200, countedUsd: exp.USD })
        .expect(400);
      await cashier
        .post(`/api/v1/cormier/pos/cash/close${q}`)
        .send({
          countedHtg: exp.HTG - 200,
          countedUsd: exp.USD,
          reason: 'Erreur de rendu',
        })
        .expect(403);
      const z = await cashier
        .post(`/api/v1/cormier/pos/cash/close${q}`)
        .send({ countedHtg: exp.HTG, countedUsd: exp.USD })
        .expect(201);
      expect(z.body.z.variance).toEqual({ HTG: 0, USD: 0 });
      expect((await X()).open).toBe(false);
    });

    it('no cash payment while the register is closed', async () => {
      const c4 = (
        await waiter
          .post(`/api/v1/cormier/pos/customers${q}`)
          .send({ name: `Caisse ${tag}` })
          .expect(201)
      ).body.id;
      await waiter
        .post(`/api/v1/cormier/pos/customers/${c4}/rounds${q}`)
        .send({ clientRequestId: rid(), items: [{ pid: items[0].id, q: 1 }] })
        .expect(201);
      const r = await cashier
        .post(`/api/v1/cormier/pos/customers/${c4}/payments${q}`)
        .send({
          clientRequestId: rid(),
          lines: [{ method: 'Cash HTG', currency: 'HTG', amount: 10 }],
        })
        .expect(409);
      expect(JSON.stringify(r.body)).toContain('CASH_CLOSED');
      await cashier
        .post(`/api/v1/cormier/pos/customers/${c4}/payments${q}`)
        .send({
          clientRequestId: rid(),
          lines: [
            {
              method: 'MonCash',
              currency: 'HTG',
              amount: 10,
              reference: 'MC-1',
            },
          ],
        })
        .expect(201);
    });
  });

  describe('comptes de crédit (étape 3b)', () => {
    let company: string;
    let prepaid: string;
    const fiche = async (name: string, qty = 1) => {
      const id = (
        await waiter
          .post(`/api/v1/cormier/pos/customers${q}`)
          .send({ name })
          .expect(201)
      ).body.id;
      await waiter
        .post(`/api/v1/cormier/pos/customers/${id}/rounds${q}`)
        .send({ clientRequestId: rid(), items: [{ pid: items[0].id, q: qty }] })
        .expect(201);
      return id as string;
    };
    const due = async (id: string) =>
      (await owner.get(`/api/v1/cormier/pos/bootstrap${q}`).expect(200)).body
        .accounts[id].tt.due as number;
    const pay = (a: typeof owner, id: string, lines: object[]) =>
      a
        .post(`/api/v1/cormier/pos/customers/${id}/payments${q}`)
        .send({ clientRequestId: rid(), lines });
    const acct = async (id: string) =>
      (
        await owner.get(`/api/v1/cormier/pos/bootstrap${q}`).expect(200)
      ).body.customers.find((c: { id: string }) => c.id === id);

    it('opening an account needs credit.manage', async () => {
      const body = {
        name: `Delta ${tag}`,
        type: 'entreprise',
        limit: 3000,
        terms: 30,
        responsible: 'Comptabilité Delta',
      };
      await cashier
        .post(`/api/v1/cormier/pos/accounts${q}`)
        .send(body)
        .expect(403);
      const r = await owner
        .post(`/api/v1/cormier/pos/accounts${q}`)
        .send(body)
        .expect(201);
      company = r.body.id;
      expect(r.body.code).toMatch(/^CO-\d{4}$/);
      expect(await acct(company)).toMatchObject({
        type: 'entreprise',
        limit: 3000,
        bal: 0,
        cr: { terms: 30, st: 'Actif' },
      });
    });

    it('puts a fiche on a company account (TEST 10); the ledger shows the charge', async () => {
      const c = await fiche(`Invité Delta ${tag}`);
      const d = await due(c);
      const r = await pay(cashier, c, [
        { method: 'Crédit', currency: 'HTG', amount: d, accountId: company },
      ]).expect(201);
      expect(r.body.closed).toBe(true);
      expect((await acct(company)).bal).toBe(d);
      const boot = (
        await owner.get(`/api/v1/cormier/pos/bootstrap${q}`).expect(200)
      ).body;
      expect(
        boot.ledger.filter(
          (e: { acct: string; k: string }) =>
            e.acct === company && e.k === 'charge',
        ),
      ).toHaveLength(1);
    });

    it('over the limit: refused for a cashier, allowed with credit.manage', async () => {
      const c = await fiche(`Gros ${tag}`, 20);
      const d = await due(c);
      const r = await pay(cashier, c, [
        { method: 'Crédit', currency: 'HTG', amount: d, accountId: company },
      ]).expect(403);
      expect(JSON.stringify(r.body)).toContain('CREDIT_LIMIT');
      await pay(owner, c, [
        { method: 'Crédit', currency: 'HTG', amount: d, accountId: company },
      ]).expect(201);
    });

    it('a suspended account refuses every charge', async () => {
      await cashier
        .post(`/api/v1/cormier/pos/accounts/${company}/status${q}`)
        .send({ status: 'Suspendu' })
        .expect(403);
      await owner
        .post(`/api/v1/cormier/pos/accounts/${company}/status${q}`)
        .send({ status: 'Suspendu' })
        .expect(201);
      const c = await fiche(`Suspendu ${tag}`);
      const r = await pay(owner, c, [
        { method: 'Crédit', currency: 'HTG', amount: 1, accountId: company },
      ]).expect(403);
      expect(JSON.stringify(r.body)).toContain('CREDIT_SUSPENDED');
      await owner
        .post(`/api/v1/cormier/pos/accounts/${company}/status${q}`)
        .send({ status: 'Actif' })
        .expect(201);
    });

    it('prepaid: deposit, spend within the balance, refuse beyond', async () => {
      prepaid = (
        await owner
          .post(`/api/v1/cormier/pos/accounts${q}`)
          .send({
            name: `Mariage ${tag}`,
            type: 'prepaid',
            limit: 0,
            terms: 0,
            responsible: 'Mme Joseph',
          })
          .expect(201)
      ).body.id;
      const key = rid();
      await cashier
        .post(`/api/v1/cormier/pos/accounts/${prepaid}/payments${q}`)
        .send({
          clientRequestId: key,
          method: 'Virement',
          amount: 500,
          reference: 'Acompte BNC',
        })
        .expect(201);
      const again = await cashier
        .post(`/api/v1/cormier/pos/accounts/${prepaid}/payments${q}`)
        .send({
          clientRequestId: key,
          method: 'Virement',
          amount: 500,
          reference: 'Acompte BNC',
        })
        .expect(201);
      expect(again.body).toMatchObject({ duplicate: true, bal: -500 });
      // The prepaid customer's own fiche.
      await waiter
        .post(`/api/v1/cormier/pos/customers/${prepaid}/rounds${q}`)
        .send({ clientRequestId: rid(), items: [{ pid: items[0].id, q: 20 }] })
        .expect(201);
      const r = await pay(cashier, prepaid, [
        { method: 'Compte prépayé', currency: 'HTG', amount: 600 },
      ]).expect(400);
      expect(JSON.stringify(r.body)).toContain('PREPAID_INSUFFICIENT');
      await pay(cashier, prepaid, [
        { method: 'Compte prépayé', currency: 'HTG', amount: 400 },
      ]).expect(201);
      expect((await acct(prepaid)).bal).toBe(-100);
    });

    it('cash received on an account goes into the open register', async () => {
      await cashier
        .post(`/api/v1/cormier/pos/accounts/${company}/payments${q}`)
        .send({
          clientRequestId: rid(),
          method: 'Cash HTG',
          amount: 100,
          reference: 'Reçu 12',
        })
        .expect(409);
      await owner
        .post(`/api/v1/cormier/pos/cash/open${q}`)
        .send({ cashierId, floatHtg: 1000, floatUsd: 0 })
        .expect(201);
      const before = (
        await cashier.get(`/api/v1/cormier/pos/cash${q}`).expect(200)
      ).body.x.expected.HTG;
      const bal = (await acct(company)).bal;
      await cashier
        .post(`/api/v1/cormier/pos/accounts/${company}/payments${q}`)
        .send({
          clientRequestId: rid(),
          method: 'Cash HTG',
          amount: 100,
          reference: 'Reçu 12',
        })
        .expect(201);
      expect(
        (await cashier.get(`/api/v1/cormier/pos/cash${q}`).expect(200)).body.x
          .expected.HTG,
      ).toBe(before + 100);
      expect((await acct(company)).bal).toBe(r2(bal - 100));
      const exp = (
        await cashier.get(`/api/v1/cormier/pos/cash${q}`).expect(200)
      ).body.x.expected;
      await cashier
        .post(`/api/v1/cormier/pos/cash/close${q}`)
        .send({ countedHtg: exp.HTG, countedUsd: exp.USD })
        .expect(201);
    });
  });

  describe('annulations avec approbation (étape 3c)', () => {
    let c: string;
    let ownerId: string;
    const boot = async () =>
      (await owner.get(`/api/v1/cormier/pos/bootstrap${q}`).expect(200)).body;
    const voidIt = (a: typeof owner, body: object) =>
      a.post(`/api/v1/cormier/pos/void${q}`).send(body);

    beforeAll(async () => {
      ownerId = (await owner.get('/api/v1/auth/me').expect(200)).body.user.id;
      c = (
        await waiter
          .post(`/api/v1/cormier/pos/customers${q}`)
          .send({ name: `Void ${tag}` })
          .expect(201)
      ).body.id;
      await waiter
        .post(`/api/v1/cormier/pos/customers/${c}/rounds${q}`)
        .send({
          clientRequestId: rid(),
          items: [
            { pid: items[0].id, q: 3 },
            { pid: items[1].id, q: 1 },
          ],
        })
        .expect(201);
    });

    it('a sent item cannot be cancelled without a manager', async () => {
      const line = (await boot()).accounts[c].rounds[0].items[0];
      const r = await voidIt(waiter, {
        target: { lineId: line.lineId, qty: 1 },
        reason: 'Erreur de saisie',
      }).expect(403);
      expect(JSON.stringify(r.body)).toContain('APPROVAL_REQUIRED');
    });

    it('manager PIN on site: wrong PIN refused, right PIN voids part of a line', async () => {
      const acc = (await boot()).accounts[c];
      const line = acc.rounds[0].items.find(
        (l: { pid: string }) => l.pid === items[0].id,
      );
      const before = acc.tt.s;
      await voidIt(waiter, {
        target: { lineId: line.lineId, qty: 1 },
        reason: 'Erreur de saisie',
        approval: { approverId: ownerId, pin: '9999' },
      }).expect(403);
      await voidIt(waiter, {
        target: { lineId: line.lineId, qty: 1 },
        reason: 'Erreur de saisie',
        approval: { approverId: ownerId, pin: '1234' },
      }).expect(201);
      const after = (await boot()).accounts[c];
      expect(after.tt.s).toBe(r2(before - items[0].p));
      const lines = after.rounds[0].items.filter(
        (l: { pid: string }) => l.pid === items[0].id,
      );
      expect(
        lines.map((l: { q: number; void?: object }) => [l.q, !!l.void]).sort(),
      ).toEqual([
        [1, true],
        [2, false],
      ]);
      expect(
        lines.find((l: { void?: { why: string } }) => l.void).void.why,
      ).toBe('Erreur de saisie');
    });

    it('remote approval: requested, approved by someone else, used once', async () => {
      const line = (await boot()).accounts[c].rounds[0].items.find(
        (l: { pid: string; void?: object }) => l.pid === items[1].id && !l.void,
      );
      const target = { lineId: line.lineId, qty: 1 };
      const req = (
        await waiter
          .post(`/api/v1/cormier/pos/approvals${q}`)
          .send({
            action: 'void',
            label: 'Annuler 1 article',
            payload: { target, reason: 'Problème qualité' },
          })
          .expect(201)
      ).body;
      await waiter
        .post(`/api/v1/cormier/pos/approvals/${req.id}/decide${q}`)
        .send({ decision: 'approved' })
        .expect(403);
      // Not approved yet.
      await voidIt(waiter, {
        target,
        reason: 'Problème qualité',
        approval: { requestId: req.id },
      }).expect(403);
      const list = (
        await owner.get(`/api/v1/cormier/pos/approvals${q}`).expect(200)
      ).body;
      expect(list.find((a: { id: string }) => a.id === req.id).status).toBe(
        'pending',
      );
      await owner
        .post(`/api/v1/cormier/pos/approvals/${req.id}/decide${q}`)
        .send({ decision: 'approved' })
        .expect(201);
      // Approval for another line is refused.
      const other = (await boot()).accounts[c].rounds[0].items.find(
        (l: { pid: string; void?: object }) => l.pid === items[0].id && !l.void,
      );
      await voidIt(waiter, {
        target: { lineId: other.lineId, qty: 1 },
        reason: 'Problème qualité',
        approval: { requestId: req.id },
      }).expect(403);
      await voidIt(waiter, {
        target,
        reason: 'Problème qualité',
        approval: { requestId: req.id },
      }).expect(201);
      await voidIt(waiter, {
        target,
        reason: 'Problème qualité',
        approval: { requestId: req.id },
      }).expect(404);
    });

    it('an item the kitchen had started waits for a loss review (D-022); the ticket shows Annulé', async () => {
      const b = await boot();
      const t = b.tickets.find(
        (x: { cid: string; status: string }) =>
          x.cid === c && x.status !== 'Cancelled',
      );
      await owner
        .post(`/api/v1/cormier/pos/tickets/${t.id}/status${q}`)
        .send({ status: 'Accepted' })
        .expect(201);
      await owner
        .post(`/api/v1/cormier/pos/tickets/${t.id}/status${q}`)
        .send({ status: 'Preparing' })
        .expect(201);
      await voidIt(owner, {
        ticketId: undefined,
        target: { ticketId: t.id },
        reason: "Client a changé d'avis",
      }).expect(201);
      const v = await prisma.cormierVoid.findFirst({
        where: { orderItemId: { in: t.items.map((x: string[]) => x[5]) } },
        orderBy: { createdAt: 'desc' },
      });
      expect(v).toMatchObject({
        loss: false,
        disposition: 'review',
        reviewStatus: 'À vérifier',
        kitchenStatus: 'PREPARING',
        approvalMode: 'self',
      });
      expect(
        (await boot()).tickets.find((x: { id: string }) => x.id === t.id)
          .status,
      ).toBe('Cancelled');
    });

    it('a held round is removed without approval', async () => {
      const r = await waiter
        .post(`/api/v1/cormier/pos/customers/${c}/rounds${q}`)
        .send({
          clientRequestId: rid(),
          hold: true,
          items: [{ pid: items[0].id, q: 1 }],
        })
        .expect(201);
      await waiter
        .post(`/api/v1/cormier/pos/rounds/${r.body.id}/drop${q}`)
        .expect(201);
      expect(
        (await boot()).accounts[c].rounds.some(
          (x: { no: number }) => x.no === r.body.no,
        ),
      ).toBe(false);
    });
  });

  describe('transfert entre clients (étape 3c)', () => {
    const boot = async () =>
      (await owner.get(`/api/v1/cormier/pos/bootstrap${q}`).expect(200)).body;
    const newCust = async (name: string, send = true) => {
      const id = (
        await waiter
          .post(`/api/v1/cormier/pos/customers${q}`)
          .send({ name })
          .expect(201)
      ).body.id as string;
      if (send)
        await waiter
          .post(`/api/v1/cormier/pos/customers/${id}/rounds${q}`)
          .send({
            clientRequestId: rid(),
            items: [
              { pid: items[0].id, q: 2 },
              { pid: items[1].id, q: 1 },
            ],
          })
          .expect(201);
      return id;
    };
    const xfer = (a: typeof owner, body: object) =>
      a.post(`/api/v1/cormier/pos/transfer${q}`).send(body);

    it('moves a whole fiche sent to the wrong customer (no payment: no approval)', async () => {
      const wrong = await newCust(`Erreur ${tag}`);
      const right = await newCust(`Bon ${tag}`, false);
      const before = (await boot()).accounts[wrong].tt.tot;
      await xfer(waiter, { from: wrong, to: right }).expect(201);
      const b = await boot();
      expect(b.accounts[wrong]).toBeUndefined();
      expect(b.accounts[right].tt.tot).toBe(before);
      expect(
        b.tickets.filter((t: { cid: string }) => t.cid === right).length,
      ).toBeGreaterThan(0);
    });

    it('merges into an open fiche, and moves single lines', async () => {
      const a = await newCust(`Fusion A ${tag}`);
      const b2 = await newCust(`Fusion B ${tag}`);
      const lone = await newCust(`Seul ${tag}`, false);
      const b0 = await boot();
      const line = b0.accounts[a].rounds[0].items[0].lineId;
      await xfer(waiter, { from: a, to: lone, lines: [line] }).expect(400);
      await xfer(waiter, { from: a, to: b2, lines: [line] }).expect(201);
      let b = await boot();
      expect(
        b.accounts[b2].rounds
          .flatMap((r: { items: { lineId: string }[] }) => r.items)
          .some((l: { lineId: string }) => l.lineId === line),
      ).toBe(true);
      expect(
        b.accounts[a].rounds
          .flatMap((r: { items: { lineId: string }[] }) => r.items)
          .some((l: { lineId: string }) => l.lineId === line),
      ).toBe(false);
      const total = r2(b.accounts[a].tt.s + b.accounts[b2].tt.s);
      await xfer(waiter, { from: a, to: b2 }).expect(201);
      b = await boot();
      expect(b.accounts[a]).toBeUndefined();
      expect(b.accounts[b2].tt.s).toBe(total);
    });

    it('with a payment on the fiche a manager approves, and the payment follows', async () => {
      const a = await newCust(`Payé ${tag}`);
      const to = await newCust(`Dest ${tag}`, false);
      const ownerId = (await owner.get('/api/v1/auth/me').expect(200)).body.user
        .id;
      await cashier
        .post(`/api/v1/cormier/pos/customers/${a}/payments${q}`)
        .send({
          clientRequestId: rid(),
          lines: [
            {
              method: 'MonCash',
              currency: 'HTG',
              amount: 50,
              reference: 'MC-9',
            },
          ],
        })
        .expect(201);
      const r = await xfer(waiter, { from: a, to }).expect(403);
      expect(JSON.stringify(r.body)).toContain('APPROVAL_REQUIRED');
      await xfer(waiter, {
        from: a,
        to,
        approval: { approverId: ownerId, pin: '1234' },
      }).expect(201);
      const acc = (await boot()).accounts[to];
      expect(acc.tt.paid).toBe(50);
      expect(acc.pays[0]).toMatchObject({ m: 'MonCash', htg: 50 });
    });
  });

  describe('courtoisie, remboursement, partage (étape 3d)', () => {
    const boot = async () =>
      (await owner.get(`/api/v1/cormier/pos/bootstrap${q}`).expect(200)).body;
    let c: string;
    let ownerId: string;

    beforeAll(async () => {
      ownerId = (await owner.get('/api/v1/auth/me').expect(200)).body.user.id;
      c = (
        await waiter
          .post(`/api/v1/cormier/pos/customers${q}`)
          .send({ name: `Offert ${tag}` })
          .expect(201)
      ).body.id;
      await waiter
        .post(`/api/v1/cormier/pos/customers/${c}/rounds${q}`)
        .send({
          clientRequestId: rid(),
          items: [
            { pid: items[0].id, q: 3 },
            { pid: items[1].id, q: 2 },
          ],
        })
        .expect(201);
    });

    it('offers part of a line after approval; billed at 0, value kept', async () => {
      const acc = (await boot()).accounts[c];
      const line = acc.rounds[0].items.find(
        (l: { pid: string }) => l.pid === items[0].id,
      );
      await waiter
        .post(`/api/v1/cormier/pos/comp${q}`)
        .send({
          target: { lineId: line.lineId, qty: 1 },
          reason: 'Anniversaire',
        })
        .expect(403);
      await waiter
        .post(`/api/v1/cormier/pos/comp${q}`)
        .send({
          target: { lineId: line.lineId, qty: 1 },
          reason: 'Anniversaire',
          approval: { approverId: ownerId, pin: '1234' },
        })
        .expect(201);
      const after = (await boot()).accounts[c];
      expect(after.tt.s).toBe(r2(acc.tt.s - items[0].p));
      expect(after.tt.comp).toBe(items[0].p);
      const offered = after.rounds[0].items.find(
        (l: { comp?: object }) => l.comp,
      );
      expect(offered).toMatchObject({
        q: 1,
        unitPrice: items[0].p,
        comp: { why: 'Anniversaire' },
      });
    });

    it('split: two partial payments settle one invoice (TEST 08)', async () => {
      const due = (await boot()).accounts[c].tt.due;
      const half = Math.round((due / 2) * 100) / 100;
      const p1 = await cashier
        .post(`/api/v1/cormier/pos/customers/${c}/payments${q}`)
        .send({
          clientRequestId: rid(),
          lines: [
            {
              method: 'Carte bancaire',
              currency: 'HTG',
              amount: half,
              reference: 'Part 1/2',
            },
          ],
        })
        .expect(201);
      expect(p1.body.closed).toBe(false);
      const p2 = await cashier
        .post(`/api/v1/cormier/pos/customers/${c}/payments${q}`)
        .send({
          clientRequestId: rid(),
          lines: [
            {
              method: 'MonCash',
              currency: 'HTG',
              amount: r2(due - half),
              reference: 'Part 2/2',
            },
          ],
        })
        .expect(201);
      expect(p2.body.closed).toBe(true);
      invoice = p2.body.invoiceNo;
    });

    let invoice: string;
    it('refund needs refunds.process, is capped at the invoice, numbered AV-', async () => {
      const total = (await boot()).closed.find(
        (f: { id: string }) => f.id === invoice,
      ).tot;
      const body = {
        clientRequestId: rid(),
        invoiceNo: invoice,
        amount: 100,
        method: 'MonCash',
        reason: 'Plat froid',
      };
      const r = await cashier
        .post(`/api/v1/cormier/pos/refunds${q}`)
        .send(body)
        .expect(403);
      expect(JSON.stringify(r.body)).toContain('APPROVAL_REQUIRED');
      const ok = await cashier
        .post(`/api/v1/cormier/pos/refunds${q}`)
        .send({ ...body, approval: { approverId: ownerId, pin: '1234' } })
        .expect(201);
      expect(ok.body.creditNoteNo).toMatch(/^AV-\d{4}$/);
      const again = await cashier
        .post(`/api/v1/cormier/pos/refunds${q}`)
        .send({ ...body, approval: { approverId: ownerId, pin: '1234' } })
        .expect(201);
      expect(again.body.duplicate).toBe(true);
      const tooMuch = await owner
        .post(`/api/v1/cormier/pos/refunds${q}`)
        .send({
          clientRequestId: rid(),
          invoiceNo: invoice,
          amount: total,
          method: 'MonCash',
          reason: 'Tout',
        })
        .expect(400);
      expect(JSON.stringify(tooMuch.body)).toContain('REFUND_TOO_HIGH');
      const f = (await boot()).closed.find(
        (x: { id: string }) => x.id === invoice,
      );
      expect(f.ref).toMatchObject({ amt: 100, why: 'Plat froid' });
    });

    it('a cash refund needs an open register and comes out of it', async () => {
      await owner
        .post(`/api/v1/cormier/pos/refunds${q}`)
        .send({
          clientRequestId: rid(),
          invoiceNo: invoice,
          amount: 10,
          method: 'Cash HTG',
          reason: 'Erreur',
        })
        .expect(409);
      await owner
        .post(`/api/v1/cormier/pos/cash/open${q}`)
        .send({ cashierId, floatHtg: 500, floatUsd: 0 })
        .expect(201);
      await owner
        .post(`/api/v1/cormier/pos/refunds${q}`)
        .send({
          clientRequestId: rid(),
          invoiceNo: invoice,
          amount: 10,
          method: 'Cash HTG',
          reason: 'Erreur',
        })
        .expect(201);
      const x = (await cashier.get(`/api/v1/cormier/pos/cash${q}`).expect(200))
        .body.x;
      expect(x.expected.HTG).toBe(490);
      await cashier
        .post(`/api/v1/cormier/pos/cash/close${q}`)
        .send({ countedHtg: 490, countedUsd: 0 })
        .expect(201);
    });
  });
});
