import { createHmac, createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";

/**
 * Cryptographic helpers used across payment webhooks and API auth. Thin wrappers
 * over Node's audited `node:crypto` — we never hand-roll primitives. All
 * comparisons of secrets/signatures are constant-time to avoid timing oracles.
 */

/** Lowercase hex HMAC-SHA256 of `payload` under `secret`. */
export function hmacSha256Hex(secret: string, payload: string): string {
  return createHmac("sha256", secret).update(payload, "utf8").digest("hex");
}

/** Base64 HMAC-SHA256 (some providers sign in base64). */
export function hmacSha256Base64(secret: string, payload: string): string {
  return createHmac("sha256", secret).update(payload, "utf8").digest("base64");
}

export function sha256Hex(payload: string): string {
  return createHash("sha256").update(payload, "utf8").digest("hex");
}

/**
 * Constant-time string comparison. Returns false (never throws) on length
 * mismatch or non-string input, so it is safe to call on untrusted data.
 */
export function safeEqual(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    // Still burn a comparison against a fixed-length buffer to reduce length leakage.
    timingSafeEqual(bufA, bufA);
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

/** Verify an HMAC-SHA256 hex signature in constant time. */
export function verifyHmacSha256Hex(secret: string, payload: string, signature: string): boolean {
  return safeEqual(hmacSha256Hex(secret, payload), signature.toLowerCase());
}

/** URL-safe random token for callback path hardening, nonces, API keys. */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export const newUuid = (): string => randomUUID();
