import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

/**
 * Integration e2e against a real Postgres (local or GHA service).
 * Requires DATABASE_URL. Runs without RIOT_API_KEY (mock Riot data).
 */
describe('API (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    delete process.env.RIOT_API_KEY;
    process.env.CORS_ORIGINS =
      process.env.CORS_ORIGINS ?? 'http://127.0.0.1:5173';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/health — Postgres up', async () => {
    const res = await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(res.body).toEqual({
      ok: true,
      service: 'leagueapp-backend',
      database: 'up',
    });
  });

  it('GET /api/dashboard — mock mode with 4 analysis modules', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/dashboard')
      .query({ riotId: 'Demo#NA1', region: 'na1' })
      .expect(200);

    const body = res.body as Record<string, unknown>;

    expect(body.meta).toEqual(
      expect.objectContaining({
        dataSource: 'mock',
        usingMockData: true,
        riotId: expect.any(String),
        region: 'na1',
        matchCount: expect.any(Number),
        patchVersion: expect.any(String),
      }),
    );

    // Module 1 — Pool
    expect(body.pool).toEqual(
      expect.objectContaining({
        summary: expect.objectContaining({
          analyzedGames: expect.any(Number),
        }),
        mains: expect.any(Array),
        traps: expect.any(Array),
        all: expect.any(Array),
      }),
    );

    // Module 2 — Tilt / sessions
    expect(body.tilt).toEqual(
      expect.objectContaining({
        sessionGapMinutes: expect.any(Number),
        stopRule: expect.anything(),
      }),
    );

    // Module 3 — Challenges (official + app)
    expect(body.challenges).toEqual(
      expect.objectContaining({
        official: expect.anything(),
        app: expect.any(Array),
      }),
    );

    // Module 4 — Patch impact
    expect(body.patchImpact).toEqual(
      expect.objectContaining({
        catalogStatus: expect.stringMatching(/^(exact|fallback|empty)$/),
        verdict: expect.any(String),
        dataDragonVersion: expect.any(String),
      }),
    );

    expect(Array.isArray(body.rank)).toBe(true);
  });

  it('GET /api/dashboard — rejects bad riotId', async () => {
    await request(app.getHttpServer())
      .get('/api/dashboard')
      .query({ riotId: 'NoTag', region: 'na1' })
      .expect(400);
  });
});
