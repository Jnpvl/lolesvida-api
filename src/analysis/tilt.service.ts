import { Injectable } from '@nestjs/common';
import { ANALYZED_QUEUES } from '../riot/regions';
import { MatchDto, participantFor } from './match.types';

const SESSION_GAP_MS = 45 * 60 * 1000;

type SessionGame = {
  matchId: string;
  win: boolean;
  gameCreation: number;
  hour: number;
  indexInSession: number;
  kda: number;
};

@Injectable()
export class TiltService {
  analyze(matches: MatchDto[], puuid: string) {
    const games = matches
      .filter((m) => ANALYZED_QUEUES.has(m.info.queueId))
      .map((m) => {
        const me = participantFor(m, puuid);
        if (!me) return null;
        const end =
          m.info.gameEndTimestamp ??
          m.info.gameCreation + m.info.gameDuration * 1000;
        return {
          matchId: m.metadata.matchId,
          win: me.win,
          gameCreation: m.info.gameCreation,
          end,
          hour: new Date(m.info.gameCreation).getHours(),
          kda: (me.kills + me.assists) / Math.max(1, me.deaths),
        };
      })
      .filter(Boolean)
      .sort((a, b) => a!.gameCreation - b!.gameCreation) as Array<{
      matchId: string;
      win: boolean;
      gameCreation: number;
      end: number;
      hour: number;
      kda: number;
    }>;

    const sessions: SessionGame[][] = [];
    let current: SessionGame[] = [];
    let lastEnd = 0;

    for (const g of games) {
      if (current.length && g.gameCreation - lastEnd > SESSION_GAP_MS) {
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

    const winrateByGameInSession = Object.entries(bySlot).map(
      ([slot, v]) => ({
        gameInSession: slot,
        games: v.games,
        wins: v.wins,
        winrate: v.games ? Math.round((v.wins / v.games) * 1000) / 10 : 0,
      }),
    );

    const hourBuckets = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      games: 0,
      wins: 0,
    }));
    for (const g of games) {
      hourBuckets[g.hour].games += 1;
      if (g.win) hourBuckets[g.hour].wins += 1;
    }
    const performanceByHour = hourBuckets
      .filter((h) => h.games > 0)
      .map((h) => ({
        hour: h.hour,
        label: `${String(h.hour).padStart(2, '0')}:00`,
        games: h.games,
        winrate: Math.round((h.wins / h.games) * 1000) / 10,
      }));

    const lastSession = sessions[sessions.length - 1] ?? [];
    const recent = games.slice(-5);
    const recentWr =
      recent.length === 0
        ? 0.5
        : recent.filter((g) => g.win).length / recent.length;
    const recentKda =
      recent.length === 0
        ? 2
        : recent.reduce((s, g) => s + g.kda, 0) / recent.length;
    const lateSessionPenalty =
      lastSession.length >= 4
        ? 0.15
        : lastSession.length >= 3
          ? 0.08
          : 0;

    let tiltScore = (1 - recentWr) * 0.6 + (recentKda < 2 ? 0.25 : 0) + lateSessionPenalty;
    tiltScore = Math.min(1, Math.max(0, tiltScore));

    let indicator: 'calm' | 'warming' | 'tilted' = 'calm';
    if (tiltScore >= 0.55) indicator = 'tilted';
    else if (tiltScore >= 0.35) indicator = 'warming';

    const slot4 = bySlot['4+'];
    const slot1 = bySlot['1'];
    const lateDrop =
      slot4.games >= 3 &&
      slot1.games >= 3 &&
      slot4.wins / slot4.games + 0.08 < slot1.wins / slot1.games;

    const stopRule = lateDrop
      ? 'Stop after 3 games in a session — your winrate drops sharply from game 4 onward.'
      : indicator === 'tilted'
        ? 'Take a break now: recent form and session length suggest tilt. Come back later.'
        : indicator === 'warming'
          ? 'Cap this session at 2 more games, then stop if you lose one.'
          : 'You are in a stable window. Suggested stop: after any 2-loss streak or at 4 games.';

    return {
      sessionCount: sessions.length,
      currentSessionLength: lastSession.length,
      winrateByGameInSession,
      performanceByHour,
      tilt: {
        score: Math.round(tiltScore * 100),
        indicator,
        recentWinrate: Math.round(recentWr * 1000) / 10,
        recentKda: Math.round(recentKda * 100) / 100,
      },
      stopRule,
    };
  }
}
