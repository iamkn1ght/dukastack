import { describe, it, expect } from "vitest";
import {
  hmacSha256Hex,
  verifyHmacSha256Hex,
  safeEqual,
  sha256Hex,
  randomToken,
  newId,
  hasPrefix,
  deriveIdempotencyKey,
} from "../src/index.js";

describe("hmac + signature verification", () => {
  const secret = "shhh-super-secret";
  const payload = JSON.stringify({ orderId: "ord_1", amount: 1500 });

  it("produces a stable hex signature", () => {
    expect(hmacSha256Hex(secret, payload)).toBe(hmacSha256Hex(secret, payload));
    expect(hmacSha256Hex(secret, payload)).toHaveLength(64);
  });

  it("verifies a correct signature and rejects a forged one", () => {
    const sig = hmacSha256Hex(secret, payload);
    expect(verifyHmacSha256Hex(secret, payload, sig)).toBe(true);
    expect(verifyHmacSha256Hex(secret, payload, sig.toUpperCase())).toBe(true); // case-insensitive
    expect(verifyHmacSha256Hex("wrong-secret", payload, sig)).toBe(false);
    expect(verifyHmacSha256Hex(secret, `${payload}tampered`, sig)).toBe(false);
  });

  it("safeEqual is false on mismatch and non-strings without throwing", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
    // @ts-expect-error intentionally passing a non-string at the boundary
    expect(safeEqual(undefined, "abc")).toBe(false);
  });

  it("sha256Hex is deterministic", () => {
    expect(sha256Hex("hello")).toBe(sha256Hex("hello"));
  });
});

describe("ids and tokens", () => {
  it("generates prefixed, unique, roughly-sortable ids", () => {
    const a = newId("pay", 1000);
    const b = newId("pay", 2000);
    expect(hasPrefix(a, "pay")).toBe(true);
    expect(a).not.toBe(b);
    // later timestamp sorts after earlier one
    expect(a < b).toBe(true);
  });

  it("random tokens are url-safe and unique", () => {
    const t1 = randomToken(16);
    const t2 = randomToken(16);
    expect(t1).not.toBe(t2);
    expect(t1).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it("derives a deterministic idempotency key from stable parts", () => {
    const k1 = deriveIdempotencyKey(["mch_1", "cart_9", "1500", "KES"]);
    const k2 = deriveIdempotencyKey(["mch_1", "cart_9", "1500", "KES"]);
    const k3 = deriveIdempotencyKey(["mch_1", "cart_9", "1600", "KES"]);
    expect(k1).toBe(k2);
    expect(k1).not.toBe(k3);
  });
});
