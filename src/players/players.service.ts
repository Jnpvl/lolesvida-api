import { HttpException, Injectable, Logger } from '@nestjs/common';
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

@Injectable()
export class PlayersService {
  private readonly logger = new Logger(PlayersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly riot: RiotService,
    private readonly matchCache: MatchCacheService,
    private readonly pool: PoolService,
    private readonly tilt: TiltService,
    private readonly challenges: ChallengesService,
    private readonly patch: PatchService,
    private readonly ddragon: DataDragonService,
  ) {}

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
