export type PoolClassification = 'main' | 'trap' | 'opportunity' | 'other';

/**
 * Real mains: enough volume + solid winrate (mastery can nudge the bar).
 * Trap picks: several games but poor winrate.
 * Opportunities: few games but strong winrate worth investing in.
 */
export function classifyPoolChampion(
  games: number,
  winrate: number,
  masteryPoints = 0,
): PoolClassification {
  const masteryBoost = masteryPoints > 80_000 ? 0.03 : 0;
  const effectiveWr = winrate + masteryBoost;

  if (games >= 5 && effectiveWr >= 0.52) return 'main';
  if (games >= 4 && winrate <= 0.4) return 'trap';
  if (games >= 2 && games <= 4 && winrate >= 0.55) return 'opportunity';
  return 'other';
}
