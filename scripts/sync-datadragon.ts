/**
 * Sync latest Data Dragon version + champion metadata into PostgreSQL.
 *
 * Usage:
 *   npm run ddragon:sync
 */
import 'dotenv/config';
import axios from 'axios';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const baseUrl =
  process.env.DDRAGON_BASE_URL ?? 'https://ddragon.leagueoflegends.com';

async function main() {
  const versions = await axios.get<string[]>(`${baseUrl}/api/versions.json`);
  const version = versions.data[0];
  if (!version) throw new Error('No Data Dragon versions returned');

  const champs = await axios.get<{
    data: Record<
      string,
      { id: string; key: string; name: string; image?: { full?: string } }
    >;
  }>(`${baseUrl}/cdn/${version}/data/en_US/champion.json`);

  const rows = Object.values(champs.data.data).map((c) => ({
    key: Number(c.key),
    id: c.id,
    name: c.name,
    imageFull: c.image?.full ?? `${c.id}.png`,
    version,
  }));

  await prisma.dataDragonCache.upsert({
    where: { id: 'current' },
    create: { id: 'current', version, syncedAt: new Date() },
    update: { version, syncedAt: new Date() },
  });

  await prisma.$transaction([
    prisma.championCache.deleteMany({}),
    prisma.championCache.createMany({ data: rows }),
  ]);

  console.log(
    `Synced Data Dragon ${version} → Postgres (${rows.length} champions)`,
  );
  console.log(
    `Sample icon: ${baseUrl}/cdn/${version}/img/champion/${rows[0]?.imageFull}`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
