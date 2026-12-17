/**
 * Simple sliding-window limiter for Riot Dev Key:
 * 20 req/s and 100 req / 2 min.
 */
export class RiotRateLimiter {
  private secondWindow: number[] = [];
  private twoMinWindow: number[] = [];
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly perSecond = 18,
    private readonly perTwoMinutes = 95,
  ) {}

  async schedule<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(async () => {
      await this.waitForSlot();
      this.mark();
      return fn();
    });
    this.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private mark() {
    const now = Date.now();
    this.secondWindow.push(now);
    this.twoMinWindow.push(now);
  }

  private prune(now: number) {
    this.secondWindow = this.secondWindow.filter((t) => now - t < 1000);
    this.twoMinWindow = this.twoMinWindow.filter((t) => now - t < 120_000);
  }

  private async waitForSlot() {
    for (;;) {
      const now = Date.now();
      this.prune(now);
      if (
        this.secondWindow.length < this.perSecond &&
        this.twoMinWindow.length < this.perTwoMinutes
      ) {
        return;
      }
      const waitSec =
        this.secondWindow.length >= this.perSecond
          ? 1000 - (now - this.secondWindow[0])
          : 0;
      const waitTwo =
        this.twoMinWindow.length >= this.perTwoMinutes
          ? 120_000 - (now - this.twoMinWindow[0])
          : 0;
      await sleep(Math.max(waitSec, waitTwo, 50));
    }
  }
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
