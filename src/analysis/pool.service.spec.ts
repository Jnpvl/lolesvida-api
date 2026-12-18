import { PoolService } from './pool.service';
import { buildMatch, FIXTURE_PUUID } from './match-fixtures';

describe('PoolService', () => {
  const ddragon = {
    championName: (id: number) => `Champ${id}`,
    championKey: (id: number) => `Champ${id}`,
    championIconUrl: (id: number) => `https://cdn/${id}.png`,
  };

  it('classifies SR + ARAM pool and counts maps separately', () => {
    const service = new PoolService(ddragon as never);
    const matches = [
      // Champ 103: 5 SR wins → main
      ...[0, 1, 2, 3, 4].map((i) =>
        buildMatch({
          matchId: `sr-${i}`,
          queueId: 420,
          gameCreation: 1_000_000 + i * 1000,
          win: true,
          championId: 103,
        }),
      ),
      // Champ 222: 4 losses → trap
      ...[0, 1, 2, 3].map((i) =>
        buildMatch({
          matchId: `trap-${i}`,
          queueId: 440,
          gameCreation: 2_000_000 + i * 1000,
          win: false,
          championId: 222,
        }),
      ),
      // Champ 99: 3 ARAM wins → opportunity
      ...[0, 1, 2].map((i) =>
        buildMatch({
          matchId: `aram-${i}`,
          queueId: 450,
          gameCreation: 3_000_000 + i * 1000,
          win: true,
          championId: 99,
        }),
      ),
      // ignored Arena-like queue
      buildMatch({
        matchId: 'arena',
        queueId: 1700,
        gameCreation: 4_000_000,
        win: true,
        championId: 1,
      }),
    ];

    const result = service.analyze(matches, FIXTURE_PUUID, [
      { championId: 103, championPoints: 90_000, championLevel: 7 },
    ]);

    expect(result.summary.srGames).toBe(9);
    expect(result.summary.aramGames).toBe(3);
    expect(result.summary.analyzedGames).toBe(12);
    expect(result.mains.map((c) => c.championId)).toContain(103);
    expect(result.traps.map((c) => c.championId)).toContain(222);
    expect(result.opportunities.map((c) => c.championId)).toContain(99);
    expect(result.situational.map((c) => c.championId)).toContain(99);
    expect(result.all.find((c) => c.championId === 99)?.mapFocus).toBe('ARAM');
  });
});
