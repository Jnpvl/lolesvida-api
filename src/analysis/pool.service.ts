import { Injectable } from '@nestjs/common';
import { DataDragonService } from '../datadragon/datadragon.service';
import {
  ANALYZED_QUEUES,
  ARAM_QUEUES,
  queueLabel,
  SR_QUEUES,
} from '../riot/regions';
import { MatchDto, participantFor } from './match.types';

type ChampAgg = {
  championId: number;
  games: number;
  wins: number;
  kills: number;
  deaths: number;
  assists: number;
  queues: Record<string, number>;
  masteryPoints?: number;
  masteryLevel?: number;
};

@Injectable()
export class PoolService {
  constructor(private readonly ddragon: DataDragonService) {}

  analyze(
    matches: MatchDto[],
    puuid: string,
    masteries: Array<{
      championId: number;
      championPoints: number;
      championLevel: number;
    }>,
  ) {
    const byChamp = new Map<number, ChampAgg>();
    const masteryMap = new Map(
      masteries.map((m) => [
        m.championId,
        { points: m.championPoints, level: m.championLevel },
      ]),
    );

    for (const match of matches) {
      if (!ANALYZED_QUEUES.has(match.info.queueId)) continue;
      const me = participantFor(match, puuid);
      if (!me) continue;
      const agg = byChamp.get(me.championId) ?? {
        championId: me.championId,
        games: 0,
        wins: 0,
        kills: 0,
        deaths: 0,
        assists: 0,
        queues: {},
      };
      agg.games += 1;
      if (me.win) agg.wins += 1;
      agg.kills += me.kills;
      agg.deaths += me.deaths;
      agg.assists += me.assists;
      const q = queueLabel(match.info.queueId);
      agg.queues[q] = (agg.queues[q] ?? 0) + 1;
      byChamp.set(me.championId, agg);
    }

    const rows = [...byChamp.values()].map((agg) => {
      const wr = agg.games ? agg.wins / agg.games : 0;
      const mastery = masteryMap.get(agg.championId);
      const kda =
        (agg.kills + agg.assists) / Math.max(1, agg.deaths);
      const mode = Object.entries(agg.queues).sort((a, b) => b[1] - a[1])[0]?.[0];
      const isAramHeavy = (agg.queues['ARAM'] ?? 0) >= agg.games / 2;
      return {
        championId: agg.championId,
        championName: this.ddragon.championName(agg.championId),
        championKey: this.ddragon.championKey(agg.championId),
        iconUrl: this.ddragon.championIconUrl(agg.championId),
        games: agg.games,
        wins: agg.wins,
        winrate: Math.round(wr * 1000) / 10,
        kda: Math.round(kda * 100) / 100,
        queues: agg.queues,
        primaryQueue: mode ?? 'Unknown',
        mapFocus: isAramHeavy ? 'ARAM' : "Summoner's Rift",
        masteryPoints: mastery?.points ?? 0,
        masteryLevel: mastery?.level ?? 0,
        classification: this.classify(agg.games, wr, mastery?.points ?? 0),
      };
    });

    rows.sort((a, b) => b.games - a.games || b.winrate - a.winrate);

    const mains = rows.filter((r) => r.classification === 'main');
    const traps = rows.filter((r) => r.classification === 'trap');
    const situational = rows.filter((r) => r.classification === 'situational');

    return {
      summary: {
        analyzedGames: matches.filter((m) =>
          ANALYZED_QUEUES.has(m.info.queueId),
        ).length,
        uniqueChampions: rows.length,
        srGames: matches.filter((m) => SR_QUEUES.has(m.info.queueId)).length,
        aramGames: matches.filter((m) => ARAM_QUEUES.has(m.info.queueId))
          .length,
      },
      mains,
      traps,
      situational,
      all: rows,
    };
  }

  /**
   * Real mains: enough volume + strong winrate (boosted by mastery).
   * Trap picks: several games but poor winrate.
   */
  private classify(
    games: number,
    winrate: number,
    masteryPoints: number,
  ): 'main' | 'trap' | 'situational' {
    const masteryBoost = masteryPoints > 80_000 ? 0.03 : 0;
    if (games >= 5 && winrate + masteryBoost >= 0.52) return 'main';
    if (games >= 4 && winrate <= 0.4) return 'trap';
    return 'situational';
  }
}
