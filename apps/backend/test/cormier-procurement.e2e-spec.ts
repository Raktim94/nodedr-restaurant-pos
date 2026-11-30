/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return -- supertest bodies are untyped by design */
// Cormier RMS — étape 4f-2 (D-027): purchase request → approval → quotations → purchase order → invoice → payment.
// Real, migrated + seeded Postgres. Opt-in:
//   CORMIER_POS_E2E=1 DATABASE_URL=... JWT_SECRET=x npx jest --config ./test/jest-e2e.json --runInBand cormier-procurement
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

run('Cormier: achats (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let owner: ReturnType<typeof request.agent>;
  let store: ReturnType<typeof request.agent>;
  let chef: ReturnType<typeof request.agent>;
  let accountant: ReturnType<typeof request.agent>;
  let waiter: ReturnType<typeof request.agent>;
  let supA: string;
  let supB: string;
  let rice: string;
  const P = '/api/v1/cormier/pos/purchasing';
  const agent = async (role: string) => {
    const roles = (await owner.get('/api/v1/users/roles').expect(200)).body;
    const email = `${role.toLowerCase()}-pu-${tag}@demo.local`;
    await owner
      .post('/api/v1/users')
      .send({
        name: `${role} ${tag}`,
        email,
        password: 'Password123!',
        roleId: roles.find((r: { name: string }) => r.name === role).id,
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
  const view = async () =>
    (await owner.get(`/api/v1/cormier/pos/stock${q}`).expect(200)).body;
  const newRequest = async (qty = 10) =>
    (
      await chef
        .post(`${P}/requests${q}`)
        .send({
          clientRequestId: rid(),
          department: 'Cuisine principale',
          priority: 'Haute',
          budget: 1000,
          lines: [{ ingredientId: rice, quantity: qty }],
        })
        .expect(201)
    ).body;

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
    store = await agent('INVENTORY_MANAGER');
    chef = await agent('CHEF');
    accountant = await agent('ACCOUNTANT');
    waiter = await agent('WAITER');
    await prisma.stockLocation.upsert({
      where: { branchId_name: { branchId: BRANCH, name: 'Store central' } },
      update: {},
      create: { branchId: BRANCH, name: 'Store central' },
    });
    supA = (
      await prisma.supplier.create({
        data: { branchId: BRANCH, name: `Marché ${tag}` },
      })
    ).id;
    supB = (
      await prisma.supplier.create({
        data: { branchId: BRANCH, name: `Grossiste ${tag}` },
      })
    ).id;
    await prisma.cormierSupplierMeta.create({
      data: {
        supplierId: supB,
        branchId: BRANCH,
        terms: '15 jours',
        leadDays: 3,
      },
    });
    rice = (
      await prisma.ingredient.create({
        data: {
          branchId: BRANCH,
          name: `Riz ${tag}`,
          unit: 'KG',
          costPerUnit: 80,
        },
      })
    ).id;
  });

  afterAll(async () => {
    await app?.close();
  });

  let poId: string;

  it('request by items → approval by the direction only → quotations compared → order (TEST 19)', async () => {
    await waiter
      .post(`${P}/requests${q}`)
      .send({
        clientRequestId: rid(),
        department: 'Bar',
        priority: 'Normale',
        lines: [{ ingredientId: rice, quantity: 1 }],
      })
      .expect(403);
    const r = await newRequest();
    expect(r.no).toMatch(/^DA-\d{4}$/);
    await chef
      .post(`${P}/requests/${r.id}/decision${q}`)
      .send({ decision: 'approve' })
      .expect(403);
    await store
      .post(`${P}/requests/${r.id}/decision${q}`)
      .send({ decision: 'approve' })
      .expect(403);
    await store
      .post(`${P}/requests/${r.id}/quotes${q}`)
      .send({
        clientRequestId: rid(),
        supplierId: supA,
        leadDays: 1,
        prices: [{ ingredientId: rice, unitPrice: 90 }],
      })
      .expect(409);
    await owner
      .post(`${P}/requests/${r.id}/decision${q}`)
      .send({ decision: 'approve' })
      .expect(201);
    await owner
      .post(`${P}/requests/${r.id}/decision${q}`)
      .send({ decision: 'approve' })
      .expect(409);
    await store
      .post(`${P}/requests/${r.id}/quotes${q}`)
      .send({
        clientRequestId: rid(),
        supplierId: supA,
        leadDays: 1,
        prices: [],
      })
      .expect(400);
    await store
      .post(`${P}/requests/${r.id}/quotes${q}`)
      .send({
        clientRequestId: rid(),
        supplierId: supA,
        leadDays: 1,
        terms: 'Comptant',
        prices: [{ ingredientId: rice, unitPrice: 90 }],
      })
      .expect(201);
    const qb = (
      await store
        .post(`${P}/requests/${r.id}/quotes${q}`)
        .send({
          clientRequestId: rid(),
          supplierId: supB,
          leadDays: 3,
          terms: '15 jours',
          prices: [{ ingredientId: rice, unitPrice: 85 }],
        })
        .expect(201)
    ).body;
    let v = (await view()).purchaseRequests.find(
      (x: { id: string }) => x.id === r.id,
    );
    expect(v).toMatchObject({
      st: 'Cotations',
      dept: 'Cuisine principale',
      prio: 'Haute',
      amt: 1000,
    });
    expect(v.quotes.map((x: { amount: number }) => x.amount)).toEqual([
      850, 900,
    ]);
    const o = (
      await store
        .post(`${P}/requests/${r.id}/order${q}`)
        .send({ clientRequestId: rid(), quotationId: qb.id })
        .expect(201)
    ).body;
    expect(o).toMatchObject({ withoutQuote: false });
    expect(o.no).toMatch(/^BC-\d{4}$/);
    poId = o.id;
    await store
      .post(`${P}/requests/${r.id}/order${q}`)
      .send({ clientRequestId: rid(), quotationId: qb.id })
      .expect(409);
    const po = await prisma.purchaseOrder.findUniqueOrThrow({
      where: { id: poId },
      include: { items: true },
    });
    expect(po).toMatchObject({ status: 'SENT', supplierId: supB });
    expect(Number(po.items[0].unitCost)).toBe(85);
    v = await view();
    expect(
      v.purchaseRequests.find((x: { id: string }) => x.id === r.id).st,
    ).toBe('Commandée');
    expect(v.poFlags[poId]).toEqual({ withoutQuote: false });
  });

  it('a supplier can be chosen without quotation: the order is flagged', async () => {
    const r = await newRequest(5);
    await owner
      .post(`${P}/requests/${r.id}/decision${q}`)
      .send({ decision: 'reject' })
      .expect(400);
    const r2 = await newRequest(4);
    await owner
      .post(`${P}/requests/${r.id}/decision${q}`)
      .send({ decision: 'reject', reason: 'Pas prioritaire' })
      .expect(201);
    await owner
      .post(`${P}/requests/${r2.id}/decision${q}`)
      .send({ decision: 'approve' })
      .expect(201);
    const o = (
      await store
        .post(`${P}/requests/${r2.id}/order${q}`)
        .send({
          clientRequestId: rid(),
          supplierId: supA,
          prices: [{ ingredientId: rice, unitPrice: 95 }],
        })
        .expect(201)
    ).body;
    const v = await view();
    expect(v.poFlags[o.id]).toEqual({ withoutQuote: true });
    expect(
      v.purchaseRequests.find((x: { id: string }) => x.id === r.id),
    ).toMatchObject({ st: 'Rejetée', why: 'Pas prioritaire' });
  });

  it('invoice matched against the reception, then paid by the accountant outside the cash register', async () => {
    const rec = (
      await store
        .post(`/api/v1/cormier/pos/stock/receptions${q}`)
        .send({
          clientRequestId: rid(),
          supplierId: supB,
          purchaseOrderId: poId,
          lines: [{ ingredientId: rice, delivered: 10 }],
        })
        .expect(201)
    ).body;
    const inv = {
      clientRequestId: rid(),
      invoiceNo: `GR-${tag}`,
      invoiceDate: '2026-11-30',
      amount: 850,
    };
    await store
      .post(`${P}/receptions/${rec.id}/invoice${q}`)
      .send(inv)
      .expect(403);
    const i = (
      await accountant
        .post(`${P}/receptions/${rec.id}/invoice${q}`)
        .send(inv)
        .expect(201)
    ).body;
    expect(i).toMatchObject({ matched: true, gap: 0 });
    await accountant
      .post(`${P}/receptions/${rec.id}/invoice${q}`)
      .send({ ...inv, clientRequestId: rid() })
      .expect(409);
    let v = await view();
    expect(v.receptions.find((x: { id: string }) => x.id === rec.id).st).toBe(
      'Rapprochée',
    );
    const si = v.supplierInvoices.find((x: { id: string }) => x.id === i.id);
    expect(si).toMatchObject({
      amount: 850,
      paid: 0,
      st: 'UNPAID',
      due: '2026-12-15',
    });
    expect(v.suppliers.find((s: { id: string }) => s.id === supB).due).toBe(
      850,
    );
    const pay = (amount: number, a = accountant) =>
      a.post(`${P}/invoices/${i.id}/payments${q}`).send({
        clientRequestId: rid(),
        amount,
        method: 'Virement',
        reference: 'UNIBANK 42',
      });
    await pay(100, chef).expect(403);
    expect((await pay(500).expect(201)).body.rest).toBe(350);
    expect(JSON.stringify((await pay(400).expect(409)).body)).toContain(
      'OVERPAY',
    );
    await pay(350).expect(201);
    const after = await prisma.supplierInvoice.findUniqueOrThrow({
      where: { id: i.id },
    });
    expect(after.status).toBe('PAID');
    v = await view();
    expect(v.suppliers.find((s: { id: string }) => s.id === supB).due).toBe(0);
    const cashMoves = await prisma.cormierCashMovement.count({
      where: { reason: { contains: tag } },
    });
    expect(cashMoves).toBe(0);
  });

  it('invoice with a gap is flagged; same invoice number never twice', async () => {
    const rec = (
      await store
        .post(`/api/v1/cormier/pos/stock/receptions${q}`)
        .send({
          clientRequestId: rid(),
          supplierId: supA,
          lines: [{ ingredientId: rice, delivered: 10, unitCost: 95 }],
        })
        .expect(201)
    ).body;
    const r = (
      await accountant
        .post(`${P}/receptions/${rec.id}/invoice${q}`)
        .send({
          clientRequestId: rid(),
          invoiceNo: `MA-${tag}`,
          invoiceDate: '2026-11-30',
          amount: 1000,
        })
        .expect(201)
    ).body;
    expect(r).toMatchObject({ matched: false, gap: 50 });
    expect(
      (await view()).receptions.find((x: { id: string }) => x.id === rec.id).st,
    ).toBe('Écart facture');
    const rec2 = (
      await store
        .post(`/api/v1/cormier/pos/stock/receptions${q}`)
        .send({
          clientRequestId: rid(),
          supplierId: supA,
          lines: [{ ingredientId: rice, delivered: 1 }],
        })
        .expect(201)
    ).body;
    const dup = await accountant
      .post(`${P}/receptions/${rec2.id}/invoice${q}`)
      .send({
        clientRequestId: rid(),
        invoiceNo: `MA-${tag}`,
        invoiceDate: '2026-11-30',
        amount: 95,
      })
      .expect(409);
    expect(JSON.stringify(dup.body)).toContain('INVOICE_DUPLICATE');
  });
});
