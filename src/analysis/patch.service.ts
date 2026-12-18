import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DataDragonService } from '../datadragon/datadragon.service';

type PoolChamp = {
  championId: number;
  championName: string;
  championKey: string;
  games: number;
  classification: string;
};

export function normalizePatchVersion(ddragonVersion: string): string {
  const parts = ddragonVersion.split('.');
  if (parts.length >= 2) return `${parts[0]}.${parts[1]}`;
  return ddragonVersion;
}

export function championMatchesFocus(
  change: { championId: string; championName: string },
  focusKeys: Set<string>,
  focusNames: Set<string>,
): boolean {
  const id = change.championId.toLowerCase();
  const name = change.championName.toLowerCase().replace(/[^a-z']/g, '');
  const nameKey = name.replace(/'/g, '');
  return (
    focusKeys.has(id) ||
    focusNames.has(nameKey) ||
    focusKeys.has(nameKey)
  );
}

@Injectable()
export class PatchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ddragon: DataDragonService,
  ) {}

  async analyzeImpact(pool: {
    mains: PoolChamp[];
    all: PoolChamp[];
  }) {
    const dataDragonVersion = this.ddragon.getPatchVersion();
    const patchVersion = normalizePatchVersion(dataDragonVersion);

    let changes = await this.prisma.patchChange.findMany({
      where: { patchVersion },
      orderBy: { championName: 'asc' },
    });

    let catalogStatus: 'exact' | 'fallback' | 'empty' = 'exact';
    if (changes.length === 0) {
      changes = await this.prisma.patchChange.findMany({
        orderBy: [{ patchVersion: 'desc' }, { championName: 'asc' }],
        take: 40,
      });
      catalogStatus = changes.length === 0 ? 'empty' : 'fallback';
    }

    const focusPool = [
      ...pool.mains,
      ...pool.all.filter((c) => c.classification === 'main'),
      ...pool.all.slice(0, 8),
    ];
    const focusKeys = new Set(
      focusPool.map((c) => c.championKey.toLowerCase()),
    );
    const focusNames = new Set(
      focusPool.map((c) =>
        c.championName.toLowerCase().replace(/[^a-z]/g, ''),
      ),
    );

    const relevant = changes.filter((c) =>
      championMatchesFocus(c, focusKeys, focusNames),
    );

    let score = 0;
    for (const c of relevant) {
      if (c.changeType === 'buff') score += 1;
      else if (c.changeType === 'nerf') score -= 1;
    }

    let verdict: 'helps' | 'hurts' | 'mixed' | 'neutral' = 'neutral';
    if (score >= 2) verdict = 'helps';
    else if (score <= -2) verdict = 'hurts';
    else if (relevant.length > 0) verdict = 'mixed';

    const verdictText = this.buildVerdictText(verdict, catalogStatus);

    return {
      patchVersion:
        catalogStatus === 'exact'
          ? patchVersion
          : (changes[0]?.patchVersion ?? patchVersion),
      requestedPatchVersion: patchVersion,
      dataDragonVersion,
      catalogStatus,
      usingCatalogFallback: catalogStatus === 'fallback',
      verdict,
      verdictText,
      netScore: score,
      relevantChanges: relevant.map((c) => ({
        championId: c.championId,
        championName: c.championName,
        changeType: c.changeType,
        summary: c.summary,
        detail: c.detail,
      })),
      catalogSample: changes.slice(0, 12).map((c) => ({
        championId: c.championId,
        championName: c.championName,
        changeType: c.changeType,
        summary: c.summary,
      })),
    };
  }

  private buildVerdictText(
    verdict: 'helps' | 'hurts' | 'mixed' | 'neutral',
    catalogStatus: 'exact' | 'fallback' | 'empty',
  ): string {
    if (catalogStatus === 'empty') {
      return 'Patch catalog is empty for this environment. Play as usual until changes are seeded.';
    }
    const fallbackNote =
      catalogStatus === 'fallback'
        ? ' (showing nearest catalogued patch — current Data Dragon patch not seeded yet)'
        : '';

    if (verdict === 'helps') {
      return `This patch leans in favor of your mains / most-played pool.${fallbackNote}`;
    }
    if (verdict === 'hurts') {
      return `This patch pressures several of your frequent champions — expect a tougher climb on those picks.${fallbackNote}`;
    }
    if (verdict === 'mixed') {
      return `Mixed impact: some of your pool is buffed and some nerfed. Prefer the buffed mains when possible.${fallbackNote}`;
    }
    return `No major catalogued changes hit your current pool hard. Play as usual and reassess next patch.${fallbackNote}`;
  }
}
