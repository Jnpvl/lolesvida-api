import { TiltService } from './tilt.service';
import { buildMatch, FIXTURE_PUUID } from './match-fixtures';
import { SESSION_GAP_MS } from './sessions';

describe('TiltService', () => {
  const service = new TiltService();
  const base = Date.UTC(2026, 0, 1, 18, 0, 0);

  it('groups sessions with <45min gap and reports slot winrates + stop rule', () => {
    const matches = [0, 1, 2, 3].map((i) =>
      buildMatch({
        matchId: `g-${i}`,
        queueId: 420,
        gameCreation: base + i * 35 * 60_000,
        gameDuration: 25 * 60,
        win: i === 0,
        kills: i === 0 ? 8 : 1,
        deaths: i === 0 ? 1 : 6,
        assists: 2,
      }),
    );

    // Far later game → new session
    matches.push(
      buildMatch({
        matchId: 'later',
        queueId: 450,
        gameCreation: base + 5 * SESSION_GAP_MS,
        win: true,
      }),
    );

    const result = service.analyze(matches, FIXTURE_PUUID);
    expect(result.sessionGapMinutes).toBe(45);
    expect(result.sessionCount).toBe(2);
    expect(result.winrateByGameInSession.find((s) => s.gameInSession === '1')?.games).toBe(
      2,
    );
    expect(result.performanceByHour.length).toBeGreaterThan(0);
    expect(result.stopRule.length).toBeGreaterThan(10);
    expect(['calm', 'warming', 'tilted']).toContain(result.tilt.indicator);
  });
});
