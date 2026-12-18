import { classifyPoolChampion } from './pool-classify';

describe('classifyPoolChampion', () => {
  it('marks real mains with volume and solid winrate', () => {
    expect(classifyPoolChampion(6, 0.55)).toBe('main');
  });

  it('allows mastery to nudge a borderline pick into main', () => {
    expect(classifyPoolChampion(5, 0.5, 100_000)).toBe('main');
    expect(classifyPoolChampion(5, 0.5, 10_000)).toBe('other');
  });

  it('marks trap picks with many games and low winrate', () => {
    expect(classifyPoolChampion(5, 0.3)).toBe('trap');
  });

  it('marks opportunities as strong winrate with few games', () => {
    expect(classifyPoolChampion(3, 0.7)).toBe('opportunity');
    expect(classifyPoolChampion(2, 0.55)).toBe('opportunity');
  });

  it('returns other for thin inconclusive samples', () => {
    expect(classifyPoolChampion(1, 1)).toBe('other');
    expect(classifyPoolChampion(3, 0.45)).toBe('other');
  });
});
