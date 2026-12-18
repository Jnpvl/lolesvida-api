/**
 * Import / replace editable patch notes for one patch version from JSON.
 * Does not touch business logic — only `patch_changes` rows with source=catalog
 * (or the file's `source` field) for that patchVersion.
 *
 * Usage:
 *   npm run patch:import -- catalog/patches/16.24.es.json
 *
 * JSON shape:
 * {
 *   "patchVersion": "16.24",
 *   "locale": "es",
 *   "source": "catalog",
 *   "changes": [
 *     {
 *       "championId": "Ahri",
 *       "championName": "Ahri",
 *       "changeType": "buff" | "nerf" | "adjustment",
 *       "summary": "Nota corta en español",
 *       "detail": "Detalle opcional"
 *     }
 *   ]
 * }
 */
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

type PatchFile = {
  patchVersion: string;
  locale?: string;
  source?: string;
  changes: Array<{
    championId: string;
    championName: string;
    changeType: string;
    summary: string;
    detail?: string | null;
  }>;
};

async function main() {
  const fileArg = process.argv[2];
  if (!fileArg) {
    console.error(
      'Usage: npm run patch:import -- catalog/patches/<patch>.es.json',
    );
    process.exit(1);
  }

  const path = resolve(process.cwd(), fileArg);
  const raw = JSON.parse(readFileSync(path, 'utf8')) as PatchFile;
  if (!raw.patchVersion || !Array.isArray(raw.changes)) {
    throw new Error('Invalid patch file: need patchVersion + changes[]');
  }

  const source = raw.source?.trim() || 'catalog';
  const rows = raw.changes.map((c) => ({
    patchVersion: raw.patchVersion,
    championId: c.championId,
    championName: c.championName,
    changeType: c.changeType,
    summary: c.summary,
    detail: c.detail ?? null,
    source,
  }));

  await prisma.$transaction([
    prisma.patchChange.deleteMany({
      where: { patchVersion: raw.patchVersion, source },
    }),
    prisma.patchChange.createMany({ data: rows }),
  ]);

  console.log(
    `Imported ${rows.length} changes for patch ${raw.patchVersion} (source=${source}, locale=${raw.locale ?? 'n/a'}) from ${fileArg}`,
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
