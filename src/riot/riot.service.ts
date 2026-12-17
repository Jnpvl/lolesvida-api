import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';
import { RiotRateLimiter } from './rate-limiter';
import { normalizePlatform, regionalRouting } from './regions';
import {
  mockAccount,
  mockChallenges,
  mockLeagueEntries,
  mockMasteries,
  mockMatchById,
  mockMatchIds,
} from './mock-data';

@Injectable()
export class RiotService {
  private readonly logger = new Logger(RiotService.name);
  private readonly limiter = new RiotRateLimiter();
  private readonly http: AxiosInstance;
  private readonly apiKey: string | undefined;
  readonly usingMock: boolean;

  constructor(private readonly config: ConfigService) {
    this.apiKey = this.config.get<string>('RIOT_API_KEY')?.trim() || undefined;
    this.usingMock = !this.apiKey;
    this.http = axios.create({
      timeout: 15_000,
      headers: this.apiKey ? { 'X-Riot-Token': this.apiKey } : {},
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

  private async get<T>(url: string): Promise<T> {
    return this.limiter.schedule(async () => {
      const res = await this.http.get<T>(url);
      return res.data;
    });
  }

  async resolveAccount(gameName: string, tagLine: string, platform: string) {
    if (this.usingMock) {
      return mockAccount(gameName, tagLine);
    }
    const host = this.regionalHost(platform);
    return this.get<{ puuid: string; gameName: string; tagLine: string }>(
      `${host}/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`,
    );
  }

  async getMatchIds(puuid: string, platform: string, count = 30) {
    if (this.usingMock) {
      return mockMatchIds(puuid, count);
    }
    const host = this.regionalHost(platform);
    return this.get<string[]>(
      `${host}/lol/match/v5/matches/by-puuid/${puuid}/ids?start=0&count=${count}`,
    );
  }

  async getMatch(matchId: string, platform: string, fallbackPuuid?: string) {
    if (this.usingMock) {
      return mockMatchById(matchId, fallbackPuuid ?? 'mock-puuid');
    }
    const host = this.regionalHost(platform);
    return this.get<Record<string, unknown>>(
      `${host}/lol/match/v5/matches/${matchId}`,
    );
  }

  async getChampionMastery(puuid: string, platform: string) {
    if (this.usingMock) {
      return mockMasteries(puuid);
    }
    const host = this.platformHost(platform);
    return this.get<
      Array<{
        championId: number;
        championLevel: number;
        championPoints: number;
        lastPlayTime: number;
      }>
    >(`${host}/lol/champion-mastery/v4/champion-masteries/by-puuid/${puuid}`);
  }

  async getLeagueEntries(puuid: string, platform: string) {
    if (this.usingMock) {
      return mockLeagueEntries();
    }
    const host = this.platformHost(platform);
    return this.get<unknown[]>(
      `${host}/lol/league/v4/entries/by-puuid/${puuid}`,
    );
  }

  async getPlayerChallenges(puuid: string, platform: string) {
    if (this.usingMock) {
      return mockChallenges();
    }
    const host = this.platformHost(platform);
    return this.get<Record<string, unknown>>(
      `${host}/lol/challenges/v1/player-data/${puuid}`,
    );
  }
}
