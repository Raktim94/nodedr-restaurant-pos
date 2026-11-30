/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return -- supertest bodies are untyped by design */
// Cormier RMS — étape 4a (D-021): a sent round takes its ingredients from the
// place of its preparation centre; service is never blocked (alerts instead).
// Real, migrated + seeded Postgres. Opt-in:
//   CORMIER_POS_E2E=1 DATABASE_URL=... JWT_SECRET=x npx jest --config ./test/jest-e2e.json --runInBand cormier-stock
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

run('Cormier: stock à l’envoi (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let owner: ReturnType<typeof request.agent>;
  let waiter: ReturnType<typeof request.agent>;
  let placeId: string;
  let ingId: string;
  let dish: string;
  let noRecipe: string;
  let cid: string;

  const level = async () =>
    Number(
      (
        await prisma.stockLevel.findUnique({
          where: {
            ingredientId_locationId: {
              ingredientId: ingId,
              locationId: placeId,
            },
          },
        })
      )?.quantity ?? 0,
    );
  const total = async () =>
    Number(
      (await prisma.ingredient.findUniqueOrThrow({ where: { id: ingId } }))
        .currentStock,
    );
  const send = (items: { pid: string; q: number }[], extra = {}) =>
    waiter
      .post(`/api/v1/cormier/pos/customers/${cid}/rounds${q}`)
      .send({ clientRequestId: rid(), items, ...extra })
      .expect(201);
  const boot = async () =>
    (await owner.get(`/api/v1/cormier/pos/bootstrap${q}`).expect(200)).body;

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
    const roles = (await owner.get('/api/v1/users/roles').expect(200)).body;
    const email = `waiter-stock-${tag}@demo.local`;
    await owner
      .post('/api/v1/users')
      .send({
        name: `Serveur ${tag}`,
        email,
        password: 'Password123!',
        roleId: roles.find((r: { name: string }) => r.name === 'WAITER').id,
        branchIds: [BRANCH],
      })
      .expect(201);
    waiter = request.agent(app.getHttpServer());
    await waiter
      .post('/api/v1/auth/login')
      .send({ email, password: 'Password123!' })
      .expect(201);
    const admin = await prisma.user.findFirstOrThrow({
      where: { email: 'owner@demo.local' },
    });

    // Preparation centre and stock place with the same name.
    const name = `Grill ${tag}`;
    const station = await prisma.kitchenStation.create({
      data: { branchId: BRANCH, name },
    });
    placeId = (
      await prisma.stockLocation.create({ data: { branchId: BRANCH, name } })
    ).id;
    const ing = await prisma.ingredient.create({
      data: {
        branchId: BRANCH,
        name: `Poulet ${tag}`,
        unit: 'KG',
        currentStock: 10,
        costPerUnit: 300,
      },
    });
    ingId = ing.id;
    await prisma.stockMovement.create({
      data: {
        branchId: BRANCH,
        ingredientId: ingId,
        type: 'OPENING',
        quantity: 10,
        createdById: admin.id,
      },
    });
    await prisma.stockLevel.create({
      data: { ingredientId: ingId, locationId: placeId, quantity: 10 },
    });
    const cat = await prisma.menuCategory.findFirstOrThrow({
      where: { branchId: BRANCH },
    });
    dish = (
      await prisma.menuItem.create({
        data: {
          branchId: BRANCH,
          categoryId: cat.id,
          stationId: station.id,
          name: `Poulet grillé ${tag}`,
          price: 1000,
          inventoryTracking: 'RECIPE',
          recipeLines: { create: { ingredientId: ingId, quantity: 0.5 } },
        },
      })
    ).id;
    noRecipe = (
      await prisma.menuItem.create({
        data: {
          branchId: BRANCH,
          categoryId: cat.id,
          stationId: station.id,
          name: `Plat sans fiche ${tag}`,
          price: 800,
          inventoryTracking: 'RECIPE',
        },
      })
    ).id;
    cid = (
      await waiter
        .post(`/api/v1/cormier/pos/customers${q}`)
        .send({ name: `Stock ${tag}`, type: 'passage' })
        .expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('a sent dish takes its ingredients from the place of its centre, once (TEST 14)', async () => {
    const body = { clientRequestId: rid(), items: [{ pid: dish, q: 2 }] };
    const r = await waiter
      .post(`/api/v1/cormier/pos/customers/${cid}/rounds${q}`)
      .send(body)
      .expect(201);
    expect(r.body.stockAlerts).toEqual([]);
    expect(await level()).toBe(9);
    expect(await total()).toBe(9);
    // Same request again: no second deduction.
    await waiter
      .post(`/api/v1/cormier/pos/customers/${cid}/rounds${q}`)
      .send(body)
      .expect(201);
    expect(await level()).toBe(9);
    const mv = await prisma.stockMovement.findMany({
      where: { ingredientId: ingId, type: 'CONSUMPTION' },
    });
    expect(mv).toHaveLength(1);
    expect(mv[0].locationId).toBe(placeId);
  });

  it('Hold deducts nothing; launching deducts once', async () => {
    const r = await send([{ pid: dish, q: 1 }], { hold: true });
    expect(await level()).toBe(9);
    await waiter
      .post(`/api/v1/cormier/pos/rounds/${r.body.id}/launch${q}`)
      .expect(201);
    await waiter
      .post(`/api/v1/cormier/pos/rounds/${r.body.id}/launch${q}`)
      .expect(201);
    expect(await level()).toBe(8.5);
  });

  it('a void before preparation gives the ingredients back; after preparation it does not', async () => {
    await send([{ pid: dish, q: 2 }]);
    expect(await level()).toBe(7.5);
    let b = await boot();
    const round = b.accounts[cid].rounds.at(-1);
    await owner
      .post(`/api/v1/cormier/pos/void${q}`)
      .send({
        target: { lineId: round.items[0].lineId, qty: 1 },
        reason: 'Erreur de saisie',
      })
      .expect(201);
    expect(await level()).toBe(8);
    expect(await total()).toBe(8);
    const t = (await boot()).tickets.find(
      (x: { no: number }) => x.no === round.no,
    );
    for (const status of ['Accepted', 'Preparing'])
      await owner
        .post(`/api/v1/cormier/pos/tickets/${t.id}/status${q}`)
        .send({ status })
        .expect(201);
    b = await boot();
    const line = b.accounts[cid].rounds
      .at(-1)
      .items.find((l: { void?: unknown }) => !l.void);
    await owner
      .post(`/api/v1/cormier/pos/void${q}`)
      .send({
        target: { lineId: line.lineId, qty: 1 },
        reason: "Client a changé d'avis",
      })
      .expect(201);
    expect(await level()).toBe(8);
  });

  it('never blocks service: shortage and missing recipe come back as alerts', async () => {
    const r = await send([
      { pid: dish, q: 20 },
      { pid: noRecipe, q: 1 },
    ]);
    expect(await level()).toBe(-2);
    expect(r.body.stockAlerts).toEqual(
      expect.arrayContaining([
        { kind: 'SHORT', item: `Poulet ${tag}`, place: `Grill ${tag}` },
        { kind: 'NO_RECIPE', item: `Plat sans fiche ${tag}` },
      ]),
    );
  });

  it('closing the invoice deducts nothing more', async () => {
    const before = await total();
    const due = (await boot()).accounts[cid].tt.due;
    await owner
      .post(`/api/v1/cormier/pos/customers/${cid}/payments${q}`)
      .send({
        clientRequestId: rid(),
        lines: [
          {
            method: 'Carte bancaire',
            currency: 'HTG',
            amount: due,
            reference: 'T',
          },
        ],
      })
      .expect(201);
    expect(await total()).toBe(before);
  });

  it('stock view: places, rows, deductions; costs only for managers', async () => {
    const own = (await owner.get(`/api/v1/cormier/pos/stock${q}`).expect(200))
      .body;
    expect(own.places).toContain(`Grill ${tag}`);
    const row = own.items.find((i: { id: string }) => i.id === ingId);
    expect(row).toMatchObject({ stock: -2, loc: `Grill ${tag}`, cost: 300 });
    expect(own.recipes[dish]).toEqual([[ingId, 0.5]]);
    const d = own.deductions.filter(
      (x: { i: string }) => x.i === `Poulet ${tag}`,
    );
    expect(d.reduce((s: number, x: { q: number }) => s + x.q, 0)).toBe(12);
    expect(
      own.movements.some((m: { type: string }) => m.type === 'Consommation'),
    ).toBe(true);
    const w = (await waiter.get(`/api/v1/cormier/pos/stock${q}`).expect(200))
      .body;
    expect(w.cost).toBe(false);
    expect(w.items.find((i: { id: string }) => i.id === ingId).cost).toBe(0);
    expect(w.deductions.every((x: { v: number }) => x.v === 0)).toBe(true);
  });
});
