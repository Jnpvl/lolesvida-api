import { MatchCacheService } from './match-cache.service';
import { MatchDto } from '../analysis/match.types';

describe('MatchCacheService', () => {
  const match = {
    metadata: { matchId: 'NA1_1', participants: ['p1'] },
    info: {
      queueId: 420,
      gameCreation: 1_700_000_000_000,
      gameDuration: 1800,
      mapId: 11,
      participants: [],
    },
  } as unknown as MatchDto;

  it('returns miss when matchId is absent', async () => {
    const prisma = {
      matchCache: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
    };
    const service = new MatchCacheService(prisma as never);
    await expect(service.getByMatchId('NA1_missing')).resolves.toEqual({
      match: null,
      source: 'miss',
    });
  });

  it('returns postgres hit and parses payload', async () => {
    const prisma = {
      matchCache: {
        findUnique: jest.fn().mockResolvedValue({
          matchId: 'NA1_1',
          payload: JSON.stringify(match),
        }),
      },
    };
    const service = new MatchCacheService(prisma as never);
    const result = await service.getByMatchId('NA1_1');
    expect(result.source).toBe('postgres');
    expect(result.match?.metadata.matchId).toBe('NA1_1');
  });

  it('upserts match payload by matchId', async () => {
    const upsert = jest.fn().mockResolvedValue({});
    const prisma = { matchCache: { upsert } };
    const service = new MatchCacheService(prisma as never);
    await service.saveMatch('NA1_1', 'na1', match);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { matchId: 'NA1_1' },
        create: expect.objectContaining({
          matchId: 'NA1_1',
          region: 'na1',
          payload: JSON.stringify(match),
        }),
      }),
    );
  });
});
