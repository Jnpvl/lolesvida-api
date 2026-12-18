import { resolvePatchCatalog } from './patch-catalog';

describe('resolvePatchCatalog', () => {
  const row = (patchVersion: string, championId = 'Ahri') => ({
    patchVersion,
    championId,
    championName: championId,
    changeType: 'buff',
    summary: 'Más daño',
    detail: 'Nota corta',
  });

  it('uses exact catalog when the Data Dragon patch is loaded', () => {
    const result = resolvePatchCatalog('16.24', [row('16.24')], []);
    expect(result.catalogStatus).toBe('exact');
    expect(result.catalogPatchVersion).toBe('16.24');
    expect(result.notice).toContain('16.24');
  });

  it('falls back when Data Dragon patch is newer than the catalog', () => {
    const result = resolvePatchCatalog('16.25', [], [row('16.24'), row('15.6')]);
    expect(result.catalogStatus).toBe('fallback');
    expect(result.requestedPatchVersion).toBe('16.25');
    expect(result.catalogPatchVersion).toBe('16.24');
    expect(result.notice).toContain('16.25');
    expect(result.notice).toContain('16.24');
    expect(result.notice.toLowerCase()).toContain('catálogo');
  });

  it('reports empty catalog with detected Data Dragon version', () => {
    const result = resolvePatchCatalog('16.25', [], []);
    expect(result.catalogStatus).toBe('empty');
    expect(result.catalogPatchVersion).toBeNull();
    expect(result.notice).toContain('16.25');
    expect(result.notice).toContain('patch:import');
  });
});
