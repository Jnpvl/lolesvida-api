import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MatchDto } from '../analysis/match.types';

export type MatchCacheHit = {
  match: MatchDto;
  source: 'postgres';
};

export type MatchCacheMiss = {
  match: null;
  source: 'miss';
};

@Injectable()
export class MatchCacheService {
  constructor(private readonly prisma: PrismaService) {}

  async getByMatchId(matchId: string): Promise<MatchCacheHit | MatchCacheMiss> {
    const cached = await this.prisma.matchCache.findUnique({
      where: { matchId },
    });
    if (!cached) {
      return { match: null, source: 'miss' };
    }
    return {
      match: JSON.parse(cached.payload) as MatchDto,
      source: 'postgres',
    };
  }

  async saveMatch(
    matchId: string,
    platform: string,
    match: MatchDto,
  ): Promise<void> {
    await this.prisma.matchCache.upsert({
      where: { matchId },
      create: {
        matchId,
        region: platform,
        queueId: match.info?.queueId ?? null,
        gameCreation: match.info?.gameCreation
          ? BigInt(match.info.gameCreation)
          : null,
        gameDuration: match.info?.gameDuration ?? null,
        mapId: match.info?.mapId ?? null,
        payload: JSON.stringify(match),
      },
      update: {
        payload: JSON.stringify(match),
        region: platform,
        queueId: match.info?.queueId ?? null,
        gameCreation: match.info?.gameCreation
          ? BigInt(match.info.gameCreation)
          : null,
        gameDuration: match.info?.gameDuration ?? null,
        mapId: match.info?.mapId ?? null,
      },
    });
  }
}
