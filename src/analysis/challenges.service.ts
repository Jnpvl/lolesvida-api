import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ARAM_QUEUES, SR_QUEUES } from '../riot/regions';
import { MatchDto, participantFor } from './match.types';

/** Win-and-play-well metrics only — never rewards trolling or avoiding fights. */
export function computeAppChallengeMetrics(
  matches: MatchDto[],
  puuid: string,
): Record<string, number> {
  const metrics: Record<string, number> = {
    wins_zero_deaths: 0,
    win_streak: 0,
    vision_per_min_wins: 0,
    fast_wins: 0,
    aram_carry_wins: 0,
    farm_wins: 0,
    first_objective_wins: 0,
    high_kda_wins: 0,
    assist_wins: 0,
    tower_damage_wins: 0,
    ward_wins: 0,
    comeback_wins: 0,
  };

  let streak = 0;
  let bestStreak = 0;
  const ordered = [...matches].sort(
    (a, b) => a.info.gameCreation - b.info.gameCreation,
  );

  for (const match of ordered) {
    const me = participantFor(match, puuid);
    if (!me) continue;
    const minutes = Math.max(1, match.info.gameDuration / 60);
    const cs = me.totalMinionsKilled + (me.neutralMinionsKilled ?? 0);
    const csPerMin = cs / minutes;
    const visionPerMin = me.visionScore / minutes;
    const kda = (me.kills + me.assists) / Math.max(1, me.deaths);
    const isSr = SR_QUEUES.has(match.info.queueId);
    const isAram = ARAM_QUEUES.has(match.info.queueId);
    const lane = (me.individualPosition ?? '').toUpperCase();

    if (me.win) {
      streak += 1;
      bestStreak = Math.max(bestStreak, streak);
      if (isSr && me.deaths === 0) metrics.wins_zero_deaths += 1;
      if (isSr && visionPerMin >= 1.5) metrics.vision_per_min_wins += 1;
      if (isSr && match.info.gameDuration < 28 * 60) metrics.fast_wins += 1;
      if (
        isSr &&
        csPerMin >= 7 &&
        ['TOP', 'MIDDLE', 'BOTTOM', 'ADC'].includes(lane)
      ) {
        metrics.farm_wins += 1;
      }
      if (isSr && kda >= 3) metrics.high_kda_wins += 1;
      if (me.assists >= 10) metrics.assist_wins += 1;
      if (me.damageDealtToTurrets >= 3000) metrics.tower_damage_wins += 1;
      if (me.wardsPlaced >= 15) metrics.ward_wins += 1;

      const myTeam = match.info.teams.find((t) => t.teamId === me.teamId);
      const firstObj =
        myTeam?.objectives?.dragon?.first ||
        myTeam?.objectives?.riftHerald?.first;
      if (isSr && firstObj) metrics.first_objective_wins += 1;

      if (isAram) {
        const teammates = match.info.participants.filter(
          (p) => p.teamId === me.teamId,
        );
        const teamDmg = teammates.reduce(
          (s, p) => s + p.totalDamageDealtToChampions,
          0,
        );
        const avg = teamDmg / Math.max(1, teammates.length);
        if (me.totalDamageDealtToChampions >= avg) {
          metrics.aram_carry_wins += 1;
        }
      }

      // Heuristic comeback without timeline: won while absorbing early deaths but finishing with solid KDA.
      if (isSr && me.deaths >= 5 && kda >= 2.5) {
        metrics.comeback_wins += 1;
      }
    } else {
      streak = 0;
    }
  }

  metrics.win_streak = bestStreak;
  return metrics;
}

@Injectable()
export class ChallengesService {
  constructor(private readonly prisma: PrismaService) {}

  async evaluateAppChallenges(
    playerId: string,
    matches: MatchDto[],
    puuid: string,
  ) {
    const defs = await this.prisma.challengeDefinition.findMany({
      where: { active: true, category: 'app' },
    });

    const metrics = computeAppChallengeMetrics(matches, puuid);
    const results = [];

    for (const def of defs) {
      const progress = metrics[def.metricKey] ?? 0;
      const completed = progress >= def.targetValue;
      await this.prisma.playerChallenge.upsert({
        where: {
          playerId_challengeId: { playerId, challengeId: def.id },
        },
        create: {
          playerId,
          challengeId: def.id,
          progress,
          completed,
          lastEvalAt: new Date(),
          metaJson: JSON.stringify({ metricKey: def.metricKey }),
        },
        update: {
          progress,
          completed,
          lastEvalAt: new Date(),
        },
      });
      results.push({
        slug: def.slug,
        name: def.name,
        description: def.description,
        progress,
        target: def.targetValue,
        unit: def.unit,
        completed,
        percent: Math.min(
          100,
          Math.round((progress / def.targetValue) * 1000) / 10,
        ),
      });
    }

    return results.sort(
      (a, b) => Number(b.completed) - Number(a.completed) || b.percent - a.percent,
    );
  }

  formatOfficialChallenges(raw: Record<string, unknown> | null) {
    if (!raw) {
      return {
        title: null,
        totalLevel: null,
        closestToNextTier: [],
      };
    }
    const prefs = (raw.preferences ?? {}) as { title?: string };
    const total = (raw.totalPoints ?? {}) as {
      level?: string;
      current?: number;
      max?: number;
      percentile?: number;
    };
    const list = (raw.challenges ?? []) as Array<{
      challengeId: number;
      level?: string;
      value?: number;
      percentile?: number;
    }>;

    // Prefer high but not-max percentiles as a proxy for "close to next tier".
    const closestToNextTier = [...list]
      .filter(
        (c) =>
          typeof c.percentile === 'number' &&
          c.percentile >= 40 &&
          c.percentile < 99,
      )
      .sort((a, b) => (b.percentile ?? 0) - (a.percentile ?? 0))
      .slice(0, 5)
      .map((c) => ({
        challengeId: c.challengeId,
        level: c.level ?? 'UNKNOWN',
        value: c.value ?? 0,
        percentile: c.percentile ?? 0,
        note: 'Official Riot challenge near a higher percentile band (win/play-well progress).',
      }));

    return {
      title: prefs.title ?? null,
      totalLevel: total.level ?? null,
      totalPoints: total.current ?? null,
      totalMax: total.max ?? null,
      closestToNextTier,
    };
  }
}
