import { RiotRateLimiter } from './rate-limiter';

describe('RiotRateLimiter', () => {
  it('runs scheduled work in order', async () => {
    const limiter = new RiotRateLimiter(18, 95);
    const order: number[] = [];
    await Promise.all([
      limiter.schedule(async () => {
        order.push(1);
        return 1;
      }),
      limiter.schedule(async () => {
        order.push(2);
        return 2;
      }),
    ]);
    expect(order).toEqual([1, 2]);
  });
});
