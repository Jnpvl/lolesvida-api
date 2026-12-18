import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const challenges = [
  {
    slug: 'intocable',
    name: 'Intocable',
    description: 'Gana partidas con 0 muertes en Summoner\'s Rift.',
    category: 'app',
    metricKey: 'wins_zero_deaths',
    targetValue: 3,
    unit: 'wins',
  },
  {
    slug: 'racha-limpia',
    name: 'Racha limpia',
    description: 'Consigue una racha de 3 victorias seguidas sin tilt (sesión controlada).',
    category: 'app',
    metricKey: 'win_streak',
    targetValue: 3,
    unit: 'wins',
  },
  {
    slug: 'control-vision',
    name: 'Control de visión',
    description: 'Supera 1.5 vision score por minuto en partidas ganadas de SR.',
    category: 'app',
    metricKey: 'vision_per_min_wins',
    targetValue: 5,
    unit: 'games',
  },
  {
    slug: 'cierre-rapido',
    name: 'Cierre rápido',
    description: 'Gana partidas de SR en menos de 28 minutos.',
    category: 'app',
    metricKey: 'fast_wins',
    targetValue: 3,
    unit: 'wins',
  },
  {
    slug: 'carry-aram',
    name: 'Carry de ARAM',
    description: 'En ARAM, termina con daño a campeones por encima del promedio del equipo y gana.',
    category: 'app',
    metricKey: 'aram_carry_wins',
    targetValue: 5,
    unit: 'wins',
  },
  {
    slug: 'farm-ganador',
    name: 'Farm ganador',
    description: 'Gana con CS/min ≥ 7 en roles de calle (top/mid/adc).',
    category: 'app',
    metricKey: 'farm_wins',
    targetValue: 5,
    unit: 'wins',
  },
  {
    slug: 'objetivo-primero',
    name: 'Objetivo primero',
    description: 'Participa en el primer dragón o heraldo y gana la partida.',
    category: 'app',
    metricKey: 'first_objective_wins',
    targetValue: 4,
    unit: 'wins',
  },
  {
    slug: 'kda-solido',
    name: 'KDA sólido',
    description: 'Mantén KDA ≥ 3.0 en partidas ganadas de SR.',
    category: 'app',
    metricKey: 'high_kda_wins',
    targetValue: 5,
    unit: 'wins',
  },
  {
    slug: 'asistencias-clave',
    name: 'Asistencias clave',
    description: 'Gana con ≥ 10 asistencias aportando al equipo.',
    category: 'app',
    metricKey: 'assist_wins',
    targetValue: 5,
    unit: 'wins',
  },
  {
    slug: 'ulti-eficiente',
    name: 'Ultima eficiente',
    description: 'Gana con daño a torres relevante (≥ 3000) cerrando la partida.',
    category: 'app',
    metricKey: 'tower_damage_wins',
    targetValue: 4,
    unit: 'wins',
  },
  {
    slug: 'duo-vision',
    name: 'Control de mapa',
    description: 'Coloca ≥ 15 wards y gana (utility / support focus).',
    category: 'app',
    metricKey: 'ward_wins',
    targetValue: 4,
    unit: 'wins',
  },
  {
    slug: 'comeback',
    name: 'Comeback limpio',
    description:
      'Gana en SR absorbiendo presión temprana (≥5 muertes) pero cerrando con KDA ≥ 2.5 — sin incentivar intencional feeding.',
    category: 'app',
    metricKey: 'comeback_wins',
    targetValue: 2,
    unit: 'wins',
  },
];

const patchChangeTemplates = [
  {
    patchVersion: '15.6',
    championId: 'Ahri',
    championName: 'Ahri',
    changeType: 'buff',
    summary: 'Q damage and charm duration slightly increased.',
    detail: 'Orb of Deception base damage +5; Charm secondary effects tuned for midlane presence.',
  },
  {
    patchVersion: '15.6',
    championId: 'Azir',
    championName: 'Azir',
    changeType: 'nerf',
    summary: 'Soldier attack damage ratio reduced.',
    detail: 'Arise! soldier AD ratio down to curb mid-game surge.',
  },
  {
    patchVersion: '15.6',
    championId: 'Jinx',
    championName: 'Jinx',
    changeType: 'buff',
    summary: 'Rocket splash and attack speed passive improved.',
    detail: 'Fishbones splash radius and Get Excited! AS bonus increased.',
  },
  {
    patchVersion: '15.6',
    championId: 'LeeSin',
    championName: 'Lee Sin',
    changeType: 'nerf',
    summary: 'Early armor and Q damage lowered.',
    detail: 'Base armor -2; Sonic Wave early ranks damage reduced.',
  },
  {
    patchVersion: '15.6',
    championId: 'Thresh',
    championName: 'Thresh',
    changeType: 'adjustment',
    summary: 'Hook hitbox and lantern shield tradeoffs.',
    detail: 'Death Sentence slightly more forgiving; Dark Passage shield reduced.',
  },
  {
    patchVersion: '15.6',
    championId: 'Yasuo',
    championName: 'Yasuo',
    changeType: 'nerf',
    summary: 'Shield cooldown increased early.',
    detail: 'Way of the Wanderer shield CD longer before level 9.',
  },
  {
    patchVersion: '15.6',
    championId: 'Lux',
    championName: 'Lux',
    changeType: 'buff',
    summary: 'Ultimate cooldown reduced at higher ranks.',
    detail: 'Final Spark CD -10s at ranks 2–3.',
  },
  {
    patchVersion: '15.6',
    championId: 'KaiSa',
    championName: 'Kai\'Sa',
    changeType: 'buff',
    summary: 'Plasma stack damage and evolve thresholds eased.',
    detail: 'Icathian Rain evolve Q slightly easier; W plasma amp up.',
  },
  {
    patchVersion: '15.6',
    championId: 'Sett',
    championName: 'Sett',
    changeType: 'nerf',
    summary: 'W true damage portion reduced.',
    detail: 'Haymaker true damage ratio down in mid game.',
  },
  {
    patchVersion: '15.6',
    championId: 'MissFortune',
    championName: 'Miss Fortune',
    changeType: 'adjustment',
    summary: 'Q bounce and ultimate tick tuning.',
    detail: 'Double Up bounce consistency up; Bullet Time early tick damage down slightly.',
  },
  {
    patchVersion: '15.6',
    championId: 'Viego',
    championName: 'Viego',
    changeType: 'nerf',
    summary: 'Possession combat stats reduced.',
    detail: 'Sovereign\'s Domination adaptive bonus lowered.',
  },
  {
    patchVersion: '15.6',
    championId: 'Orianna',
    championName: 'Orianna',
    changeType: 'buff',
    summary: 'Ball shield and command D value increased.',
    detail: 'Command: Protect shield + shockwave base damage buff.',
  },
];

/** Also seed the live Data Dragon major.minor so patch impact can resolve exact matches. */
const EXTRA_PATCH_VERSIONS = ['16.24'];

const patchChanges = [
  ...patchChangeTemplates,
  ...EXTRA_PATCH_VERSIONS.flatMap((version) =>
    patchChangeTemplates.map((row) => ({ ...row, patchVersion: version })),
  ),
];

async function main() {
  for (const c of challenges) {
    await prisma.challengeDefinition.upsert({
      where: { slug: c.slug },
      create: c,
      update: {
        name: c.name,
        description: c.description,
        metricKey: c.metricKey,
        targetValue: c.targetValue,
        unit: c.unit,
        active: true,
      },
    });
  }

  await prisma.patchChange.deleteMany({ where: { source: 'seed' } });
  await prisma.patchChange.createMany({
    data: patchChanges.map((p) => ({ ...p, source: 'seed' })),
  });

  console.log(
    `Seeded ${challenges.length} challenges and ${patchChanges.length} patch changes.`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
