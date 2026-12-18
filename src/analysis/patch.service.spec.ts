import {
  championMatchesFocus,
  normalizePatchVersion,
  PatchService,
} from './patch.service';

describe('PatchService helpers', () => {
  it('normalizes Data Dragon versions to major.minor', () => {
    expect(normalizePatchVersion('16.24.1')).toBe('16.24');
    expect(normalizePatchVersion('15.6')).toBe('15.6');
  });

  it('matches catalog champions against pool focus keys/names', () => {
    const keys = new Set(['ahri', 'leesin']);
    const names = new Set(['ahri', 'leesin']);
    expect(
      championMatchesFocus(
        { championId: 'Ahri', championName: 'Ahri' },
        keys,
        names,
      ),
    ).toBe(true);
    expect(
      championMatchesFocus(
        { championId: 'Zed', championName: 'Zed' },
        keys,
        names,
      ),
    ).toBe(false);
  });
});

describe('PatchService.analyzeImpact', () => {
  it('uses exact catalog when patch exists', async () => {
    const prisma = {
      patchChange: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([
            {
              championId: 'Ahri',
              championName: 'Ahri',
              changeType: 'buff',
              summary: 'Q up',
              detail: 'detail',
              patchVersion: '16.24',
            },
            {
              championId: 'Ahri',
              championName: 'Ahri',
              changeType: 'buff',
              summary: 'W up',
              detail: 'detail',
              patchVersion: '16.24',
            },
          ]),
      },
    };
    const ddragon = { getPatchVersion: () => '16.24.1' };
    const service = new PatchService(prisma as never, ddragon as never);
    const result = await service.analyzeImpact({
      mains: [
        {
          championId: 103,
          championName: 'Ahri',
          championKey: 'Ahri',
          games: 10,
          classification: 'main',
        },
      ],
      all: [],
    });
    expect(result.catalogStatus).toBe('exact');
    expect(result.usingCatalogFallback).toBe(false);
    expect(result.verdict).toBe('helps');
    expect(result.relevantChanges).toHaveLength(2);
  });

  it('falls back cleanly when current patch is not catalogued', async () => {
    const prisma = {
      patchChange: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce([
            {
              championId: 'Jinx',
              championName: 'Jinx',
              changeType: 'nerf',
              summary: 'AS down',
              detail: 'd',
              patchVersion: '15.6',
            },
          ]),
      },
    };
    const ddragon = { getPatchVersion: () => '16.24.1' };
    const service = new PatchService(prisma as never, ddragon as never);
    const result = await service.analyzeImpact({
      mains: [
        {
          championId: 222,
          championName: 'Jinx',
          championKey: 'Jinx',
          games: 8,
          classification: 'main',
        },
      ],
      all: [],
    });
    expect(result.catalogStatus).toBe('fallback');
    expect(result.usingCatalogFallback).toBe(true);
    expect(result.requestedPatchVersion).toBe('16.24');
    expect(result.catalogNotice).toContain('16.24');
    expect(result.catalogNotice).toContain('15.6');
    expect(result.verdictText.toLowerCase()).toContain('catálogo');
  });

  it('reports empty catalog without crashing', async () => {
    const prisma = {
      patchChange: {
        findMany: jest.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([]),
      },
    };
    const ddragon = { getPatchVersion: () => '16.24.1' };
    const service = new PatchService(prisma as never, ddragon as never);
    const result = await service.analyzeImpact({ mains: [], all: [] });
    expect(result.catalogStatus).toBe('empty');
    expect(result.verdict).toBe('neutral');
    expect(result.catalogNotice).toContain('patch:import');
  });
});
