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
    const patchVersion = this.normalizePatch(this.ddragon.getPatchVersion());
    let changes = await this.prisma.patchChange.findMany({
      where: { patchVersion },
      orderBy: { championName: 'asc' },
    });

    if (changes.length === 0) {
      changes = await this.prisma.patchChange.findMany({
        orderBy: [{ patchVersion: 'desc' }, { championName: 'asc' }],
        take: 30,
      });
    }

    const focusKeys = new Set(
      [...pool.mains, ...pool.all.slice(0, 8)].map((c) =>
        c.championKey.toLowerCase(),
      ),
    );
    const focusNames = new Set(
      [...pool.mains, ...pool.all.slice(0, 8)].map((c) =>
        c.championName.toLowerCase().replace(/[^a-z]/g, ''),
      ),
    );

    const relevant = changes.filter((c) => {
      const id = c.championId.toLowerCase();
      const name = c.championName.toLowerCase().replace(/[^a-z']/g, '');
      return (
        focusKeys.has(id) ||
        focusNames.has(name.replace(/'/g, '')) ||
        focusKeys.has(name.replace(/[^a-z]/g, ''))
      );
    });

    let score = 0;
    for (const c of relevant) {
      if (c.changeType === 'buff') score += 1;
      else if (c.changeType === 'nerf') score -= 1;
    }

    let verdict: 'helps' | 'hurts' | 'mixed' | 'neutral' = 'neutral';
    if (score >= 2) verdict = 'helps';
    else if (score <= -2) verdict = 'hurts';
    else if (relevant.length > 0) verdict = 'mixed';

    const verdictText =
      verdict === 'helps'
        ? 'This patch leans in favor of your mains / most-played pool.'
        : verdict === 'hurts'
          ? 'This patch pressures several of your frequent champions — expect a tougher climb on those picks.'
          : verdict === 'mixed'
            ? 'Mixed impact: some of your pool is buffed and some nerfed. Prefer the buffed mains when possible.'
            : 'No major catalogued changes hit your current pool hard. Play as usual and reassess next patch.';

    return {
      patchVersion: changes[0]?.patchVersion ?? patchVersion,
      dataDragonVersion: this.ddragon.getPatchVersion(),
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

  private normalizePatch(ddragonVersion: string) {
    // 15.6.1 -> 15.6
    const parts = ddragonVersion.split('.');
    if (parts.length >= 2) return `${parts[0]}.${parts[1]}`;
    return ddragonVersion;
  }
}
