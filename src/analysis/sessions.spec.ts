import {
  groupIntoSessions,
  SESSION_GAP_MS,
  winrateBySessionSlot,
} from './sessions';

describe('session grouping (< 45 min)', () => {
  const base = 1_700_000_000_000;

  it('keeps games in one session when gap is under 45 minutes', () => {
    const sessions = groupIntoSessions([
      {
        matchId: 'a',
        win: true,
        gameCreation: base,
        end: base + 20 * 60_000,
        hour: 12,
        kda: 3,
      },
      {
        matchId: 'b',
        win: false,
        gameCreation: base + 40 * 60_000, // 20 min after previous end
        end: base + 60 * 60_000,
        hour: 12,
        kda: 1,
      },
    ]);
    expect(sessions).toHaveLength(1);
    expect(sessions[0].map((g) => g.matchId)).toEqual(['a', 'b']);
    expect(sessions[0][1].indexInSession).toBe(2);
  });

  it('starts a new session when gap exceeds 45 minutes', () => {
    const sessions = groupIntoSessions([
      {
        matchId: 'a',
        win: true,
        gameCreation: base,
        end: base + 30 * 60_000,
        hour: 10,
        kda: 2,
      },
      {
        matchId: 'b',
        win: true,
        gameCreation: base + 30 * 60_000 + SESSION_GAP_MS + 1,
        end: base + 90 * 60_000,
        hour: 11,
        kda: 2,
      },
    ]);
    expect(sessions).toHaveLength(2);
    expect(SESSION_GAP_MS).toBe(45 * 60_000);
  });

  it('computes winrate by game-in-session slot including 4+', () => {
    const sessions = groupIntoSessions([
      ...[0, 1, 2, 3, 4].map((i) => ({
        matchId: `s1-${i}`,
        win: i < 2,
        gameCreation: base + i * 35 * 60_000,
        end: base + i * 35 * 60_000 + 25 * 60_000,
        hour: 14,
        kda: 2,
      })),
    ]);
    const slots = winrateBySessionSlot(sessions);
    const byKey = Object.fromEntries(slots.map((s) => [s.gameInSession, s]));
    expect(byKey['1'].games).toBe(1);
    expect(byKey['4+'].games).toBe(2);
    expect(byKey['1'].winrate).toBe(100);
    expect(byKey['4+'].winrate).toBe(0);
  });
});
