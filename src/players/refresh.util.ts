/** Default per-Riot-ID refresh cooldown (seconds). */
export const DEFAULT_REFRESH_COOLDOWN_SECONDS = 120;

export function filterNewMatchIds(
  matchIds: string[],
  knownMatchIds: Iterable<string>,
): string[] {
  const known = knownMatchIds instanceof Set
    ? knownMatchIds
    : new Set(knownMatchIds);
  return matchIds.filter((id) => !known.has(id));
}

export type RefreshGate = {
  allowed: boolean;
  lastUpdatedAt: Date | null;
  nextRefreshAt: Date;
  remainingMs: number;
};

/**
 * Decide whether a refresh is allowed given the last successful refresh time.
 * When blocked, `nextRefreshAt` is the end of the cooldown window.
 */
export function evaluateRefreshCooldown(
  lastRefreshAt: Date | null | undefined,
  cooldownSeconds: number,
  nowMs: number = Date.now(),
): RefreshGate {
  const cooldownMs = Math.max(0, cooldownSeconds) * 1000;
  if (!lastRefreshAt) {
    return {
      allowed: true,
      lastUpdatedAt: null,
      nextRefreshAt: new Date(nowMs + cooldownMs),
      remainingMs: 0,
    };
  }

  const elapsed = nowMs - lastRefreshAt.getTime();
  if (elapsed < cooldownMs) {
    const nextRefreshAt = new Date(lastRefreshAt.getTime() + cooldownMs);
    return {
      allowed: false,
      lastUpdatedAt: lastRefreshAt,
      nextRefreshAt,
      remainingMs: nextRefreshAt.getTime() - nowMs,
    };
  }

  return {
    allowed: true,
    lastUpdatedAt: lastRefreshAt,
    nextRefreshAt: new Date(nowMs + cooldownMs),
    remainingMs: 0,
  };
}
