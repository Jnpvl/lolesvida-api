import { Injectable } from '@nestjs/common';
import { DataDragonService } from '../datadragon/datadragon.service';
import {
  ANALYZED_QUEUES,
  ARAM_QUEUES,
  queueLabel,
  SR_QUEUES,
} from '../riot/regions';
import { MatchDto, participantFor } from './match.types';
import {
  classifyPoolChampion,
  PoolClassification,
} from './pool-classify';

type ChampAgg = {
  championId: number;
  games: number;
  wins: number;
  kills: number;
  deaths: number;
  assists: number;
  srGames: number;
  aramGames: number;
  queues: Record<string, number>;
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

    let analyzedGames = 0;
    let srGames = 0;
    let aramGames = 0;

    for (const match of matches) {
      if (!ANALYZED_QUEUES.has(match.info.queueId)) continue;
      const me = participantFor(match, puuid);
      if (!me) continue;

      analyzedGames += 1;
      const isSr = SR_QUEUES.has(match.info.queueId);
      const isAram = ARAM_QUEUES.has(match.info.queueId);
      if (isSr) srGames += 1;
      if (isAram) aramGames += 1;

      const agg = byChamp.get(me.championId) ?? {
        championId: me.championId,
        games: 0,
        wins: 0,
        kills: 0,
        deaths: 0,
        assists: 0,
        srGames: 0,
        aramGames: 0,
        queues: {},
      };
      agg.games += 1;
      if (me.win) agg.wins += 1;
      agg.kills += me.kills;
      agg.deaths += me.deaths;
      agg.assists += me.assists;
      if (isSr) agg.srGames += 1;
      if (isAram) agg.aramGames += 1;
      const q = queueLabel(match.info.queueId);
      agg.queues[q] = (agg.queues[q] ?? 0) + 1;
      byChamp.set(me.championId, agg);
    }

    const rows = [...byChamp.values()].map((agg) => {
      const wr = agg.games ? agg.wins / agg.games : 0;
      const mastery = masteryMap.get(agg.championId);
      const kda = (agg.kills + agg.assists) / Math.max(1, agg.deaths);
      const mode = Object.entries(agg.queues).sort((a, b) => b[1] - a[1])[0]?.[0];
      const classification = classifyPoolChampion(
        agg.games,
        wr,
        mastery?.points ?? 0,
      );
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
        mapFocus: agg.aramGames >= agg.srGames ? 'ARAM' : "Summoner's Rift",
        srGames: agg.srGames,
        aramGames: agg.aramGames,
        masteryPoints: mastery?.points ?? 0,
        masteryLevel: mastery?.level ?? 0,
        classification: this.toApiClassification(classification),
      };
    });

    rows.sort((a, b) => b.games - a.games || b.winrate - a.winrate);

    const mains = rows.filter((r) => r.classification === 'main');
    const traps = rows.filter((r) => r.classification === 'trap');
    const opportunities = rows.filter((r) => r.classification === 'opportunity');
    // Frontend still reads `situational` — populated with opportunity picks.
    const situational = opportunities;

    return {
      summary: {
        analyzedGames,
        uniqueChampions: rows.length,
        srGames,
        aramGames,
      },
      mains,
      traps,
      opportunities,
      situational,
      all: rows,
    };
  }

  private toApiClassification(
    c: PoolClassification,
  ): 'main' | 'trap' | 'opportunity' | 'situational' {
    if (c === 'other') return 'situational';
    return c;
  }
}
