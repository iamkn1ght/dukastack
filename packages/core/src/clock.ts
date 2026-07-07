/**
 * Time as an injected dependency. Domain code never calls `Date.now()` directly —
 * it takes a `Clock`, so state machines, retries, and abandoned-cart windows are
 * deterministically testable and the whole system can be driven by a fake clock.
 */
export interface Clock {
  now(): Date;
  /** Epoch milliseconds — convenient for TTLs and backoff math. */
  nowMs(): number;
}

export const systemClock: Clock = {
  now: () => new Date(),
  nowMs: () => Date.now(),
};

/** Deterministic clock for tests; advanceable to simulate the passage of time. */
export class FixedClock implements Clock {
  private current: number;

  constructor(start: Date | number = 0) {
    this.current = typeof start === "number" ? start : start.getTime();
  }

  now(): Date {
    return new Date(this.current);
  }

  nowMs(): number {
    return this.current;
  }

  advance(ms: number): this {
    this.current += ms;
    return this;
  }
}
