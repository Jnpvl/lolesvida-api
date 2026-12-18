import {
  ChallengesService,
  computeAppChallengeMetrics,
} from './challenges.service';
import { buildMatch, FIXTURE_PUUID } from './match-fixtures';

describe('challenge metrics (win / play-well)', () => {
  it('counts SR zero-death wins, streaks, and ARAM carry wins', () => {
    const matches = [
      buildMatch({
        matchId: 'sr1',
        queueId: 420,
        gameCreation: 1000,
        win: true,
        deaths: 0,
        visionScore: 40,
        gameDuration: 20 * 60,
        firstDragon: true,
        totalMinionsKilled: 160,
        individualPosition: 'MIDDLE',
        kills: 10,
        assists: 8,
        damageDealtToTurrets: 4000,
        wardsPlaced: 16,
      }),
      buildMatch({
        matchId: 'sr2',
        queueId: 420,
        gameCreation: 2000,
        win: true,
        deaths: 0,
      }),
      buildMatch({
        matchId: 'sr3',
        queueId: 420,
        gameCreation: 3000,
        win: false,
      }),
      buildMatch({
        matchId: 'aram1',
        queueId: 450,
        gameCreation: 4000,
        win: true,
        totalDamageDealtToChampions: 30_000,
        allyDamage: 10_000,
      }),
    ];

    const metrics = computeAppChallengeMetrics(matches, FIXTURE_PUUID);
    expect(metrics.wins_zero_deaths).toBe(2);
    expect(metrics.win_streak).toBe(2);
    expect(metrics.fast_wins).toBeGreaterThanOrEqual(1);
    expect(metrics.aram_carry_wins).toBe(1);
    expect(metrics.first_objective_wins).toBe(1);
    expect(metrics.tower_damage_wins).toBe(1);
    expect(metrics.ward_wins).toBe(1);
  });

  it('formats official Riot challenges near next tiers', () => {
    const service = new ChallengesService({} as never);
    const formatted = service.formatOfficialChallenges({
      preferences: { title: 'Test' },
      totalPoints: { level: 'GOLD', current: 10, max: 20 },
      challenges: [
        { challengeId: 1, percentile: 92, level: 'GOLD', value: 3 },
        { challengeId: 2, percentile: 99.5, level: 'CHALLENGER', value: 9 },
        { challengeId: 3, percentile: 55, level: 'SILVER', value: 1 },
      ],
    });
    expect(formatted.title).toBe('Test');
    expect(formatted.closestToNextTier.map((c) => c.challengeId)).toEqual([
      1, 3,
    ]);
  });
});
