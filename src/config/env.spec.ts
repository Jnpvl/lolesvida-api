import { EnvValidationError, loadAppEnv, parseCorsOrigins } from './env';

describe('parseCorsOrigins', () => {
  it('parses CORS_ORIGINS comma list', () => {
    expect(
      parseCorsOrigins({
        CORS_ORIGINS: 'http://localhost:3000, https://app.example.com',
      }),
    ).toEqual(['http://localhost:3000', 'https://app.example.com']);
  });

  it('falls back to legacy CORS_ORIGIN', () => {
    expect(
      parseCorsOrigins({ CORS_ORIGIN: 'http://127.0.0.1:5173' }),
    ).toEqual(['http://127.0.0.1:5173']);
  });

  it('prefers CORS_ORIGINS over CORS_ORIGIN', () => {
    expect(
      parseCorsOrigins({
        CORS_ORIGINS: 'http://a.example',
        CORS_ORIGIN: 'http://b.example',
      }),
    ).toEqual(['http://a.example']);
  });
});

describe('loadAppEnv', () => {
  it('requires DATABASE_URL', () => {
    expect(() => loadAppEnv({ PORT: '3001' })).toThrow(EnvValidationError);
  });

  it('returns normalized config', () => {
    const cfg = loadAppEnv({
      DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
      PORT: '3001',
      CORS_ORIGINS: 'http://localhost:3000,http://127.0.0.1:5173',
    });
    expect(cfg.port).toBe(3001);
    expect(cfg.corsOrigins).toEqual([
      'http://localhost:3000',
      'http://127.0.0.1:5173',
    ]);
  });

  it('rejects invalid PORT', () => {
    expect(() =>
      loadAppEnv({
        DATABASE_URL: 'postgresql://localhost/db',
        PORT: 'nope',
      }),
    ).toThrow(/PORT/);
  });
});
