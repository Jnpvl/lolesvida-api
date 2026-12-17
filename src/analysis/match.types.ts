export type MatchParticipant = {
  puuid: string;
  championId: number;
  championName?: string;
  teamId: number;
  win: boolean;
  kills: number;
  deaths: number;
  assists: number;
  totalMinionsKilled: number;
  neutralMinionsKilled: number;
  visionScore: number;
  wardsPlaced: number;
  damageDealtToTurrets: number;
  totalDamageDealtToChampions: number;
  goldEarned: number;
  timePlayed?: number;
  individualPosition?: string;
};

export type MatchDto = {
  metadata: { matchId: string; participants: string[] };
  info: {
    gameCreation: number;
    gameDuration: number;
    gameEndTimestamp?: number;
    queueId: number;
    mapId: number;
    gameMode: string;
    teams: Array<{
      teamId: number;
      win: boolean;
      objectives?: Record<string, { first?: boolean; kills?: number }>;
    }>;
    participants: MatchParticipant[];
  };
};

export function participantFor(
  match: MatchDto,
  puuid: string,
): MatchParticipant | undefined {
  return match.info.participants.find((p) => p.puuid === puuid);
}
