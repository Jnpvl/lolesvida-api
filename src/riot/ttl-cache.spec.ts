import { TtlCache } from './ttl-cache';

describe('TtlCache', () => {
  it('returns values before TTL expires', () => {
    const cache = new TtlCache<string>(60_000);
    cache.set('a', 'value');
    expect(cache.get('a')).toBe('value');
  });

  it('expires entries after TTL', async () => {
    const cache = new TtlCache<string>(20);
    cache.set('a', 'value');
    await new Promise((r) => setTimeout(r, 35));
    expect(cache.get('a')).toBeUndefined();
  });
});
