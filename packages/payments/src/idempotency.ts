import { type Clock, systemClock } from "@dukastack/core";

export interface IdempotencyRecord {
  readonly key: string;
  readonly value: string;
  readonly createdAt: number;
  readonly expiresAt: number;
}

export type ClaimOutcome =
  { readonly claimed: true } | { readonly claimed: false; readonly existingValue: string };

/**
 * Idempotency store (PAY-4). Guarantees that a checkout request carrying the same
 * `Idempotency-Key` produces exactly one payment — the second call returns the
 * first result instead of pushing a second STK prompt / charging twice.
 *
 * `claim` MUST be atomic. In Postgres this is `INSERT ... ON CONFLICT DO NOTHING
 * RETURNING`; in Redis it is `SET key val NX PX ttl`. The in-memory version below
 * models the same all-or-nothing semantics for tests/dev.
 */
export interface IdempotencyStore {
  claim(key: string, value: string, ttlMs: number): Promise<ClaimOutcome>;
  find(key: string): Promise<string | null>;
}

export class InMemoryIdempotencyStore implements IdempotencyStore {
  private readonly records = new Map<string, IdempotencyRecord>();

  constructor(private readonly clock: Clock = systemClock) {}

  async claim(key: string, value: string, ttlMs: number): Promise<ClaimOutcome> {
    this.prune();
    const existing = this.records.get(key);
    if (existing && existing.expiresAt > this.clock.nowMs()) {
      return { claimed: false, existingValue: existing.value };
    }
    const now = this.clock.nowMs();
    this.records.set(key, { key, value, createdAt: now, expiresAt: now + ttlMs });
    return { claimed: true };
  }

  async find(key: string): Promise<string | null> {
    const rec = this.records.get(key);
    if (!rec || rec.expiresAt <= this.clock.nowMs()) return null;
    return rec.value;
  }

  private prune(): void {
    const now = this.clock.nowMs();
    for (const [k, v] of this.records) {
      if (v.expiresAt <= now) this.records.delete(k);
    }
  }
}
