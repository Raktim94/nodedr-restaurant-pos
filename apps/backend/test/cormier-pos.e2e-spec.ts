/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument -- supertest bodies are untyped by design */
// Cormier RMS — POS of the V15.7 interface (étape 2), against a REAL,
// migrated + seeded Postgres. Opt-in:
//   CORMIER_POS_E2E=1 DATABASE_URL=... JWT_SECRET=x npx jest --config ./test/jest-e2e.json --runInBand cormier-pos
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';

if (
  (process.env.JWT_SECRET ?? '').length < 16 &&
  !process.env.INTEGRATION_SECRET_KEY
)
  process.env.INTEGRATION_SECRET_KEY = 'cormier-e2e-id-doc-key';

const run = process.env.CORMIER_POS_E2E ? describe : describe.skip;
const BRANCH = 'demo-branch';
const q = `?branchId=${BRANCH}`;
const tag = randomUUID().slice(0, 6);
const rid = () => `test-${randomUUID()}`;

run('Cormier: POS V15.7 (e2e)', () => {
  let app: INestApplication<App>;
  let owner: ReturnType<typeof request.agent>;
  let waiter: ReturnType<typeof request.agent>;
  let items: { id: string; p: number; st: string | null }[];
  let customerId: string;

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = mod.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api', { exclude: [] });
    await app.init();

    owner = request.agent(app.getHttpServer());
    await owner
      .post('/api/v1/auth/login')
      .send({ email: 'owner@demo.local', password: 'Password123!' })
      .expect(201);
    const roles = (await owner.get('/api/v1/users/roles').expect(200)).body as {
      id: string;
      name: string;
    }[];
    await owner
      .post('/api/v1/users')
      .send({
        name: `Serveur ${tag}`,
        email: `serveur-pos-${tag}@demo.local`,
        password: 'Password123!',
        roleId: roles.find((r) => r.name === 'WAITER')!.id,
        branchIds: [BRANCH],
      })
      .expect(201);
    waiter = request.agent(app.getHttpServer());
    await waiter
      .post('/api/v1/auth/login')
      .send({
        email: `serveur-pos-${tag}@demo.local`,
        password: 'Password123!',
      })
      .expect(201);
    const boot = (
      await owner.get(`/api/v1/cormier/pos/bootstrap${q}`).expect(200)
    ).body;
    items = boot.menu.filter((m: { p: number }) => m.p > 0);
    expect(items.length).toBeGreaterThan(1);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('creates a customer; the ID number is masked for a waiter and never in the audit log', async () => {
    const r = await waiter
      .post(`/api/v1/cormier/pos/customers${q}`)
      .send({
        name: `Client ${tag}`,
        type: 'passage',
        idDocType: 'Passeport',
        idDocNumber: `ZZ${tag}9876`,
      })
      .expect(201);
    customerId = r.body.id;
    expect(r.body.code).toMatch(/^CL-\d{5}$/);
    const w = (
      await waiter.get(`/api/v1/cormier/pos/bootstrap${q}`).expect(200)
    ).body;
    expect(
      w.customers.find((c: { id: string }) => c.id === customerId).idm,
    ).toEqual(['Passeport', '••••9876']);
    const o = (await owner.get(`/api/v1/cormier/pos/bootstrap${q}`).expect(200))
      .body;
    expect(
      o.customers.find((c: { id: string }) => c.id === customerId).idm,
    ).toEqual(['Passeport', `ZZ${tag}9876`]);
    const stored = await app
      .get(PrismaService)
      .cormierCustomerProfile.findUnique({
        where: { customerId },
        select: { idDocNumber: true },
      });
    expect(stored?.idDocNumber?.startsWith('v1.')).toBe(true);
    expect(stored?.idDocNumber).not.toContain(`ZZ${tag}9876`);
    const logs = (await owner.get('/api/v1/audit-logs?limit=20').expect(200))
      .body;
    expect(JSON.stringify(logs)).not.toContain(`ZZ${tag}9876`);
  });

  it('sends a round without table: order, tickets and server totals', async () => {
    const key = rid();
    const r = await waiter
      .post(`/api/v1/cormier/pos/customers/${customerId}/rounds${q}`)
      .send({
        clientRequestId: key,
        items: [
          { pid: items[0].id, q: 2, note: 'Sans piment' },
          { pid: items[1].id, q: 1 },
        ],
      })
      .expect(201);
    expect(r.body.hold).toBe(false);
    // Same key again: nothing duplicated.
    const again = await waiter
      .post(`/api/v1/cormier/pos/customers/${customerId}/rounds${q}`)
      .send({ clientRequestId: key, items: [{ pid: items[0].id, q: 2 }] })
      .expect(201);
    expect(again.body).toMatchObject({ id: r.body.id, duplicate: true });

    const boot = (
      await waiter.get(`/api/v1/cormier/pos/bootstrap${q}`).expect(200)
    ).body;
    const acc = boot.accounts[customerId];
    expect(acc.rounds).toHaveLength(1);
    const s = items[0].p * 2 + items[1].p;
    const sc = Math.round(s * 0.05 * 100) / 100;
    const tx = Math.round((s + sc) * 0.1 * 100) / 100;
    expect(acc.tt).toMatchObject({
      s,
      sc,
      tx,
      tot: Math.round((s + sc + tx) * 100) / 100,
    });
    const tickets = boot.tickets.filter(
      (t: { cid: string }) => t.cid === customerId,
    );
    expect(tickets.length).toBeGreaterThan(0);
    expect(
      tickets.every(
        (t: { status: string; no: number }) =>
          t.status === 'New' && t.no === r.body.no,
      ),
    ).toBe(true);
  });

  it('two waiters adding at once keep one order and lose nothing (TEST 02)', async () => {
    await Promise.all([
      waiter
        .post(`/api/v1/cormier/pos/customers/${customerId}/rounds${q}`)
        .send({ clientRequestId: rid(), items: [{ pid: items[0].id, q: 1 }] })
        .expect(201),
      owner
        .post(`/api/v1/cormier/pos/customers/${customerId}/rounds${q}`)
        .send({ clientRequestId: rid(), items: [{ pid: items[1].id, q: 1 }] })
        .expect(201),
    ]);
    const open = (
      await owner
        .get(`/api/v1/orders?branchId=${BRANCH}&customerId=${customerId}`)
        .expect(200)
    ).body;
    expect(open).toHaveLength(1);
    const acc = (
      await waiter.get(`/api/v1/cormier/pos/bootstrap${q}`).expect(200)
    ).body.accounts[customerId];
    expect(acc.rounds).toHaveLength(3);
    expect(new Set(acc.rounds.map((r: { no: number }) => r.no)).size).toBe(3);
  });

  it('a held round reaches neither tickets nor the bill until launched', async () => {
    const before = (
      await waiter.get(`/api/v1/cormier/pos/bootstrap${q}`).expect(200)
    ).body;
    const r = await waiter
      .post(`/api/v1/cormier/pos/customers/${customerId}/rounds${q}`)
      .send({
        clientRequestId: rid(),
        hold: true,
        items: [{ pid: items[0].id, q: 3 }],
      })
      .expect(201);
    expect(r.body.hold).toBe(true);
    let boot = (
      await waiter.get(`/api/v1/cormier/pos/bootstrap${q}`).expect(200)
    ).body;
    expect(boot.accounts[customerId].tt.tot).toBe(
      before.accounts[customerId].tt.tot,
    );
    expect(
      boot.accounts[customerId].rounds.find(
        (x: { no: number }) => x.no === r.body.no,
      ).hold,
    ).toBe(true);
    expect(boot.tickets.some((t: { no: number }) => t.no === r.body.no)).toBe(
      false,
    );

    await waiter
      .post(`/api/v1/cormier/pos/rounds/${r.body.id}/launch${q}`)
      .expect(201);
    await waiter
      .post(`/api/v1/cormier/pos/rounds/${r.body.id}/launch${q}`)
      .expect(201); // idempotent
    boot = (await waiter.get(`/api/v1/cormier/pos/bootstrap${q}`).expect(200))
      .body;
    expect(boot.accounts[customerId].tt.s).toBe(
      before.accounts[customerId].tt.s + items[0].p * 3,
    );
    expect(
      boot.tickets.filter((t: { no: number }) => t.no === r.body.no).length,
    ).toBeGreaterThan(0);
  });

  it('moves a ticket forward only with kds.manage', async () => {
    const boot = (
      await owner.get(`/api/v1/cormier/pos/bootstrap${q}`).expect(200)
    ).body;
    const t = boot.tickets.find(
      (x: { cid: string; status: string }) =>
        x.cid === customerId && x.status === 'New',
    );
    await waiter
      .post(`/api/v1/cormier/pos/tickets/${t.id}/status${q}`)
      .send({ status: 'Accepted' })
      .expect(403);
    await owner
      .post(`/api/v1/cormier/pos/tickets/${t.id}/status${q}`)
      .send({ status: 'Accepted' })
      .expect(201);
    const after = (
      await owner.get(`/api/v1/cormier/pos/bootstrap${q}`).expect(200)
    ).body;
    expect(
      after.tickets.find((x: { id: string }) => x.id === t.id).status,
    ).toBe('Accepted');
  });

  it('rejects another branch and invalid input', async () => {
    await waiter.get('/api/v1/cormier/pos/bootstrap?branchId=nope').expect(403);
    await waiter
      .post(`/api/v1/cormier/pos/customers/${customerId}/rounds${q}`)
      .send({ clientRequestId: rid(), items: [] })
      .expect(400);
  });
});
