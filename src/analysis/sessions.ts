/** Games belong to the same session when the next starts within this gap after the previous ends. */
export const SESSION_GAP_MS = 45 * 60 * 1000;

export type SessionInputGame = {
  matchId: string;
  win: boolean;
  gameCreation: number;
  end: number;
  hour: number;
  kda: number;
};

export type SessionGame = {
  matchId: string;
  win: boolean;
  gameCreation: number;
  hour: number;
  indexInSession: number;
  kda: number;
};

/**
 * Group chronologically ordered games into sessions.
 * A new session starts when `gameCreation - previousEnd > SESSION_GAP_MS` (45 minutes).
 */
export function groupIntoSessions(
  games: SessionInputGame[],
  gapMs: number = SESSION_GAP_MS,
): SessionGame[][] {
  const ordered = [...games].sort((a, b) => a.gameCreation - b.gameCreation);
  const sessions: SessionGame[][] = [];
  let current: SessionGame[] = [];
  let lastEnd = 0;

  for (const g of ordered) {
    if (current.length && g.gameCreation - lastEnd > gapMs) {
      sessions.push(current);
      current = [];
    }
    current.push({
      matchId: g.matchId,
      win: g.win,
      gameCreation: g.gameCreation,
      hour: g.hour,
      indexInSession: current.length + 1,
      kda: g.kda,
    });
    lastEnd = g.end;
  }
  if (current.length) sessions.push(current);
  return sessions;
}

export function winrateBySessionSlot(sessions: SessionGame[][]) {
  const bySlot: Record<string, { games: number; wins: number }> = {
    '1': { games: 0, wins: 0 },
    '2': { games: 0, wins: 0 },
    '3': { games: 0, wins: 0 },
    '4+': { games: 0, wins: 0 },
  };

  for (const session of sessions) {
    session.forEach((g, i) => {
      const key = i === 0 ? '1' : i === 1 ? '2' : i === 2 ? '3' : '4+';
      bySlot[key].games += 1;
      if (g.win) bySlot[key].wins += 1;
    });
  }

  return Object.entries(bySlot).map(([slot, v]) => ({
    gameInSession: slot,
    games: v.games,
    wins: v.wins,
    winrate: v.games ? Math.round((v.wins / v.games) * 1000) / 10 : 0,
  }));
}
