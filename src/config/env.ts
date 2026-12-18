/**
 * Startup env parsing + validation for Nest bootstrap / Docker.
 */

export type AppEnv = {
  port: number;
  databaseUrl: string;
  corsOrigins: string[];
  riotApiKey: string | undefined;
};

export class EnvValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EnvValidationError';
  }
}

/** Prefer CORS_ORIGINS; fall back to legacy CORS_ORIGIN. */
export function parseCorsOrigins(
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  const raw =
    env.CORS_ORIGINS?.trim() ||
    env.CORS_ORIGIN?.trim() ||
    'http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173';

  return raw
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
}

/**
 * Validate required env and return normalized config.
 * Required: DATABASE_URL.
 * Optional with defaults: PORT, CORS_ORIGINS / CORS_ORIGIN.
 */
export function loadAppEnv(env: NodeJS.ProcessEnv = process.env): AppEnv {
  const databaseUrl = env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new EnvValidationError(
      'Missing required env DATABASE_URL (Postgres connection string). See .env.example.',
    );
  }

  const portRaw = env.PORT?.trim() || '3001';
  const port = Number(portRaw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new EnvValidationError(
      `Invalid PORT "${portRaw}" — expected an integer 1–65535.`,
    );
  }

  const corsOrigins = parseCorsOrigins(env);
  if (corsOrigins.length === 0) {
    throw new EnvValidationError(
      'CORS_ORIGINS resolved to an empty list. Set comma-separated origins in .env.',
    );
  }

  return {
    port,
    databaseUrl,
    corsOrigins,
    riotApiKey: env.RIOT_API_KEY?.trim() || undefined,
  };
}
