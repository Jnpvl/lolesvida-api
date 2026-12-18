import {
  DEFAULT_REFRESH_COOLDOWN_SECONDS,
  evaluateRefreshCooldown,
  filterNewMatchIds,
} from './refresh.util';

describe('filterNewMatchIds', () => {
  it('returns only matchIds not already known', () => {
    expect(
      filterNewMatchIds(
        ['NA1_1', 'NA1_2', 'NA1_3', 'NA1_2'],
        new Set(['NA1_2', 'NA1_4']),
      ),
    ).toEqual(['NA1_1', 'NA1_3']);
  });

  it('returns all ids when cache is empty', () => {
    expect(filterNewMatchIds(['A', 'B'], [])).toEqual(['A', 'B']);
  });

  it('returns empty when everything is cached', () => {
    expect(filterNewMatchIds(['A', 'B'], ['A', 'B', 'C'])).toEqual([]);
  });
});

describe('evaluateRefreshCooldown', () => {
  const now = Date.parse('2026-12-18T20:00:00.000Z');

  it('defaults cooldown to 120 seconds', () => {
    expect(DEFAULT_REFRESH_COOLDOWN_SECONDS).toBe(120);
  });

  it('allows refresh when never refreshed before', () => {
    const gate = evaluateRefreshCooldown(null, 120, now);
    expect(gate.allowed).toBe(true);
    expect(gate.remainingMs).toBe(0);
    expect(gate.nextRefreshAt.toISOString()).toBe(
      new Date(now + 120_000).toISOString(),
    );
  });

  it('blocks a second call inside the cooldown window', () => {
    const last = new Date(now - 30_000);
    const gate = evaluateRefreshCooldown(last, 120, now);
    expect(gate.allowed).toBe(false);
    expect(gate.remainingMs).toBe(90_000);
    expect(gate.nextRefreshAt.toISOString()).toBe(
      new Date(last.getTime() + 120_000).toISOString(),
    );
    expect(gate.lastUpdatedAt?.toISOString()).toBe(last.toISOString());
  });

  it('allows refresh after the cooldown elapses', () => {
    const last = new Date(now - 121_000);
    const gate = evaluateRefreshCooldown(last, 120, now);
    expect(gate.allowed).toBe(true);
    expect(gate.remainingMs).toBe(0);
  });
});
