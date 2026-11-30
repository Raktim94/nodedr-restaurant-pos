/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return -- supertest bodies are untyped by design */
// Cormier RMS — étape 4f-1 (D-026): receptions at the Store central, with or without a purchase order.
// Real, migrated + seeded Postgres. Opt-in:
//   CORMIER_POS_E2E=1 DATABASE_URL=... JWT_SECRET=x npx jest --config ./test/jest-e2e.json --runInBand cormier-reception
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

run('Cormier: réceptions (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let owner: ReturnType<typeof request.agent>;
  let store: ReturnType<typeof request.agent>;
  let chef: ReturnType<typeof request.agent>;
  let supplier: string;
  let beer: string;
  let storeId: string;
  const level = async (id: string) =>
    Number(
      (
        await prisma.stockLevel.findUnique({
          where: {
            ingredientId_locationId: { ingredientId: id, locationId: storeId },
          },
        })
      )?.quantity ?? 0,
    );
  const agent = async (role: string) => {
    const roles = (await owner.get('/api/v1/users/roles').expect(200)).body;
    const email = `${role.toLowerCase()}-rc-${tag}@demo.local`;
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
  const receive = (a: typeof owner, body: object) =>
    a
      .post(`/api/v1/cormier/pos/stock/receptions${q}`)
      .send({ clientRequestId: rid(), supplierId: supplier, ...body });
  const view = async () =>
    (await owner.get(`/api/v1/cormier/pos/stock${q}`).expect(200)).body;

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
    storeId = (
      await prisma.stockLocation.upsert({
        where: { branchId_name: { branchId: BRANCH, name: 'Store central' } },
        update: {},
        create: { branchId: BRANCH, name: 'Store central' },
      })
    ).id;
    supplier = (
      await prisma.supplier.create({
        data: { branchId: BRANCH, name: `Brana ${tag}` },
      })
    ).id;
    await prisma.cormierSupplierMeta.create({
      data: {
        supplierId: supplier,
        branchId: BRANCH,
        category: 'Boissons',
        terms: '15 jours',
        leadDays: 3,
        rating: 4.8,
      },
    });
    beer = (
      await prisma.ingredient.create({
        data: {
          branchId: BRANCH,
          name: `Prestige ${tag}`,
          unit: 'PIECE',
          costPerUnit: 110,
        },
      })
    ).id;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('without purchase order: lot, expiry, Store central, average cost; invoice never twice', async () => {
    await receive(chef, {
      lines: [{ ingredientId: beer, delivered: 24 }],
    }).expect(403);
    const body = {
      clientRequestId: rid(),
      supplierId: supplier,
      invoiceNo: `F-${tag}`,
      lines: [
        {
          ingredientId: beer,
          delivered: 24,
          unitCost: 115,
          lot: 'L2911',
          expiry: '2026-12-15',
        },
      ],
    };
    const r = (
      await store
        .post(`/api/v1/cormier/pos/stock/receptions${q}`)
        .send(body)
        .expect(201)
    ).body;
    expect(r).toMatchObject({ status: 'À rapprocher' });
    expect(r.no).toMatch(/^BR-\d{4}$/);
    expect(
      (
        await store
          .post(`/api/v1/cormier/pos/stock/receptions${q}`)
          .send(body)
          .expect(201)
      ).body.duplicate,
    ).toBe(true);
    expect(await level(beer)).toBe(24);
    const ing = await prisma.ingredient.findUniqueOrThrow({
      where: { id: beer },
    });
    expect(Number(ing.currentStock)).toBe(24);
    expect(Number(ing.costPerUnit)).toBe(115);
    const batch = await prisma.stockBatch.findFirstOrThrow({
      where: { ingredientId: beer },
    });
    expect(batch.batchNumber).toBe('L2911');
    expect(batch.expiryDate?.toISOString().slice(0, 10)).toBe('2026-12-15');
    const again = await receive(store, {
      invoiceNo: `F-${tag}`,
      lines: [{ ingredientId: beer, delivered: 1 }],
    }).expect(409);
    expect(JSON.stringify(again.body)).toContain('INVOICE_DUPLICATE');
    const mv = await prisma.stockMovement.findFirstOrThrow({
      where: { ingredientId: beer, type: 'RECEIPT' },
    });
    expect(mv.locationId).toBe(storeId);
  });

  it('price more than 5 % above the average cost: price gap flagged, stock still received', async () => {
    const r = (
      await receive(store, {
        lines: [{ ingredientId: beer, delivered: 10, unitCost: 130 }],
      }).expect(201)
    ).body;
    expect(r.status).toBe('Écart de prix');
    expect(await level(beer)).toBe(34);
    const v = await view();
    expect(
      v.priceNotices.find((n: { no: string }) => n.no === r.no),
    ).toMatchObject({ kind: 'price', supplier: `Brana ${tag}` });
    expect(
      v.suppliers.find((s: { id: string }) => s.id === supplier),
    ).toMatchObject({
      cat: 'Boissons',
      terms: '15 jours',
      lead: 3,
      rate: 4.8,
      alert: `Écart de prix · ${r.no}`,
    });
  });

  it('with purchase order: refused quantities, partial then full, never more than ordered (TEST 19)', async () => {
    const admin = await prisma.user.findFirstOrThrow({
      where: { email: 'owner@demo.local' },
    });
    const po = await prisma.purchaseOrder.create({
      data: {
        branchId: BRANCH,
        supplierId: supplier,
        poNumber: `PO-${tag}`,
        status: 'SENT',
        totalAmount: 3600,
        createdById: admin.id,
        items: {
          create: { ingredientId: beer, quantityOrdered: 30, unitCost: 120 },
        },
      },
    });
    const r = (
      await receive(store, {
        purchaseOrderId: po.id,
        lines: [{ ingredientId: beer, delivered: 20, rejected: 2 }],
      }).expect(201)
    ).body;
    expect(r.status).toBe('Facture attendue');
    expect(
      (await prisma.purchaseOrder.findUniqueOrThrow({ where: { id: po.id } }))
        .status,
    ).toBe('PARTIALLY_RECEIVED');
    expect(await level(beer)).toBe(52);
    const over = await receive(store, {
      purchaseOrderId: po.id,
      lines: [{ ingredientId: beer, delivered: 15 }],
    }).expect(409);
    expect(JSON.stringify(over.body)).toContain('OVER_ORDER');
    await receive(store, {
      purchaseOrderId: po.id,
      lines: [{ ingredientId: beer, delivered: 12 }],
    }).expect(201);
    expect(
      (await prisma.purchaseOrder.findUniqueOrThrow({ where: { id: po.id } }))
        .status,
    ).toBe('RECEIVED');
    const closed = await receive(store, {
      purchaseOrderId: po.id,
      lines: [{ ingredientId: beer, delivered: 1 }],
    }).expect(409);
    expect(JSON.stringify(closed.body)).toContain('PO_CLOSED');
    const v = await view();
    expect(
      v.purchaseOrders.find((p: { id: string }) => p.id === po.id),
    ).toMatchObject({ st: 'Clôturé', accepted: [30] });
    const rec = v.receptions.find((x: { no: string }) => x.no === r.no);
    expect(rec).toMatchObject({
      po: `PO-${tag}`,
      inv: '—',
      st: 'Facture attendue',
    });
    expect(rec.lines[0].slice(0, 3)).toEqual([beer, 18, 120]);
  });
});
