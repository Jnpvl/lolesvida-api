import { HttpException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { RiotService } from '../riot/riot.service';
import { MatchCacheService } from '../riot/match-cache.service';
import { normalizePlatform } from '../riot/regions';
import { MatchDto } from '../analysis/match.types';
import { PoolService } from '../analysis/pool.service';
import { TiltService } from '../analysis/tilt.service';
import { ChallengesService } from '../analysis/challenges.service';
import { PatchService } from '../analysis/patch.service';
import { DataDragonService } from '../datadragon/datadragon.service';
import {
  DEFAULT_REFRESH_COOLDOWN_SECONDS,
  evaluateRefreshCooldown,
  filterNewMatchIds,
} from './refresh.util';

export type RefreshResult = {
  refreshed: boolean;
  cooldownSeconds: number;
  lastUpdatedAt: string | null;
  nextRefreshAt: string;
  newMatchesAdded: number;
  matchIdsConsidered: number;
  riotId: string;
  region: string;
  message: string;
};

@Injectable()
export class PlayersService {
  private readonly logger = new Logger(PlayersService.name);
  private readonly cooldownSeconds: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly riot: RiotService,
    private readonly matchCache: MatchCacheService,
    private readonly pool: PoolService,
    private readonly tilt: TiltService,
    private readonly challenges: ChallengesService,
    private readonly patch: PatchService,
    private readonly ddragon: DataDragonService,
    private readonly config: ConfigService,
  ) {
    this.cooldownSeconds = Number(
      this.config.get('REFRESH_COOLDOWN_SECONDS') ??
        DEFAULT_REFRESH_COOLDOWN_SECONDS,
    );
  }

  parseRiotId(riotId: string): { gameName: string; tagLine: string } {
    const cleaned = riotId.trim();
    const hash = cleaned.lastIndexOf('#');
    if (hash <= 0 || hash === cleaned.length - 1) {
      throw new Error('Riot ID must look like Name#TAG');
    }
    return {
      gameName: cleaned.slice(0, hash).trim(),
      tagLine: cleaned.slice(hash + 1).trim(),
    };
  }

  async getDashboard(riotId: string, region: string) {
    const platform = normalizePlatform(region);
    const { gameName, tagLine } = this.parseRiotId(riotId);
    const account = await this.riot.resolveAccount(gameName, tagLine, platform);
    const displayRiotId = `${account.gameName}#${account.tagLine}`;

    const player = await this.prisma.player.upsert({
      where: {
        riotId_region: { riotId: displayRiotId, region: platform },
      },
      create: {
        riotId: displayRiotId,
        gameName: account.gameName,
        tagLine: account.tagLine,
        puuid: account.puuid,
        region: platform,
      },
      update: {
        puuid: account.puuid,
        gameName: account.gameName,
        tagLine: account.tagLine,
      },
    });

    const { matches, cacheHits, cacheMisses } = await this.loadMatches(
      account.puuid,
      platform,
    );
    const [masteries, league, officialRaw] = await Promise.all([
      this.riot.getChampionMastery(account.puuid, platform),
      this.riot.getLeagueEntries(account.puuid, platform),
      this.riot.getPlayerChallenges(account.puuid, platform),
    ]);

    const pool = this.pool.analyze(matches, account.puuid, masteries);
    const tilt = this.tilt.analyze(matches, account.puuid);
    const appChallenges = await this.challenges.evaluateAppChallenges(
      player.id,
      matches,
      account.puuid,
    );
    const officialChallenges = this.challenges.formatOfficialChallenges(
      officialRaw as Record<string, unknown>,
    );
    const patchImpact = await this.patch.analyzeImpact(pool);

    await this.prisma.player.update({
      where: { id: player.id },
      data: { lastSync: new Date() },
    });

    const refreshed = await this.prisma.player.findUnique({
      where: { id: player.id },
    });
    const gate = evaluateRefreshCooldown(
      refreshed?.lastRefreshAt ?? null,
      this.cooldownSeconds,
    );

    return {
      meta: {
        riotId: displayRiotId,
        region: platform,
        puuid: account.puuid,
        dataSource: this.riot.dataSource,
        usingMockData: this.riot.usingMock,
        patchVersion: this.ddragon.getPatchVersion(),
        matchCount: matches.length,
        matchCache: { hits: cacheHits, misses: cacheMisses },
        lastSync: new Date().toISOString(),
        lastUpdatedAt: gate.lastUpdatedAt?.toISOString() ?? null,
        nextRefreshAt: gate.nextRefreshAt.toISOString(),
        refreshCooldownSeconds: this.cooldownSeconds,
        refreshAvailable: gate.allowed,
      },
      rank: league,
      pool,
      tilt,
      challenges: {
        official: officialChallenges,
        app: appChallenges,
      },
      patchImpact,
    };
  }

  /**
   * Incremental refresh: only fetch match-v5 for matchIds missing in Postgres.
   * Respects per-Riot-ID cooldown stored via `Player.lastRefreshAt`.
   */
  async refreshSummoner(
    region: string,
    gameName: string,
    tagLine: string,
  ): Promise<RefreshResult> {
    const platform = normalizePlatform(region);
    const account = await this.riot.resolveAccount(
      decodeURIComponent(gameName),
      decodeURIComponent(tagLine),
      platform,
    );
    const displayRiotId = `${account.gameName}#${account.tagLine}`;

    const player = await this.prisma.player.upsert({
      where: {
        riotId_region: { riotId: displayRiotId, region: platform },
      },
      create: {
        riotId: displayRiotId,
        gameName: account.gameName,
        tagLine: account.tagLine,
        puuid: account.puuid,
        region: platform,
      },
      update: {
        puuid: account.puuid,
        gameName: account.gameName,
        tagLine: account.tagLine,
      },
    });

    const gate = evaluateRefreshCooldown(
      player.lastRefreshAt,
      this.cooldownSeconds,
    );

    if (!gate.allowed) {
      return {
        refreshed: false,
        cooldownSeconds: this.cooldownSeconds,
        lastUpdatedAt: gate.lastUpdatedAt?.toISOString() ?? null,
        nextRefreshAt: gate.nextRefreshAt.toISOString(),
        newMatchesAdded: 0,
        matchIdsConsidered: 0,
        riotId: displayRiotId,
        region: platform,
        message: 'Refresh cooldown active; match-v5 was not called.',
      };
    }

    const ids = await this.riot.getMatchIds(account.puuid, platform, 30);
    const existing = await this.prisma.matchCache.findMany({
      where: { matchId: { in: ids } },
      select: { matchId: true },
    });
    const known = new Set(existing.map((row) => row.matchId));
    const missing = filterNewMatchIds(ids, known);

    let newMatchesAdded = 0;
    for (const matchId of missing) {
      try {
        const raw = (await this.riot.getMatch(
          matchId,
          platform,
          account.puuid,
        )) as MatchDto;
        await this.matchCache.saveMatch(matchId, platform, raw);
        newMatchesAdded += 1;
      } catch (err) {
        if (err instanceof HttpException) {
          throw err;
        }
        this.logger.warn(
          `Refresh skipped match ${matchId}: ${String(err)}`,
        );
      }
    }

    const now = new Date();
    await this.prisma.player.update({
      where: { id: player.id },
      data: { lastRefreshAt: now, lastSync: now },
    });

    const nextRefreshAt = new Date(
      now.getTime() + this.cooldownSeconds * 1000,
    );

    return {
      refreshed: true,
      cooldownSeconds: this.cooldownSeconds,
      lastUpdatedAt: now.toISOString(),
      nextRefreshAt: nextRefreshAt.toISOString(),
      newMatchesAdded,
      matchIdsConsidered: ids.length,
      riotId: displayRiotId,
      region: platform,
      message:
        newMatchesAdded === 0
          ? 'Refresh complete; no new matchIds to download.'
          : `Refresh complete; added ${newMatchesAdded} new match(es).`,
    };
  }

  private async loadMatches(
    puuid: string,
    platform: string,
  ): Promise<{
    matches: MatchDto[];
    cacheHits: number;
    cacheMisses: number;
  }> {
    const ids = await this.riot.getMatchIds(puuid, platform, 30);
    const matches: MatchDto[] = [];
    let cacheHits = 0;
    let cacheMisses = 0;

    for (const matchId of ids) {
      const cached = await this.matchCache.getByMatchId(matchId);
      if (cached.source === 'postgres' && cached.match) {
        matches.push(cached.match);
        cacheHits += 1;
        continue;
      }

      cacheMisses += 1;
      try {
        const raw = (await this.riot.getMatch(
          matchId,
          platform,
          puuid,
        )) as MatchDto;
        matches.push(raw);
        await this.matchCache.saveMatch(matchId, platform, raw);
      } catch (err) {
        if (err instanceof HttpException) {
          throw err;
        }
        this.logger.warn(`Failed to load match ${matchId}: ${String(err)}`);
      }
    }

    return { matches, cacheHits, cacheMisses };
  }
}
