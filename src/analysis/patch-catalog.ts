export type CatalogChange = {
  patchVersion: string;
  championId: string;
  championName: string;
  changeType: string;
  summary: string;
  detail: string | null;
};

export type CatalogResolution = {
  catalogStatus: 'exact' | 'fallback' | 'empty';
  requestedPatchVersion: string;
  catalogPatchVersion: string | null;
  changes: CatalogChange[];
  notice: string;
};

/**
 * Resolve which patch-notes rows to show for a Data Dragon major.minor version.
 * Prefer exact catalog match; otherwise fall back to the newest catalogued patch.
 */
export function resolvePatchCatalog(
  requestedPatchVersion: string,
  exactChanges: CatalogChange[],
  fallbackChanges: CatalogChange[],
): CatalogResolution {
  if (exactChanges.length > 0) {
    return {
      catalogStatus: 'exact',
      requestedPatchVersion,
      catalogPatchVersion: requestedPatchVersion,
      changes: exactChanges,
      notice: `Notas del parche ${requestedPatchVersion} cargadas en el catálogo.`,
    };
  }

  if (fallbackChanges.length > 0) {
    const catalogPatchVersion = fallbackChanges[0]?.patchVersion ?? null;
    return {
      catalogStatus: 'fallback',
      requestedPatchVersion,
      catalogPatchVersion,
      changes: fallbackChanges,
      notice: `Data Dragon detectó ${requestedPatchVersion}, pero ese parche aún no tiene notas en el catálogo. Mostrando el último catalogado (${catalogPatchVersion}).`,
    };
  }

  return {
    catalogStatus: 'empty',
    requestedPatchVersion,
    catalogPatchVersion: null,
    changes: [],
    notice: `Data Dragon detectó ${requestedPatchVersion}, pero el catálogo de parches está vacío. Usa npm run patch:import para cargar notas.`,
  };
}
