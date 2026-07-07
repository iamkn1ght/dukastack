import { describe, it, expect } from "vitest";
import { FixedClock, Money, unwrap, normalizeMsisdn } from "@dukastack/core";
import { createPayment, markPaid, markProcessing } from "@dukastack/payments";
import type { Db, QueryResult } from "../src/index.js";
import {
  PostgresInventoryRepository,
  PostgresPaymentRepository,
  PostgresIdempotencyStore,
  PostgresReplayGuard,
} from "../src/index.js";
import { toPayment, serializeAttempts, serializeRefunds, type PaymentRow } from "../src/mappers.js";

/** Scriptable fake Db — records SQL and returns queued row sets in order. */
class FakeDb implements Db {
  readonly calls: Array<{ sql: string; params: readonly unknown[] }> = [];
  private readonly queue: unknown[][] = [];

  queueRows(rows: unknown[]): this {
    this.queue.push(rows);
    return this;
  }

  async query<T>(sql: string, params: readonly unknown[] = []): Promise<QueryResult<T>> {
    this.calls.push({ sql, params });
    const rows = (this.queue.shift() ?? []) as T[];
    return { rows, rowCount: rows.length };
  }

  async tx<T>(fn: (db: Db) => Promise<T>): Promise<T> {
    return fn(this);
  }

  lastSql(): string {
    return this.calls.at(-1)?.sql ?? "";
  }
}

const clock = new FixedClock(1_700_000_000_000);

describe("PostgresInventoryRepository.tryReserve (atomic oversell guard)", () => {
  it("returns ok when the conditional UPDATE affects a row", async () => {
    const db = new FakeDb().queueRows([
      { variant_id: "var_1", on_hand: 5, reserved: 1, policy: "deny" },
    ]);
    const repo = new PostgresInventoryRepository(db);
    const res = await repo.tryReserve("var_1", 1);
    expect(res.ok).toBe(true);
    // The SQL must carry the anti-oversell predicate.
    expect(db.calls[0]?.sql).toContain("on_hand - reserved >= $2");
  });

  it("returns INSUFFICIENT_STOCK when UPDATE affects nothing but the row exists", async () => {
    const db = new FakeDb()
      .queueRows([]) // UPDATE affected 0 rows
      .queueRows([{ variant_id: "var_1", on_hand: 2, reserved: 2, policy: "deny" }]); // get()
    const repo = new PostgresInventoryRepository(db);
    const res = await repo.tryReserve("var_1", 1);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("INSUFFICIENT_STOCK");
  });

  it("returns NOT_FOUND when the variant does not exist", async () => {
    const db = new FakeDb().queueRows([]).queueRows([]); // UPDATE none, get() none
    const repo = new PostgresInventoryRepository(db);
    const res = await repo.tryReserve("missing", 1);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("NOT_FOUND");
  });

  it("rejects a non-positive quantity without touching the db", async () => {
    const db = new FakeDb();
    const repo = new PostgresInventoryRepository(db);
    const res = await repo.tryReserve("var_1", 0);
    expect(res.ok).toBe(false);
    expect(db.calls).toHaveLength(0);
  });
});

describe("PostgresPaymentRepository", () => {
  it("persists then reconstructs a payment losslessly (jsonb attempts/refunds)", async () => {
    const msisdn = unwrap(normalizeMsisdn("0712345678"));
    let payment = createPayment(
      {
        orderId: "ord_1",
        merchantId: "mch_1",
        provider: "mpesa",
        amount: Money.of(1500, "KES"),
        idempotencyKey: "idk_1",
        customerMsisdn: msisdn,
      },
      clock,
    );
    const processing = markProcessing(payment, "chk_1", clock);
    if (!processing.ok) throw processing.error;
    const paid = markPaid(processing.value, { providerTransactionId: "QGH1" }, clock);
    if (!paid.ok) throw paid.error;
    payment = paid.value;

    const db = new FakeDb();
    const repo = new PostgresPaymentRepository(db);
    await repo.save(payment);
    expect(db.lastSql()).toContain("INSERT INTO payments");

    // Simulate the row the db would return and map it back.
    const row: PaymentRow = {
      id: payment.id,
      order_id: payment.orderId,
      merchant_id: payment.merchantId,
      provider: "mpesa",
      amount_minor: "150000",
      currency: "KES",
      status: payment.status,
      idempotency_key: payment.idempotencyKey,
      provider_ref: payment.providerRef ?? null,
      provider_transaction_id: "QGH1",
      customer_msisdn: msisdn,
      attempts: JSON.parse(JSON.stringify(serializeAttempts(payment.attempts))),
      refunds: JSON.parse(JSON.stringify(serializeRefunds(payment.refunds))),
      metadata: {},
      created_at: payment.createdAt,
      updated_at: payment.updatedAt,
    };
    const restored = toPayment(row);
    expect(restored.status).toBe("paid");
    expect(restored.amount.equals(Money.of(1500, "KES"))).toBe(true);
    expect(restored.providerTransactionId).toBe("QGH1");
    expect(restored.attempts).toHaveLength(payment.attempts.length);
  });
});

describe("Postgres idempotency + replay stores", () => {
  it("idempotency claim: RETURNING a row means we won", async () => {
    const db = new FakeDb().queueRows([{ value: "pending" }]);
    const store = new PostgresIdempotencyStore(db, clock);
    expect(await store.claim("idk_1", "pending", 60_000)).toEqual({ claimed: true });
    expect(db.calls[0]?.sql).toContain("ON CONFLICT (key)");
  });

  it("idempotency claim: no RETURNING row means someone else won; we read theirs", async () => {
    const db = new FakeDb().queueRows([]).queueRows([{ value: "pay_first" }]);
    const store = new PostgresIdempotencyStore(db, clock);
    expect(await store.claim("idk_1", "pay_second", 60_000)).toEqual({
      claimed: false,
      existingValue: "pay_first",
    });
  });

  it("replay guard: first sight true, replay false", async () => {
    const first = new FakeDb().queueRows([{ dedupe_key: "QGH1" }]);
    const replay = new FakeDb().queueRows([]);
    expect(await new PostgresReplayGuard(first, clock).firstSight("QGH1", 1000)).toBe(true);
    expect(await new PostgresReplayGuard(replay, clock).firstSight("QGH1", 1000)).toBe(false);
  });
});
