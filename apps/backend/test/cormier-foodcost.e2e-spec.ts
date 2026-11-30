/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call -- supertest bodies are untyped by design */
// Cormier RMS — étape 4d (D-024): food cost per department, theoretical vs real.
// Real, migrated + seeded Postgres. Opt-in:
//   CORMIER_POS_E2E=1 DATABASE_URL=... JWT_SECRET=x npx jest --config ./test/jest-e2e.json --runInBand cormier-foodcost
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

run('Cormier: food cost réel (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let owner: ReturnType<typeof request.agent>;
  let waiter: ReturnType<typeof request.agent>;
  let fish: string;
  let dish: string;
  let cid: string;
  const place = `Cuisine ${tag}`;
  const send = async (qty: number) => {
    await owner
      .post(`/api/v1/cormier/pos/customers/${cid}/rounds${q}`)
      .send({ clientRequestId: rid(), items: [{ pid: dish, q: qty }] })
      .expect(201);
    const b = (await owner.get(`/api/v1/cormier/pos/bootstrap${q}`).expect(200))
      .body;
    return { b, round: b.accounts[cid].rounds.at(-1) };
  };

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
    const email = `waiter-fc-${tag}@demo.local`;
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
    const station = await prisma.kitchenStation.create({
      data: { branchId: BRANCH, name: place },
    });
    const loc = await prisma.stockLocation.create({
      data: { branchId: BRANCH, name: place },
    });
    fish = (
      await prisma.ingredient.create({
        data: {
          branchId: BRANCH,
          name: `Poisson ${tag}`,
          unit: 'KG',
          currentStock: 10,
          costPerUnit: 400,
        },
      })
    ).id;
    await prisma.stockMovement.create({
      data: {
        branchId: BRANCH,
        ingredientId: fish,
        type: 'OPENING',
        quantity: 10,
        createdById: admin.id,
      },
    });
    await prisma.stockLevel.create({
      data: { ingredientId: fish, locationId: loc.id, quantity: 10 },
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
          name: `Poisson grillé ${tag}`,
          price: 2000,
          inventoryTracking: 'RECIPE',
          recipeLines: { create: { ingredientId: fish, quantity: 0.5 } },
        },
      })
    ).id;
    cid = (
      await owner
        .post(`/api/v1/cormier/pos/customers${q}`)
        .send({ name: `FC ${tag}`, type: 'passage' })
        .expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('theoretical vs real per department: discount spread, courtesy apart, void, loss and count (TEST 20)', async () => {
    await send(4); // sold: 8 000 HTG, 2 kg
    const c = await send(1); // offered
    await owner
      .post(`/api/v1/cormier/pos/comp${q}`)
      .send({
        target: { lineId: c.round.items[0].lineId, qty: 1 },
        reason: 'Anniversaire',
      })
      .expect(201);
    const v = await send(1); // made, then thrown away
    const t = v.b.tickets.find((x: { no: number }) => x.no === v.round.no);
    for (const status of ['Accepted', 'Preparing'])
      await owner
        .post(`/api/v1/cormier/pos/tickets/${t.id}/status${q}`)
        .send({ status })
        .expect(201);
    await owner
      .post(`/api/v1/cormier/pos/void${q}`)
      .send({
        target: { lineId: v.round.items[0].lineId, qty: 1 },
        reason: 'Produit jeté / détruit (perte confirmée)',
      })
      .expect(201);
    await owner
      .post(`/api/v1/cormier/pos/stock/waste${q}`)
      .send({
        clientRequestId: rid(),
        ingredientId: fish,
        place,
        quantity: 1,
        reason: 'Expiré',
      })
      .expect(201);
    // Left: 10 − 2 − 0.5 − 0.5 − 1 = 6; counted 5.5 → 0.5 kg unexplained.
    await owner
      .post(`/api/v1/cormier/pos/stock/counts${q}`)
      .send({
        clientRequestId: rid(),
        place,
        lines: [{ ingredientId: fish, counted: 5.5 }],
      })
      .expect(201);

    // 10 % off the fiche: net sales 7 200.
    await owner
      .post(`/api/v1/cormier/pos/customers/${cid}/discount${q}`)
      .send({ type: 'pct', value: 10, reason: 'Client régulier' })
      .expect(201);
    await waiter
      .get(`/api/v1/cormier/pos/stock/foodcost${q}&period=week`)
      .expect(403);
    const r = (
      await owner
        .get(`/api/v1/cormier/pos/stock/foodcost${q}&period=week`)
        .expect(200)
    ).body;
    const d = r.departments.find((x: { name: string }) => x.name === place);
    expect(d).toMatchObject({
      sales: 7200,
      theoretical: 800,
      theoreticalPct: 11.11,
      real: 1600, // offered 0.5 kg shown apart
      realPct: 22.22,
      courtesy: 200,
      waste: 400,
      countGap: 200,
      beverage: false,
    });
    expect(r.variances).toContainEqual({
      name: `Poisson ${tag}`,
      place,
      unit: 'kg',
      theoretical: 2,
      real: 4,
      value: 800,
    });
    const day = (
      await owner
        .get(`/api/v1/cormier/pos/stock/foodcost${q}&period=day`)
        .expect(200)
    ).body;
    expect(
      day.departments.find((x: { name: string }) => x.name === place).sales,
    ).toBe(7200);
  });
});
