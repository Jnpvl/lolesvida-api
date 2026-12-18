import { MatchDto } from './match.types';

const PUUID = 'test-puuid';

type BuildOpts = {
  matchId: string;
  queueId: number;
  gameCreation: number;
  gameDuration?: number;
  win: boolean;
  championId?: number;
  kills?: number;
  deaths?: number;
  assists?: number;
  visionScore?: number;
  wardsPlaced?: number;
  totalMinionsKilled?: number;
  neutralMinionsKilled?: number;
  damageDealtToTurrets?: number;
  totalDamageDealtToChampions?: number;
  individualPosition?: string;
  firstDragon?: boolean;
  allyDamage?: number;
};

export function buildMatch(opts: BuildOpts): MatchDto {
  const duration = opts.gameDuration ?? 1800;
  const me = {
    puuid: PUUID,
    championId: opts.championId ?? 103,
    teamId: 100,
    win: opts.win,
    kills: opts.kills ?? 5,
    deaths: opts.deaths ?? 2,
    assists: opts.assists ?? 7,
    totalMinionsKilled: opts.totalMinionsKilled ?? 180,
    neutralMinionsKilled: opts.neutralMinionsKilled ?? 20,
    visionScore: opts.visionScore ?? 30,
    wardsPlaced: opts.wardsPlaced ?? 8,
    damageDealtToTurrets: opts.damageDealtToTurrets ?? 1500,
    totalDamageDealtToChampions: opts.totalDamageDealtToChampions ?? 20_000,
    goldEarned: 12_000,
    individualPosition: opts.individualPosition ?? 'MIDDLE',
  };

  const ally = {
    puuid: 'ally',
    championId: 1,
    teamId: 100,
    win: opts.win,
    kills: 3,
    deaths: 4,
    assists: 5,
    totalMinionsKilled: 100,
    neutralMinionsKilled: 0,
    visionScore: 10,
    wardsPlaced: 3,
    damageDealtToTurrets: 500,
    totalDamageDealtToChampions: opts.allyDamage ?? 15_000,
    goldEarned: 10_000,
    individualPosition: 'TOP',
  };

  return {
    metadata: { matchId: opts.matchId, participants: [PUUID, 'ally'] },
    info: {
      gameCreation: opts.gameCreation,
      gameDuration: duration,
      gameEndTimestamp: opts.gameCreation + duration * 1000,
      queueId: opts.queueId,
      mapId: opts.queueId === 450 ? 12 : 11,
      gameMode: opts.queueId === 450 ? 'ARAM' : 'CLASSIC',
      teams: [
        {
          teamId: 100,
          win: opts.win,
          objectives: {
            dragon: { first: opts.firstDragon ?? false, kills: 1 },
            riftHerald: { first: false, kills: 0 },
          },
        },
        { teamId: 200, win: !opts.win, objectives: {} },
      ],
      participants: [me, ally],
    },
  };
}

export const FIXTURE_PUUID = PUUID;
