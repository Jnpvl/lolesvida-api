import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosError, AxiosInstance } from 'axios';
import { RiotRateLimiter } from './rate-limiter';
import { normalizePlatform, regionalRouting } from './regions';
import {
  mapRiotStatusToException,
  parseRetryAfterHeader,
  RiotApiException,
} from './riot.errors';
import { TtlCache } from './ttl-cache';
import {
  mockAccount,
  mockChallenges,
  mockLeagueEntries,
  mockMasteries,
  mockMatchById,
  mockMatchIds,
} from './mock-data';

export type RiotDataSource = 'riot' | 'mock';

type MasteryRow = {
  championId: number;
  championLevel: number;
  championPoints: number;
  lastPlayTime: number;
};

@Injectable()
export class RiotService {
  private readonly logger = new Logger(RiotService.name);
  private readonly limiter = new RiotRateLimiter();
  private readonly http: AxiosInstance;
  private readonly apiKey: string | undefined;
  private readonly maxRetries: number;
  private readonly profileTtlMs: number;
  private readonly accountCache: TtlCache<{
    puuid: string;
    gameName: string;
    tagLine: string;
  }>;
  private readonly masteryCache: TtlCache<MasteryRow[]>;
  private readonly leagueCache: TtlCache<unknown[]>;
  private readonly challengesCache: TtlCache<Record<string, unknown>>;

  readonly usingMock: boolean;
  readonly dataSource: RiotDataSource;

  constructor(private readonly config: ConfigService) {
    this.apiKey = this.config.get<string>('RIOT_API_KEY')?.trim() || undefined;
    this.usingMock = !this.apiKey;
    this.dataSource = this.usingMock ? 'mock' : 'riot';
    this.maxRetries = Number(this.config.get('RIOT_MAX_RETRIES') ?? 3);
    this.profileTtlMs =
      Number(this.config.get('RIOT_PROFILE_TTL_SECONDS') ?? 300) * 1000;

    this.accountCache = new TtlCache(this.profileTtlMs);
    this.masteryCache = new TtlCache(this.profileTtlMs);
    this.leagueCache = new TtlCache(this.profileTtlMs);
    this.challengesCache = new TtlCache(this.profileTtlMs);

    this.http = axios.create({
      timeout: 15_000,
      headers: this.apiKey ? { 'X-Riot-Token': this.apiKey } : {},
      validateStatus: () => true,
    });

    if (this.usingMock) {
      this.logger.warn(
        'RIOT_API_KEY not set — using mock Riot data for all endpoints.',
      );
    }
  }

  private platformHost(platform: string) {
    return `https://${normalizePlatform(platform)}.api.riotgames.com`;
  }

  private regionalHost(platform: string) {
    return `https://${regionalRouting(platform)}.api.riotgames.com`;
  }

  /**
   * GET with local rate limiter, Retry-After handling on 429, and structured errors.
   */
  async getJson<T>(url: string): Promise<T> {
    let attempt = 0;
    let lastRetryAfter: number | undefined;

    while (attempt <= this.maxRetries) {
      attempt += 1;
      try {
        const data = await this.limiter.schedule(async () => {
          const res = await this.http.get<T>(url);
          const status = res.status;

          if (status >= 200 && status < 300) {
            return res.data;
          }

          const retryAfter = parseRetryAfterHeader(
            String(res.headers['retry-after'] ?? ''),
          );

          if (status === 429 && attempt <= this.maxRetries) {
            lastRetryAfter = retryAfter;
            const waitMs = Math.max(retryAfter * 1000, 500) * attempt;
            this.logger.warn(
              `Riot 429 on ${url}; waiting ${waitMs}ms (attempt ${attempt}/${this.maxRetries})`,
            );
            await sleep(waitMs);
            throw new RetrySignal(retryAfter);
          }

          throw mapRiotStatusToException(
            status,
            undefined,
            status === 429 ? retryAfter : undefined,
          );
        });
        return data;
      } catch (err) {
        if (err instanceof RetrySignal) {
          lastRetryAfter = err.retryAfterSeconds;
          continue;
        }
        if (err instanceof RiotApiException) {
          throw err;
        }
        if (axios.isAxiosError(err)) {
          throw this.mapAxiosError(err);
        }
        throw err;
      }
    }

    throw mapRiotStatusToException(
      429,
      'Riot API rate limit reached after retries',
      lastRetryAfter,
    );
  }

  private mapAxiosError(err: AxiosError): RiotApiException {
    const status = err.response?.status;
    if (status) {
      const retryAfter = parseRetryAfterHeader(
        String(err.response?.headers?.['retry-after'] ?? ''),
      );
      return mapRiotStatusToException(status, err.message, retryAfter);
    }
    return mapRiotStatusToException(
      502,
      err.message || 'Riot API network error',
    );
  }

  async resolveAccount(gameName: string, tagLine: string, platform: string) {
    if (this.usingMock) {
      return mockAccount(gameName, tagLine);
    }
    const cacheKey = `${normalizePlatform(platform)}:${gameName.toLowerCase()}#${tagLine.toLowerCase()}`;
    const cached = this.accountCache.get(cacheKey);
    if (cached) return cached;

    const host = this.regionalHost(platform);
    const account = await this.getJson<{
      puuid: string;
      gameName: string;
      tagLine: string;
    }>(
      `${host}/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`,
    );
    this.accountCache.set(cacheKey, account);
    return account;
  }

  async getMatchIds(puuid: string, platform: string, count = 30) {
    if (this.usingMock) {
      return mockMatchIds(puuid, count);
    }
    const host = this.regionalHost(platform);
    return this.getJson<string[]>(
      `${host}/lol/match/v5/matches/by-puuid/${puuid}/ids?start=0&count=${count}`,
    );
  }

  async getMatch(matchId: string, platform: string, fallbackPuuid?: string) {
    if (this.usingMock) {
      return mockMatchById(matchId, fallbackPuuid ?? 'mock-puuid');
    }
    const host = this.regionalHost(platform);
    return this.getJson<Record<string, unknown>>(
      `${host}/lol/match/v5/matches/${matchId}`,
    );
  }

  async getChampionMastery(puuid: string, platform: string) {
    if (this.usingMock) {
      return mockMasteries(puuid);
    }
    const cacheKey = `${normalizePlatform(platform)}:${puuid}:mastery`;
    const cached = this.masteryCache.get(cacheKey);
    if (cached) return cached;

    const host = this.platformHost(platform);
    const data = await this.getJson<MasteryRow[]>(
      `${host}/lol/champion-mastery/v4/champion-masteries/by-puuid/${puuid}`,
    );
    this.masteryCache.set(cacheKey, data);
    return data;
  }

  async getLeagueEntries(puuid: string, platform: string) {
    if (this.usingMock) {
      return mockLeagueEntries();
    }
    const cacheKey = `${normalizePlatform(platform)}:${puuid}:league`;
    const cached = this.leagueCache.get(cacheKey);
    if (cached) return cached;

    const host = this.platformHost(platform);
    const data = await this.getJson<unknown[]>(
      `${host}/lol/league/v4/entries/by-puuid/${puuid}`,
    );
    this.leagueCache.set(cacheKey, data);
    return data;
  }

  async getPlayerChallenges(puuid: string, platform: string) {
    if (this.usingMock) {
      return mockChallenges();
    }
    const cacheKey = `${normalizePlatform(platform)}:${puuid}:challenges`;
    const cached = this.challengesCache.get(cacheKey);
    if (cached) return cached;

    const host = this.platformHost(platform);
    const data = await this.getJson<Record<string, unknown>>(
      `${host}/lol/challenges/v1/player-data/${puuid}`,
    );
    this.challengesCache.set(cacheKey, data);
    return data;
  }
}

class RetrySignal extends Error {
  constructor(readonly retryAfterSeconds: number) {
    super('retry');
  }
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
