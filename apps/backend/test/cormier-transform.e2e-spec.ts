/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-return -- supertest bodies are untyped by design */
// Cormier RMS — étape 4e (D-025): transformations (entered, validated by another person, yield, cost split).
// Real, migrated + seeded Postgres. Opt-in:
//   CORMIER_POS_E2E=1 DATABASE_URL=... JWT_SECRET=x npx jest --config ./test/jest-e2e.json --runInBand cormier-transform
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

run('Cormier: transformations (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let owner: ReturnType<typeof request.agent>;
  let chef: ReturnType<typeof request.agent>;
  let store: ReturnType<typeof request.agent>;
  let waiter: ReturnType<typeof request.agent>;
  let ownerId: string;
  let raw: string;
  let filet: string;
  let parures: string;
  let tr: string;
  let place: string;
  const level = async (id: string) =>
    Number(
      (
        await prisma.stockLevel.findUnique({
          where: {
            ingredientId_locationId: { ingredientId: id, locationId: place },
          },
        })
      )?.quantity ?? 0,
    );
  const agent = async (role: string) => {
    const roles = (await owner.get('/api/v1/users/roles').expect(200)).body;
    const email = `${role.toLowerCase()}-tr-${tag}@demo.local`;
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
  const submit = (
    a: typeof owner,
    amounts: number[],
    quantity = 10,
    reason?: string,
  ) =>
    a.post(`/api/v1/cormier/pos/stock/transformations/${tr}/runs${q}`).send({
      clientRequestId: rid(),
      quantity,
      amounts,
      ...(reason ? { reason } : {}),
    });
  const validate = (a: typeof owner, id: string, body = {}) =>
    a
      .post(`/api/v1/cormier/pos/stock/transformation-runs/${id}/validate${q}`)
      .send(body);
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
    ownerId = (await owner.get('/api/v1/auth/me').expect(200)).body.user.id;
    chef = await agent('CHEF');
    store = await agent('INVENTORY_MANAGER');
    waiter = await agent('WAITER');
    place = (
      await prisma.stockLocation.create({
        data: { branchId: BRANCH, name: `Cour ${tag}` },
      })
    ).id;
    const mk = (name: string, stock: number, cost: number) =>
      prisma.ingredient.create({
        data: {
          branchId: BRANCH,
          name: `${name} ${tag}`,
          unit: 'KG',
          currentStock: stock,
          costPerUnit: cost,
        },
      });
    raw = (await mk('Poisson entier', 20, 520)).id;
    filet = (await mk('Filet', 0, 0)).id;
    parures = (await mk('Parures', 0, 0)).id;
    const admin = await prisma.user.findFirstOrThrow({
      where: { email: 'owner@demo.local' },
    });
    await prisma.stockMovement.create({
      data: {
        branchId: BRANCH,
        ingredientId: raw,
        type: 'OPENING',
        quantity: 20,
        createdById: admin.id,
      },
    });
    await prisma.stockLevel.create({
      data: { ingredientId: raw, locationId: place, quantity: 20 },
    });
    tr = (
      await prisma.cormierTransformation.create({
        data: {
          branchId: BRANCH,
          code: `t-${tag}`,
          name: `Poisson entier → filets ${tag}`,
          sourceId: raw,
          locationId: place,
          outputs: [
            [filet, 0.55, 0.85],
            [parures, 0.25, 0.15],
          ],
          tolerance: 3,
          maxHours: 12,
        },
      })
    ).id;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('entered by one, validated by another; stock moves only at validation; cost split', async () => {
    await submit(waiter, [5.5, 2.4]).expect(403);
    const body = { clientRequestId: rid(), quantity: 10, amounts: [5.5, 2.4] };
    const r = (
      await chef
        .post(`/api/v1/cormier/pos/stock/transformations/${tr}/runs${q}`)
        .send(body)
        .expect(201)
    ).body;
    expect(r.no).toMatch(/^TR-\d{4}$/);
    expect(
      (
        await chef
          .post(`/api/v1/cormier/pos/stock/transformations/${tr}/runs${q}`)
          .send(body)
          .expect(201)
      ).body.duplicate,
    ).toBe(true);
    expect(await level(raw)).toBe(20);
    // 10 kg already entered: only 10 kg left to transform.
    expect(
      JSON.stringify((await submit(chef, [8, 3], 15).expect(409)).body),
    ).toContain('STOCK_SHORT');
    const v = await view();
    expect(
      v.transformPending.find((p: { id: string }) => p.id === r.id),
    ).toMatchObject({ q: 10, am: [5.5, 2.4] });
    await validate(chef, r.id).expect(403);
    await validate(store, r.id).expect(403);
    await validate(owner, r.id).expect(201);
    await validate(owner, r.id).expect(409);
    expect(await level(raw)).toBe(10);
    expect(await level(filet)).toBe(5.5);
    expect(await level(parures)).toBe(2.4);
    const f = await prisma.ingredient.findUniqueOrThrow({
      where: { id: filet },
    });
    expect(Number(f.costPerUnit)).toBeCloseTo(803.6364, 3);
    const loss = await prisma.cormierWaste.findFirst({
      where: { ingredientId: raw, locationId: place },
    });
    expect(loss).toMatchObject({ alreadyDeducted: true });
    expect(Number(loss!.quantity)).toBe(2.1);
    expect(Number(loss!.unitCost)).toBe(0);
    const t = await prisma.cormierTransformation.findUniqueOrThrow({
      where: { id: tr },
    });
    expect(Number(t.lastYield)).toBeCloseTo(0.79);
    const log = (await view()).transformLog.find(
      (l: { id: string }) => l.id === r.id,
    );
    expect(log.lot).toMatchObject({ total: 5200, loss: 2.1 });
    expect(log.lot.outputs.map((o: { value: number }) => o.value)).toEqual([
      4420, 780,
    ]);
  });

  it('out of tolerance: reason required, manager approval for the chef', async () => {
    expect(
      JSON.stringify((await submit(store, [2.5, 1], 5).expect(409)).body),
    ).toContain('REASON_REQUIRED');
    const r = (await submit(store, [2.5, 1], 5, 'Poisson abîmé').expect(201))
      .body;
    expect(
      JSON.stringify((await validate(chef, r.id).expect(403)).body),
    ).toContain('APPROVAL_REQUIRED');
    await validate(chef, r.id, {
      approval: { approverId: ownerId, pin: '1234' },
    }).expect(201);
    const run = await prisma.cormierTransformationRun.findUniqueOrThrow({
      where: { id: r.id },
    });
    expect(run).toMatchObject({
      status: 'Validated',
      approvalMode: 'pin',
      validatedById: ownerId,
    });
    expect(
      (await view()).yieldNotices.some((n: { no: string }) => n.no === r.no),
    ).toBe(true);
  });

  it('rejected: nothing moves; settings are audited', async () => {
    const before = await level(raw);
    const r = (await submit(chef, [1.1, 0.5], 2).expect(201)).body;
    await chef
      .post(`/api/v1/cormier/pos/stock/transformation-runs/${r.id}/reject${q}`)
      .send({ reason: 'Pesée non conforme' })
      .expect(403);
    await owner
      .post(`/api/v1/cormier/pos/stock/transformation-runs/${r.id}/reject${q}`)
      .send({ reason: 'Pesée non conforme' })
      .expect(201);
    expect(await level(raw)).toBe(before);
    await waiter
      .post(`/api/v1/cormier/pos/stock/transformations/${tr}/settings${q}`)
      .send({ tolerance: 5, maxHours: 24, place: `Cour ${tag}` })
      .expect(403);
    await owner
      .post(`/api/v1/cormier/pos/stock/transformations/${tr}/settings${q}`)
      .send({ tolerance: 5, maxHours: 24, place: `Cour ${tag}` })
      .expect(201);
    const x = (await view()).transformations.find(
      (t: { id: string }) => t.id === tr,
    );
    expect(x).toMatchObject({
      tol: 5,
      maxH: 24,
      tolChecked: true,
      loc: `Cour ${tag}`,
    });
  });
});
