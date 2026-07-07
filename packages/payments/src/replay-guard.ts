import { type Clock, systemClock } from "@dukastack/core";

/**
 * Replay protection for inbound webhooks (PAY-7). Daraja can (and does) deliver a
 * callback more than once; a forged replay of a captured "success" payload must
 * never re-settle an order. `firstSight` returns `true` only the first time a
 * given `dedupeKey` is seen within the TTL window, so callback processing is
 * exactly-once even under at-least-once delivery.
 */
export interface ReplayGuard {
  /** Records the key and returns `true` iff it had not been seen before. */
  firstSight(dedupeKey: string, ttlMs: number): Promise<boolean>;
}

export class InMemoryReplayGuard implements ReplayGuard {
  private readonly seen = new Map<string, number>();

  constructor(private readonly clock: Clock = systemClock) {}

  async firstSight(dedupeKey: string, ttlMs: number): Promise<boolean> {
    this.prune();
    const now = this.clock.nowMs();
    const existing = this.seen.get(dedupeKey);
    if (existing !== undefined && existing > now) {
      return false; // replay
    }
    this.seen.set(dedupeKey, now + ttlMs);
    return true;
  }

  private prune(): void {
    const now = this.clock.nowMs();
    for (const [k, exp] of this.seen) {
      if (exp <= now) this.seen.delete(k);
    }
  }
}
