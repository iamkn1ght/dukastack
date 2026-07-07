import { describe, it, expect } from "vitest";
import { FixedClock, ProviderError, ValidationError, err, ok } from "@dukastack/core";
import {
  InMemoryIdempotencyStore,
  InMemoryReplayGuard,
  computeBackoff,
  withRetry,
} from "../src/index.js";

describe("idempotency store (PAY-4)", () => {
  it("first claim wins; a duplicate returns the original value", async () => {
    const clock = new FixedClock(1000);
    const store = new InMemoryIdempotencyStore(clock);
    const a = await store.claim("idk_1", "pay_1", 60_000);
    const b = await store.claim("idk_1", "pay_2", 60_000);
    expect(a).toEqual({ claimed: true });
    expect(b).toEqual({ claimed: false, existingValue: "pay_1" });
  });

  it("expires claims after the TTL so the key can be reused", async () => {
    const clock = new FixedClock(1000);
    const store = new InMemoryIdempotencyStore(clock);
    await store.claim("idk_1", "pay_1", 5_000);
    clock.advance(6_000);
    const after = await store.claim("idk_1", "pay_2", 5_000);
    expect(after).toEqual({ claimed: true });
  });
});

describe("replay guard (PAY-7)", () => {
  it("returns true once then false for the same dedupe key", async () => {
    const clock = new FixedClock(1000);
    const guard = new InMemoryReplayGuard(clock);
    expect(await guard.firstSight("QGH123", 10_000)).toBe(true);
    expect(await guard.firstSight("QGH123", 10_000)).toBe(false);
  });

  it("allows the key again once the window elapses", async () => {
    const clock = new FixedClock(1000);
    const guard = new InMemoryReplayGuard(clock);
    await guard.firstSight("QGH123", 5_000);
    clock.advance(6_000);
    expect(await guard.firstSight("QGH123", 5_000)).toBe(true);
  });
});

describe("retry with backoff (PAY-4)", () => {
  it("computes capped exponential backoff without jitter", () => {
    const opts = { retries: 5, baseDelayMs: 100, maxDelayMs: 1000, jitter: false as const };
    expect(computeBackoff(0, opts)).toBe(100);
    expect(computeBackoff(1, opts)).toBe(200);
    expect(computeBackoff(2, opts)).toBe(400);
    expect(computeBackoff(4, opts)).toBe(1000); // capped
  });

  it("applies full jitter within [0, exp]", () => {
    const opts = { retries: 5, baseDelayMs: 100, maxDelayMs: 1000, jitter: true as const };
    const delay = computeBackoff(3, opts, () => 0.5);
    expect(delay).toBeGreaterThanOrEqual(0);
    expect(delay).toBeLessThanOrEqual(800);
  });

  it("retries transient (retryable) errors and eventually succeeds", async () => {
    let calls = 0;
    const result = await withRetry(
      async () => {
        calls += 1;
        if (calls < 3) return err(new ProviderError("timeout", { retryable: true }));
        return ok("done");
      },
      { retries: 3, baseDelayMs: 1, maxDelayMs: 1, jitter: false },
      { sleep: async () => {} },
    );
    expect(result.ok).toBe(true);
    expect(calls).toBe(3);
  });

  it("does NOT retry non-retryable errors (a decline fails fast)", async () => {
    let calls = 0;
    const result = await withRetry(
      async () => {
        calls += 1;
        return err(new ValidationError("declined"));
      },
      { retries: 3, baseDelayMs: 1, maxDelayMs: 1, jitter: false },
      { sleep: async () => {} },
    );
    expect(result.ok).toBe(false);
    expect(calls).toBe(1);
  });

  it("gives up after exhausting retries", async () => {
    let calls = 0;
    const result = await withRetry(
      async () => {
        calls += 1;
        return err(new ProviderError("still down", { retryable: true }));
      },
      { retries: 2, baseDelayMs: 1, maxDelayMs: 1, jitter: false },
      { sleep: async () => {} },
    );
    expect(result.ok).toBe(false);
    expect(calls).toBe(3); // 1 initial + 2 retries
  });
});
