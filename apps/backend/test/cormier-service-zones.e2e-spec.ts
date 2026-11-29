/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument -- supertest bodies are untyped by design */
// Cormier RMS — customer-centric POS, step 1: service zones and dine-in
// orders without a table (TEST 01, TEST 03), against a REAL, migrated +
// seeded Postgres. Opt-in:
//   CORMIER_ZONES_E2E=1 DATABASE_URL=... JWT_SECRET=x npx jest --config ./test/jest-e2e.json --runInBand cormier-service-zones
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';
import { randomUUID } from 'crypto';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';

const run = process.env.CORMIER_ZONES_E2E ? describe : describe.skip;
const BRANCH = 'demo-branch';
const q = `?branchId=${BRANCH}`;
const tag = randomUUID().slice(0, 6);

run('Cormier: service zones + dine-in without table (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let owner: ReturnType<typeof request.agent>;
  let waiter: ReturnType<typeof request.agent>;
  let menuItemId: string;
  let customerId: string;
  const zone: Record<string, string> = {};

  const api = (a: ReturnType<typeof request.agent>) => ({
    get: (p: string) => a.get(`/api/v1${p}`),
    post: (p: string, b?: object) => a.post(`/api/v1${p}`).send(b),
    patch: (p: string, b?: object) => a.patch(`/api/v1${p}`).send(b),
    del: (p: string) => a.delete(`/api/v1${p}`),
  });
  const o = () => api(owner);
  const w = () => api(waiter);
  const item = (quantity = 1) => ({ menuItemId, quantity, modifierIds: [] });

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ThrottlerStorage)
      .useValue({
        increment: () =>
          Promise.resolve({
            totalHits: 1,
            timeToExpire: 60,
            isBlocked: false,
            timeToBlockExpire: 0,
          }),
      })
      .compile();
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

    const roles = (await o().get('/users/roles').expect(200)).body as {
      id: string;
      name: string;
    }[];
    const email = `waiter-zones-${tag}@demo.local`;
    await o()
      .post('/users', {
        name: `Waiter ${tag}`,
        email,
        password: 'Password123!',
        roleId: roles.find((r) => r.name === 'WAITER')!.id,
        branchIds: [BRANCH],
      })
      .expect(201);
    waiter = request.agent(app.getHttpServer());
    await waiter
      .post('/api/v1/auth/login')
      .send({ email, password: 'Password123!' })
      .expect(201);

    const cats = (await o().get(`/menu/categories${q}`).expect(200)).body;
    menuItemId = (
      await o()
        .post(`/menu/items${q}`, {
          categoryId: cats[0].id,
          name: `Poulet grillé-${tag}`,
          price: 1200,
          taxRatePercent: 0,
        })
        .expect(201)
    ).body.id;

    // Fictitious guest only (no real customer data in development).
    customerId = (
      await prisma.customer.create({
        data: { branchId: BRANCH, name: `Client test ${tag}` },
      })
    ).id;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('zones', () => {
    it('creates the Cormier default zones once (idempotent)', async () => {
      await o().post(`/service-zones/defaults${q}`).expect(201);
      const again = await o().post(`/service-zones/defaults${q}`).expect(201);
      expect(again.body.created).toBe(0);
      const names = (await o().get(`/service-zones${q}`).expect(200)).body.map(
        (z: { name: string }) => z.name,
      );
      expect(names).toEqual(
        expect.arrayContaining([
          'Plage',
          'Terrasse',
          'Restaurant',
          'Bar',
          'Chambre',
        ]),
      );
    });

    it('lets an admin add zones; refuses a duplicate name', async () => {
      for (const n of ['Plage', 'Restaurant', 'Piscine']) {
        zone[n] = (
          await o()
            .post(`/service-zones${q}`, { name: `${n} ${tag}`, sortOrder: 5 })
            .expect(201)
        ).body.id;
      }
      await o()
        .post(`/service-zones${q}`, { name: `Plage ${tag}` })
        .expect(409);
    });

    it('a waiter can list zones but not change them', async () => {
      const list = (await w().get(`/service-zones${q}`).expect(200)).body;
      expect(list.some((z: { id: string }) => z.id === zone.Plage)).toBe(true);
      await w()
        .post(`/service-zones${q}`, { name: `Waiter ${tag}` })
        .expect(403);
      await w()
        .patch(`/service-zones/${zone.Plage}${q}`, { name: 'X' })
        .expect(403);
      await w().del(`/service-zones/${zone.Plage}${q}`).expect(403);
    });

    it('records before/after values when a zone is renamed', async () => {
      await o()
        .patch(`/service-zones/${zone.Piscine}${q}`, {
          name: `Piscine bis ${tag}`,
        })
        .expect(200);
      const log = await prisma.auditLog.findFirst({
        where: { action: 'service_zone.updated', entityId: zone.Piscine },
        orderBy: { createdAt: 'desc' },
      });
      expect(log?.metadata).toMatchObject({
        before: { name: `Piscine ${tag}` },
        after: { name: `Piscine bis ${tag}` },
      });
    });
  });

  describe('dine-in without a table (TEST 01)', () => {
    let orderId: string;

    it('opens a dine-in order for a customer in a zone, with no table', async () => {
      const res = await w()
        .post(`/orders${q}`, {
          type: 'DINE_IN',
          customerId,
          serviceZoneId: zone.Plage,
          items: [item(2)],
        })
        .expect(201);
      orderId = res.body.id;
      const order = (await w().get(`/orders/${orderId}${q}`).expect(200)).body;
      expect(order.tableId).toBeNull();
      expect(order.customerId).toBe(customerId);
      expect(order.serviceZone.name).toBe(`Plage ${tag}`);
    });

    it('appears in open orders with its zone', async () => {
      const open = (await w().get(`/orders${q}`).expect(200)).body as {
        id: string;
        serviceZone: { name: string } | null;
      }[];
      expect(open.find((x) => x.id === orderId)?.serviceZone?.name).toBe(
        `Plage ${tag}`,
      );
    });

    it("lists a guest's open bills by customer", async () => {
      const mine = (
        await w().get(`/orders${q}&customerId=${customerId}`).expect(200)
      ).body as { id: string; customerId: string }[];
      expect(mine.map((x) => x.id)).toEqual([orderId]);
    });

    it('refuses an unknown or inactive zone', async () => {
      await w()
        .post(`/orders${q}`, {
          type: 'DINE_IN',
          serviceZoneId: 'does-not-exist',
          items: [item()],
        })
        .expect(400);
      const inactive = (
        await o()
          .post(`/service-zones${q}`, {
            name: `Fermée ${tag}`,
            isActive: false,
          })
          .expect(201)
      ).body.id;
      await w()
        .post(`/orders${q}`, {
          type: 'DINE_IN',
          serviceZoneId: inactive,
          items: [item()],
        })
        .expect(400);
    });

    it('moves the guest to another zone without losing the bill (TEST 03)', async () => {
      const before = (await w().get(`/orders/${orderId}${q}`).expect(200)).body;
      await w()
        .post(`/orders/${orderId}/items${q}`, { items: [item(1)] })
        .expect(201);
      await w()
        .patch(`/orders/${orderId}${q}`, { serviceZoneId: zone.Restaurant })
        .expect(200);
      const after = (await w().get(`/orders/${orderId}${q}`).expect(200)).body;
      expect(after.serviceZone.name).toBe(`Restaurant ${tag}`);
      expect(after.customerId).toBe(customerId);
      expect(
        after.items.reduce(
          (n: number, i: { quantity: number }) => n + i.quantity,
          0,
        ),
      ).toBe(3);
      expect(after.items.length).toBeGreaterThanOrEqual(before.items.length);
      const log = await prisma.auditLog.findFirst({
        where: { action: 'order.zone_changed', entityId: orderId },
      });
      expect(log?.metadata).toMatchObject({
        fromServiceZoneId: zone.Plage,
        toServiceZoneId: zone.Restaurant,
      });
    });
  });

  describe('deleting zones', () => {
    it('deactivates a zone that has orders instead of deleting it', async () => {
      const res = await o()
        .del(`/service-zones/${zone.Restaurant}${q}`)
        .expect(200);
      expect(res.body).toMatchObject({ deleted: false, deactivated: true });
      const all = (await o().get(`/service-zones${q}&all=1`).expect(200)).body;
      expect(
        all.find((z: { id: string }) => z.id === zone.Restaurant)?.isActive,
      ).toBe(false);
      const active = (await o().get(`/service-zones${q}`).expect(200)).body;
      expect(active.some((z: { id: string }) => z.id === zone.Restaurant)).toBe(
        false,
      );
    });

    it('deletes an unused zone', async () => {
      const res = await o()
        .del(`/service-zones/${zone.Piscine}${q}`)
        .expect(200);
      expect(res.body).toMatchObject({ deleted: true });
    });
  });
});
