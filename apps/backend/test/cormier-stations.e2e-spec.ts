/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument -- supertest bodies are untyped by design */
// Cormier RMS — enrolled stations and PIN sign-in (D-007), against a REAL,
// migrated + seeded Postgres. Opt-in:
//   CORMIER_STATIONS_E2E=1 DATABASE_URL=... JWT_SECRET=x npx jest --config ./test/jest-e2e.json --runInBand cormier-stations
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';
import { randomUUID } from 'crypto';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

const run = process.env.CORMIER_STATIONS_E2E ? describe : describe.skip;
const BRANCH = 'demo-branch';
const tag = randomUUID().slice(0, 6);

run('Cormier: stations and PIN sign-in (e2e)', () => {
  let app: INestApplication<App>;
  let owner: ReturnType<typeof request.agent>;
  let station: ReturnType<typeof request.agent>;
  let waiterId: string;
  let stationId: string;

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

    owner = request.agent(app.getHttpServer());
    await owner
      .post('/api/v1/auth/login')
      .send({ email: 'owner@demo.local', password: 'Password123!' })
      .expect(201);
    const roles = (await owner.get('/api/v1/users/roles').expect(200)).body as {
      id: string;
      name: string;
    }[];
    waiterId = (
      await owner
        .post('/api/v1/users')
        .send({
          name: `Serveur ${tag}`,
          email: `serveur-st-${tag}@demo.local`,
          password: 'Password123!',
          roleId: roles.find((r) => r.name === 'WAITER')!.id,
          branchIds: [BRANCH],
        })
        .expect(201)
    ).body.id;
    // A separate browser: the station. It starts unknown.
    station = request.agent(app.getHttpServer());
  });

  afterAll(async () => {
    await app.close();
  });

  it('an unknown browser is told it is not enrolled', async () => {
    const res = await station
      .get('/api/v1/cormier/stations/current')
      .expect(401);
    expect(res.body.code).toBe('STATION_NOT_ENROLLED');
  });

  it('only an administrator sets a colleague PIN, never their own through that route', async () => {
    await owner
      .post(`/api/v1/cormier/staff/${waiterId}/pin`)
      .send({ pin: '12a4' })
      .expect(400);
    await owner
      .post(`/api/v1/cormier/staff/${waiterId}/pin`)
      .send({ pin: '4826' })
      .expect(201);
    const list = (await owner.get('/api/v1/cormier/staff').expect(200))
      .body as {
      id: string;
      hasPin: boolean;
    }[];
    expect(list.find((u) => u.id === waiterId)?.hasPin).toBe(true);
    expect(JSON.stringify(list)).not.toMatch(/pinHash/);
    const me = (await owner.get('/api/v1/auth/me').expect(200)).body;
    await owner
      .post(`/api/v1/cormier/staff/${me.user?.id ?? me.id}/pin`)
      .send({ pin: '1111' })
      .expect(400);
  });

  it('enrols the browser as a station (cookie only, no secret in the body)', async () => {
    // The admin signs in on the station browser to enrol it.
    await station
      .post('/api/v1/auth/login')
      .send({ email: 'owner@demo.local', password: 'Password123!' })
      .expect(201);
    const res = await station
      .post('/api/v1/cormier/stations/enroll')
      .send({
        branchId: BRANCH,
        name: `Caisse ${tag}`,
        serial: `sn-${tag}`,
        location: 'Bar',
      })
      .expect(201);
    stationId = res.body.id;
    expect(res.body.serial).toBe(`SN-${tag}`.toUpperCase());
    expect(JSON.stringify(res.body)).not.toMatch(/token/i);
    expect(String(res.headers['set-cookie'])).toMatch(
      /cormier_station=.*HttpOnly/i,
    );
    await station.post('/api/v1/auth/logout').expect(201);
  });

  it('lists only staff of the branch who have a PIN', async () => {
    const res = await station
      .get('/api/v1/cormier/stations/current')
      .expect(200);
    expect(res.body.station.name).toBe(`Caisse ${tag}`);
    const ids = res.body.staff.map((u: { id: string }) => u.id);
    expect(ids).toContain(waiterId);
    expect(
      res.body.staff.find((u: { id: string }) => u.id === waiterId).roleName,
    ).toBe('WAITER');
    expect(JSON.stringify(res.body)).not.toMatch(/pinHash|password|email/i);
  });

  it('refuses a wrong PIN and opens a session with the right one', async () => {
    await station
      .post('/api/v1/cormier/stations/pin-login')
      .send({ userId: waiterId, pin: '0000' })
      .expect(401);
    const ok = await station
      .post('/api/v1/cormier/stations/pin-login')
      .send({ userId: waiterId, pin: '4826' })
      .expect(201);
    expect(ok.body.user.id).toBe(waiterId);
    const me = (await station.get('/api/v1/auth/me').expect(200)).body;
    expect(me.user?.id ?? me.id).toBe(waiterId);
  });

  it('a waiter cannot enrol stations', async () => {
    await station
      .post('/api/v1/cormier/stations/enroll')
      .send({ branchId: BRANCH, name: 'X', serial: `x-${tag}` })
      .expect(403);
    await station.post('/api/v1/auth/logout').expect(201);
  });

  it('a revoked station can no longer list or sign anyone in', async () => {
    await owner
      .post(`/api/v1/cormier/stations/${stationId}/revoke`)
      .expect(201);
    const res = await station
      .get('/api/v1/cormier/stations/current')
      .expect(403);
    expect(res.body.code).toBe('STATION_REVOKED');
    await station
      .post('/api/v1/cormier/stations/pin-login')
      .send({ userId: waiterId, pin: '4826' })
      .expect(403);
  });
});
