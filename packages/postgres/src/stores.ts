import { systemClock, type Clock } from "@dukastack/core";
import type { ClaimOutcome, IdempotencyStore, ReplayGuard } from "@dukastack/payments";
import type { SendOnceGuard } from "@dukastack/comms";
import type { Db } from "./db.js";

/**
 * Idempotency store (PAY-4). `INSERT … ON CONFLICT DO NOTHING RETURNING` is the
 * atomic first-writer-wins claim; the second caller reads the stored value.
 */
export class PostgresIdempotencyStore implements IdempotencyStore {
  constructor(
    private readonly db: Db,
    private readonly clock: Clock = systemClock,
  ) {}

  async claim(key: string, value: string, ttlMs: number): Promise<ClaimOutcome> {
    const now = this.clock.now();
    const expiresAt = new Date(this.clock.nowMs() + ttlMs);
    // Upsert only when absent or expired; RETURNING tells us whether we won.
    const res = await this.db.query<{ value: string }>(
      `INSERT INTO idempotency_keys (key, value, created_at, expires_at)
       VALUES ($1,$2,$3,$4)
       ON CONFLICT (key) DO UPDATE SET
         value = EXCLUDED.value, created_at = EXCLUDED.created_at, expires_at = EXCLUDED.expires_at
       WHERE idempotency_keys.expires_at <= $3
       RETURNING value`,
      [key, value, now, expiresAt],
    );
    if (res.rows[0]) return { claimed: true };
    const existing = await this.db.query<{ value: string }>(
      `SELECT value FROM idempotency_keys WHERE key = $1`,
      [key],
    );
    return { claimed: false, existingValue: existing.rows[0]?.value ?? value };
  }

  async find(key: string): Promise<string | null> {
    const res = await this.db.query<{ value: string }>(
      `SELECT value FROM idempotency_keys WHERE key = $1 AND expires_at > $2`,
      [key, this.clock.now()],
    );
    return res.rows[0]?.value ?? null;
  }
}

/** Replay guard (PAY-7) — exactly-once webhook processing via a unique dedupe key. */
export class PostgresReplayGuard implements ReplayGuard {
  constructor(
    private readonly db: Db,
    private readonly clock: Clock = systemClock,
  ) {}

  async firstSight(dedupeKey: string, ttlMs: number): Promise<boolean> {
    const expiresAt = new Date(this.clock.nowMs() + ttlMs);
    const res = await this.db.query<{ dedupe_key: string }>(
      `INSERT INTO replay_guard (dedupe_key, expires_at)
       VALUES ($1,$2)
       ON CONFLICT (dedupe_key) DO UPDATE SET expires_at = EXCLUDED.expires_at
       WHERE replay_guard.expires_at <= $3
       RETURNING dedupe_key`,
      [dedupeKey, expiresAt, this.clock.now()],
    );
    return res.rows.length > 0;
  }
}

/** Exactly-once messaging guard (MSG-2) backed by a unique key. */
export class PostgresSendOnceGuard implements SendOnceGuard {
  constructor(private readonly db: Db) {}

  async firstSend(key: string): Promise<boolean> {
    const res = await this.db.query<{ key: string }>(
      `INSERT INTO send_once (key) VALUES ($1) ON CONFLICT (key) DO NOTHING RETURNING key`,
      [key],
    );
    return res.rows.length > 0;
  }
}
