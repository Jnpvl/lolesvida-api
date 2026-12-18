import { HttpException, HttpStatus } from '@nestjs/common';

export type RiotErrorCode =
  | 'riot_not_found'
  | 'riot_unauthorized'
  | 'riot_forbidden'
  | 'riot_rate_limited'
  | 'riot_upstream_error';

export type RiotErrorBody = {
  error: RiotErrorCode;
  message: string;
  statusCode: number;
  retryAfterSeconds?: number;
};

export class RiotApiException extends HttpException {
  readonly code: RiotErrorCode;
  readonly retryAfterSeconds?: number;

  constructor(
    code: RiotErrorCode,
    message: string,
    status: HttpStatus,
    retryAfterSeconds?: number,
  ) {
    const body: RiotErrorBody = {
      error: code,
      message,
      statusCode: status,
      ...(retryAfterSeconds != null ? { retryAfterSeconds } : {}),
    };
    super(body, status);
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function mapRiotStatusToException(
  status: number,
  detail?: string,
  retryAfterSeconds?: number,
): RiotApiException {
  switch (status) {
    case 404:
      return new RiotApiException(
        'riot_not_found',
        detail ?? 'Riot ID or resource not found',
        HttpStatus.NOT_FOUND,
      );
    case 401:
      return new RiotApiException(
        'riot_unauthorized',
        detail ?? 'Riot API key is missing or invalid',
        HttpStatus.UNAUTHORIZED,
      );
    case 403:
      return new RiotApiException(
        'riot_forbidden',
        detail ?? 'Riot API key is forbidden or expired',
        HttpStatus.FORBIDDEN,
      );
    case 429:
      return new RiotApiException(
        'riot_rate_limited',
        detail ?? 'Riot API rate limit reached; retry later',
        HttpStatus.TOO_MANY_REQUESTS,
        retryAfterSeconds,
      );
    default:
      return new RiotApiException(
        'riot_upstream_error',
        detail ?? `Riot API request failed with status ${status}`,
        HttpStatus.BAD_GATEWAY,
      );
  }
}

/** Parse Riot/HTTP Retry-After (seconds or HTTP-date). */
export function parseRetryAfterHeader(
  value: string | undefined,
  fallbackSeconds = 2,
): number {
  if (!value) return fallbackSeconds;
  const asNumber = Number(value);
  if (Number.isFinite(asNumber) && asNumber >= 0) {
    return Math.min(Math.max(asNumber, 0), 120);
  }
  const asDate = Date.parse(value);
  if (!Number.isNaN(asDate)) {
    const seconds = Math.ceil((asDate - Date.now()) / 1000);
    return Math.min(Math.max(seconds, 0), 120);
  }
  return fallbackSeconds;
}
