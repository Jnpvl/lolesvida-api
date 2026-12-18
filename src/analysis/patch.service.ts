import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DataDragonService } from '../datadragon/datadragon.service';
import { resolvePatchCatalog } from './patch-catalog';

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

    const exact = await this.prisma.patchChange.findMany({
      where: { patchVersion },
      orderBy: { championName: 'asc' },
    });

    let fallback: typeof exact = [];
    if (exact.length === 0) {
      fallback = await this.prisma.patchChange.findMany({
        orderBy: [{ patchVersion: 'desc' }, { championName: 'asc' }],
        take: 40,
      });
    }

    const resolved = resolvePatchCatalog(patchVersion, exact, fallback);
    const changes = resolved.changes;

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

    const verdictText = this.buildVerdictText(
      verdict,
      resolved.catalogStatus,
      resolved.notice,
    );

    return {
      patchVersion: resolved.catalogPatchVersion ?? patchVersion,
      requestedPatchVersion: patchVersion,
      dataDragonVersion,
      catalogStatus: resolved.catalogStatus,
      usingCatalogFallback: resolved.catalogStatus === 'fallback',
      catalogNotice: resolved.notice,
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
    notice: string,
  ): string {
    if (catalogStatus === 'empty') {
      return notice;
    }

    const base =
      verdict === 'helps'
        ? 'This patch leans in favor of your mains / most-played pool.'
        : verdict === 'hurts'
          ? 'This patch pressures several of your frequent champions — expect a tougher climb on those picks.'
          : verdict === 'mixed'
            ? 'Mixed impact: some of your pool is buffed and some nerfed. Prefer the buffed mains when possible.'
            : 'No major catalogued changes hit your current pool hard. Play as usual and reassess next patch.';

    if (catalogStatus === 'fallback') {
      return `${base} ${notice}`;
    }
    return base;
  }
}
