/** Deterministic mock payloads so the UI works without RIOT_API_KEY. */

const CHAMPS = [
  { id: 103, name: 'Ahri' },
  { id: 222, name: 'Jinx' },
  { id: 99, name: 'Lux' },
  { id: 157, name: 'Yasuo' },
  { id: 64, name: 'LeeSin' },
  { id: 412, name: 'Thresh' },
  { id: 145, name: 'KaiSa' },
  { id: 61, name: 'Orianna' },
  { id: 21, name: 'MissFortune' },
  { id: 875, name: 'Sett' },
];

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function mulberry32(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function mockAccount(gameName: string, tagLine: string) {
  const seed = hash(`${gameName}#${tagLine}`);
  return {
    puuid: `mock-puuid-${seed.toString(16)}`,
    gameName,
    tagLine,
  };
}

export function mockMasteries(puuid: string) {
  const rng = mulberry32(hash(puuid));
  return CHAMPS.map((c, i) => ({
    championId: c.id,
    championLevel: 5 + Math.floor(rng() * 3),
    championPoints: Math.floor(50_000 + rng() * 200_000) - i * 8000,
    lastPlayTime: Date.now() - i * 86_400_000,
    championPointsSinceLastLevel: 0,
    championPointsUntilNextLevel: 0,
    chestGranted: rng() > 0.5,
    tokensEarned: 0,
    summonerId: 'mock',
  })).sort((a, b) => b.championPoints - a.championPoints);
}

export function mockLeagueEntries() {
  return [
    {
      queueType: 'RANKED_SOLO_5x5',
      tier: 'GOLD',
      rank: 'II',
      leaguePoints: 67,
      wins: 42,
      losses: 38,
      hotStreak: false,
      veteran: false,
      freshBlood: false,
      inactive: false,
    },
  ];
}

export function mockChallenges() {
  return {
    totalPoints: { level: 'GOLD', current: 1250, max: 2000, percentile: 62.5 },
    categoryPoints: {},
    challenges: [
      {
        challengeId: 101,
        percentile: 78,
        level: 'SILVER',
        value: 120,
        achievedTime: Date.now() - 7 * 86400000,
      },
      {
        challengeId: 202,
        percentile: 91,
        level: 'GOLD',
        value: 45,
        achievedTime: Date.now() - 14 * 86400000,
      },
      {
        challengeId: 303,
        percentile: 55,
        level: 'BRONZE',
        value: 8,
        achievedTime: Date.now() - 3 * 86400000,
      },
    ],
    preferences: { bannerAccent: '', title: 'The Unstoppable' },
  };
}

type MockMatchOpts = {
  puuid: string;
  index: number;
  now: number;
  rng: () => number;
};

export function buildMockMatch({ puuid, index, now, rng }: MockMatchOpts) {
  const champ = CHAMPS[index % CHAMPS.length];
  const queuePool = [420, 420, 420, 440, 400, 450, 450];
  const queueId = queuePool[index % queuePool.length];
  const win = rng() > (index % 5 === 3 ? 0.65 : 0.42);
  const deaths = Math.floor(rng() * (win ? 4 : 8));
  const kills = Math.floor(rng() * 12) + (win ? 3 : 1);
  const assists = Math.floor(rng() * 14) + 2;
  const duration = 22 * 60 + Math.floor(rng() * 18 * 60);
  // Cluster into sessions: every ~4 games jump ~3h
  const sessionGap = index % 4 === 0 ? 3 * 3600_000 : 20 * 60_000;
  const gameCreation = now - index * sessionGap - Math.floor(rng() * 5 * 60_000);
  const cs = Math.floor(duration / 60 * (5.5 + rng() * 3));
  const vision = Math.floor(duration / 60 * (0.8 + rng() * 1.2));
  const teamId = 100;
  const matchId = `MOCK_${queueId}_${index}_${hash(puuid).toString(16)}`;

  const participants = Array.from({ length: 10 }, (_, i) => {
    const isMe = i === 0;
    const c = isMe ? champ : CHAMPS[(index + i) % CHAMPS.length];
    return {
      puuid: isMe ? puuid : `enemy-${i}`,
      summonerName: isMe ? 'You' : `Player${i}`,
      championId: c.id,
      championName: c.name,
      teamId: i < 5 ? 100 : 200,
      win: i < 5 ? win : !win,
      kills: isMe ? kills : Math.floor(rng() * 10),
      deaths: isMe ? deaths : Math.floor(rng() * 8),
      assists: isMe ? assists : Math.floor(rng() * 12),
      totalMinionsKilled: isMe ? cs : Math.floor(rng() * 200),
      neutralMinionsKilled: isMe ? Math.floor(cs * 0.15) : Math.floor(rng() * 40),
      visionScore: isMe ? vision : Math.floor(rng() * 40),
      wardsPlaced: isMe ? Math.floor(vision * 0.7) : Math.floor(rng() * 15),
      damageDealtToTurrets: isMe
        ? Math.floor(1500 + rng() * 4000)
        : Math.floor(rng() * 3000),
      totalDamageDealtToChampions: isMe
        ? Math.floor(12_000 + rng() * 25_000)
        : Math.floor(8000 + rng() * 20_000),
      goldEarned: Math.floor(8000 + rng() * 6000),
      timePlayed: duration,
      individualPosition: isMe
        ? ['MIDDLE', 'BOTTOM', 'JUNGLE', 'TOP', 'UTILITY'][index % 5]
        : 'MIDDLE',
      firstBloodKill: false,
      objectivesStolen: 0,
    };
  });

  return {
    metadata: {
      matchId,
      participants: participants.map((p) => p.puuid),
    },
    info: {
      gameCreation,
      gameDuration: duration,
      gameEndTimestamp: gameCreation + duration * 1000,
      gameMode: queueId === 450 ? 'ARAM' : 'CLASSIC',
      gameType: 'MATCHED_GAME',
      mapId: queueId === 450 ? 12 : 11,
      queueId,
      platformId: 'NA1',
      teams: [
        {
          teamId: 100,
          win,
          objectives: {
            dragon: { first: win && rng() > 0.4, kills: win ? 2 : 1 },
            horde: { first: false, kills: 0 },
            inhibitor: { first: win, kills: win ? 1 : 0 },
            riftHerald: { first: !win && rng() > 0.5, kills: 1 },
            tower: { first: win, kills: win ? 8 : 3 },
            baron: { first: false, kills: 0 },
            champion: { first: false, kills: 0 },
          },
        },
        {
          teamId: 200,
          win: !win,
          objectives: {
            dragon: { first: false, kills: 1 },
            horde: { first: false, kills: 0 },
            inhibitor: { first: false, kills: 0 },
            riftHerald: { first: false, kills: 0 },
            tower: { first: false, kills: 3 },
            baron: { first: false, kills: 0 },
            champion: { first: false, kills: 0 },
          },
        },
      ],
      participants,
    },
  };
}

export function mockMatchIds(puuid: string, count = 30): string[] {
  const rng = mulberry32(hash(puuid + '-ids'));
  const now = Date.now();
  return Array.from({ length: count }, (_, i) => {
    const m = buildMockMatch({ puuid, index: i, now, rng });
    return m.metadata.matchId;
  });
}

export function mockMatchById(matchId: string, puuid: string) {
  const idxMatch = /_(\d+)_/.exec(matchId);
  const index = idxMatch ? parseInt(idxMatch[1], 10) : hash(matchId) % 30;
  const rng = mulberry32(hash(matchId));
  return buildMockMatch({ puuid, index, now: Date.now(), rng });
}

export const MOCK_CHAMPION_ID_TO_NAME: Record<number, string> = Object.fromEntries(
  CHAMPS.map((c) => [c.id, c.name]),
);
