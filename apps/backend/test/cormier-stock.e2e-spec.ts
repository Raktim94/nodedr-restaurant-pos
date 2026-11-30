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

  describe('mouvements du store (étape 4b, D-022)', () => {
    let chef: ReturnType<typeof request.agent>;
    let store: ReturnType<typeof request.agent>;
    let ownerId: string;
    let rice: string;
    let storePlace: string;
    const agent = async (role: string) => {
      const roles = (await owner.get('/api/v1/users/roles').expect(200)).body;
      const email = `${role.toLowerCase()}-st-${tag}@demo.local`;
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
    const at = async (ingredientId: string, name: string) => {
      const l = await prisma.stockLevel.findFirst({
        where: { ingredientId, location: { branchId: BRANCH, name } },
      });
      return Number(l?.quantity ?? 0);
    };
    const totalOf = async (id: string) =>
      Number(
        (await prisma.ingredient.findUniqueOrThrow({ where: { id } }))
          .currentStock,
      );
    const view = async (a = owner) =>
      (await a.get(`/api/v1/cormier/pos/stock${q}`).expect(200)).body;

    beforeAll(async () => {
      chef = await agent('CHEF');
      store = await agent('INVENTORY_MANAGER');
      ownerId = (await owner.get('/api/v1/auth/me').expect(200)).body.user.id;
      storePlace = (
        await prisma.stockLocation.create({
          data: { branchId: BRANCH, name: `Store ${tag}` },
        })
      ).id;
      rice = (
        await prisma.ingredient.create({
          data: {
            branchId: BRANCH,
            name: `Riz ${tag}`,
            unit: 'KG',
            currentStock: 20,
            costPerUnit: 100,
          },
        })
      ).id;
      await prisma.stockLevel.create({
        data: { ingredientId: rice, locationId: storePlace, quantity: 20 },
      });
    });

    it('internal request: approve → prepare → dispatch → receive in two parts (TEST 17)', async () => {
      const body = {
        clientRequestId: rid(),
        ingredientId: rice,
        fromPlace: `Store ${tag}`,
        toPlace: `Grill ${tag}`,
        quantity: 5,
      };
      const r = (
        await chef
          .post(`/api/v1/cormier/pos/stock/requests${q}`)
          .send(body)
          .expect(201)
      ).body;
      expect(
        (
          await chef
            .post(`/api/v1/cormier/pos/stock/requests${q}`)
            .send(body)
            .expect(201)
        ).body.duplicate,
      ).toBe(true);
      const step = (a: typeof owner, action: string, extra = {}) =>
        a
          .post(`/api/v1/cormier/pos/stock/requests/${r.id}${q}`)
          .send({ action, ...extra });
      await step(chef, 'approve').expect(403);
      await step(store, 'prepare').expect(409);
      await step(owner, 'approve').expect(201);
      await step(waiter, 'prepare').expect(403);
      await step(store, 'prepare').expect(201);
      await step(store, 'dispatch').expect(201);
      expect(await at(rice, `Store ${tag}`)).toBe(15);
      expect(await at(rice, 'En transit')).toBe(5);
      await step(chef, 'receive', { quantity: 6 }).expect(400);
      expect(
        (await step(chef, 'receive', { quantity: 3 }).expect(201)).body.status,
      ).toBe('Dispatched');
      expect(
        (await step(chef, 'receive', { quantity: 2 }).expect(201)).body.status,
      ).toBe('Received');
      expect(await at(rice, `Grill ${tag}`)).toBe(5);
      expect(await at(rice, 'En transit')).toBe(0);
      expect(await totalOf(rice)).toBe(20);
      const v = await view();
      expect(
        v.requests.find((x: { id: string }) => x.id === r.id),
      ).toMatchObject({
        st: 'Received',
        from: `Grill ${tag}`,
        received: 5,
      });
    });

    it('declared loss leaves the place and the total; never more than the place holds', async () => {
      const w = (qty: number, a = chef) =>
        a.post(`/api/v1/cormier/pos/stock/waste${q}`).send({
          clientRequestId: rid(),
          ingredientId: rice,
          place: `Grill ${tag}`,
          quantity: qty,
          reason: 'Casse',
        });
      await w(1, waiter).expect(403);
      await w(50).expect(409);
      await w(1).expect(201);
      expect(await at(rice, `Grill ${tag}`)).toBe(4);
      expect(await totalOf(rice)).toBe(19);
      const loss = (await view()).waste.find(
        (x: { it: string }) => x.it === `Riz ${tag}`,
      );
      expect(loss).toMatchObject({ why: 'Casse', v: 100 });
    });

    it('count of a place: manager approval, adjustment recorded (TEST 18)', async () => {
      const body = {
        clientRequestId: rid(),
        place: `Grill ${tag}`,
        lines: [{ ingredientId: rice, counted: 3.5 }],
      };
      const no = await store
        .post(`/api/v1/cormier/pos/stock/counts${q}`)
        .send(body)
        .expect(403);
      expect(JSON.stringify(no.body)).toContain('APPROVAL_REQUIRED');
      const ok = (
        await store
          .post(`/api/v1/cormier/pos/stock/counts${q}`)
          .send({ ...body, approval: { approverId: ownerId, pin: '1234' } })
          .expect(201)
      ).body;
      expect(ok.no).toMatch(/^INV-0\d+$/);
      expect(await at(rice, `Grill ${tag}`)).toBe(3.5);
      expect(await totalOf(rice)).toBe(18.5);
      const adj = await prisma.stockMovement.findFirst({
        where: { ingredientId: rice, type: 'ADJUSTMENT' },
      });
      expect(Number(adj!.quantity)).toBe(-0.5);
    });

    it('dish sent back for quality after preparation: review, then loss without new deduction', async () => {
      await send([{ pid: dish, q: 1 }]);
      const before = await total();
      const b = await boot();
      const round = b.accounts[cid].rounds.at(-1);
      const t = b.tickets.find((x: { no: number }) => x.no === round.no);
      for (const status of ['Accepted', 'Preparing'])
        await owner
          .post(`/api/v1/cormier/pos/tickets/${t.id}/status${q}`)
          .send({ status })
          .expect(201);
      await owner
        .post(`/api/v1/cormier/pos/void${q}`)
        .send({
          target: { lineId: round.items[0].lineId, qty: 1 },
          reason: 'Problème qualité',
        })
        .expect(201);
      let v = await view();
      const item = v.voidReview.find(
        (x: { no: number; status: string }) =>
          x.no === round.no && x.status === 'À vérifier',
      );
      expect(item).toBeTruthy();
      expect(v.notices.some((n: { no: number }) => n.no === round.no)).toBe(
        true,
      );
      await waiter
        .post(`/api/v1/cormier/pos/voids/${item.id}/review${q}`)
        .send({ decision: 'waste', reason: 'Poisson gâté' })
        .expect(403);
      await owner
        .post(`/api/v1/cormier/pos/voids/${item.id}/review${q}`)
        .send({ decision: 'waste', reason: 'Poisson gâté' })
        .expect(201);
      await owner
        .post(`/api/v1/cormier/pos/voids/${item.id}/review${q}`)
        .send({ decision: 'waste', reason: 'Poisson gâté' })
        .expect(409);
      expect(await total()).toBe(before);
      const rows = await prisma.cormierWaste.findMany({
        where: { voidId: item.id },
      });
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        alreadyDeducted: true,
        ingredientId: ingId,
      });
      expect(Number(rows[0].quantity)).toBe(0.5);
      v = await view();
      expect(
        v.waste.some((x: { why: string }) =>
          x.why.startsWith(`Void CMD-${round.no}`),
        ),
      ).toBe(true);
    });

    it('"Produit jeté" after preparation is a loss at once; "servi" is none', async () => {
      await send([{ pid: dish, q: 2 }]);
      const b = await boot();
      const round = b.accounts[cid].rounds.at(-1);
      const t = b.tickets.find((x: { no: number }) => x.no === round.no);
      for (const status of ['Accepted', 'Preparing'])
        await owner
          .post(`/api/v1/cormier/pos/tickets/${t.id}/status${q}`)
          .send({ status })
          .expect(201);
      await owner
        .post(`/api/v1/cormier/pos/void${q}`)
        .send({
          target: { lineId: round.items[0].lineId, qty: 1 },
          reason: 'Produit jeté / détruit (perte confirmée)',
        })
        .expect(201);
      const bb = await boot();
      const left = bb.accounts[cid].rounds
        .at(-1)
        .items.find((l: { void?: unknown }) => !l.void);
      await owner
        .post(`/api/v1/cormier/pos/void${q}`)
        .send({
          target: { lineId: left.lineId, qty: 1 },
          reason: 'Correction facturation (produit servi)',
        })
        .expect(201);
      const vs = await prisma.cormierVoid.findMany({
        where: { orderId: bb.accounts[cid].orderId },
        orderBy: { createdAt: 'desc' },
        take: 2,
      });
      expect(vs.map((x) => x.disposition).sort()).toEqual(['none', 'waste']);
      const lost = vs.find((x) => x.disposition === 'waste')!;
      expect(
        await prisma.cormierWaste.count({ where: { voidId: lost.id } }),
      ).toBe(1);
    });
    describe('règles de stock et production (étape 4c, D-023)', () => {
      let sauce: string;
      const rule = (a: typeof owner, id: string, body: object) =>
        a.post(`/api/v1/cormier/pos/stock/rules/${id}${q}`).send(body);

      it('stock rule of a dish: menu.price only, every version audited', async () => {
        await rule(waiter, noRecipe, {
          type: 'recipe',
          lines: [[rice, 0.2]],
          reason: 'Fiche validée',
        }).expect(403);
        await rule(owner, noRecipe, {
          type: 'direct',
          lines: [
            [rice, 1],
            [ingId, 1],
          ],
          reason: 'Erreur',
        }).expect(400);
        await rule(owner, noRecipe, {
          type: 'recipe',
          lines: [[rice, 0.2]],
          reason: 'Fiche validée',
        }).expect(201);
        let v = await view();
        expect(v.rules[noRecipe]).toBe('recipe');
        expect(v.recipes[noRecipe]).toEqual([[rice, 0.2]]);
        await rule(owner, noRecipe, {
          type: 'none',
          lines: [],
          reason: 'Prestation sans stock',
        }).expect(201);
        v = await view();
        expect(v.rules[noRecipe]).toBe('none');
        expect(v.recipes[noRecipe]).toBeUndefined();
        const audits = await prisma.auditLog.findMany({
          where: { entityId: noRecipe, action: 'cormier.stock_rule' },
          orderBy: { createdAt: 'asc' },
        });
        expect(audits).toHaveLength(2);
        expect(audits[1].metadata).toMatchObject({
          before: { type: 'recipe', lines: [[rice, 0.2]] },
          after: { type: 'none' },
          reason: 'Prestation sans stock',
        });
        // No stock: sold without deduction and without alert.
        const r = await send([{ pid: noRecipe, q: 1 }]);
        expect(r.body.stockAlerts).toEqual([]);
      });

      it('production lot: inputs leave the place, the prepared item enters at their cost', async () => {
        sauce = (
          await prisma.ingredient.create({
            data: {
              branchId: BRANCH,
              name: `Sauce ${tag}`,
              unit: 'L',
              kind: 'PREPARED',
              storageLocation: `Grill ${tag}`,
              parLevel: 4,
              preparation: {
                create: {
                  branchId: BRANCH,
                  batchOutputQty: 2,
                  lines: { create: { ingredientId: rice, quantity: 1 } },
                },
              },
            },
          })
        ).id;
        const riceBefore = await at(rice, `Grill ${tag}`);
        const body = {
          clientRequestId: rid(),
          ingredientId: sauce,
          quantity: 4,
          expiry: '2026-12-02',
        };
        await waiter
          .post(`/api/v1/cormier/pos/stock/production${q}`)
          .send(body)
          .expect(403);
        const r = (
          await chef
            .post(`/api/v1/cormier/pos/stock/production${q}`)
            .send(body)
            .expect(201)
        ).body;
        expect(r.no).toMatch(/^PR-\d{4}$/);
        expect(r.total).toBe(0); // the chef does not see costs
        expect(
          Number(
            (
              await prisma.cormierProductionLot.findUniqueOrThrow({
                where: { id: r.id },
              })
            ).totalCost,
          ),
        ).toBe(200);
        expect(
          (
            await chef
              .post(`/api/v1/cormier/pos/stock/production${q}`)
              .send(body)
              .expect(201)
          ).body.duplicate,
        ).toBe(true);
        expect(await at(rice, `Grill ${tag}`)).toBe(riceBefore - 2);
        expect(await at(sauce, `Grill ${tag}`)).toBe(4);
        const s = await prisma.ingredient.findUniqueOrThrow({
          where: { id: sauce },
        });
        expect(Number(s.currentStock)).toBe(4);
        expect(Number(s.costPerUnit)).toBe(50);
        const big = await chef
          .post(`/api/v1/cormier/pos/stock/production${q}`)
          .send({ ...body, clientRequestId: rid(), quantity: 100 })
          .expect(409);
        expect(JSON.stringify(big.body)).toContain('STOCK_SHORT');
        const v = await view();
        expect(
          v.preparations.find((p: { id: string }) => p.id === sauce),
        ).toMatchObject({
          plan: 4,
          done: 4,
          ing: [[rice, 0.5]],
          exp: '02/12',
        });
        expect(v.prodlog[0]).toMatchObject({
          no: r.no,
          quantity: 4,
          total: 200,
        });
      });

      it('a dish using the prepared item takes the sauce, never the raw rice again (TEST 16)', async () => {
        await rule(owner, noRecipe, {
          type: 'recipe',
          lines: [[sauce, 0.25]],
          reason: 'Fiche validée',
        }).expect(201);
        const riceBefore = await at(rice, `Grill ${tag}`);
        const r = await send([{ pid: noRecipe, q: 2 }]);
        expect(r.body.stockAlerts).toEqual([]);
        expect(await at(sauce, `Grill ${tag}`)).toBe(3.5);
        expect(await at(rice, `Grill ${tag}`)).toBe(riceBefore);
        expect(
          (await view()).preparations.find(
            (p: { id: string }) => p.id === sauce,
          ).used,
        ).toBe(0.5);
      });
    });
  });
});
