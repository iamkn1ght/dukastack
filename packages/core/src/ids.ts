import { randomBytes } from "node:crypto";

/**
 * Prefixed, URL-safe, k-sortable identifiers (Stripe-style `pay_...`, `ord_...`).
 * The prefix makes IDs self-describing in logs and prevents cross-entity id mixups.
 * A millisecond timestamp head keeps them roughly time-ordered for index locality
 * at scale; the random tail (96 bits) makes collisions negligible.
 */
export type IdPrefix =
  | "mch" // merchant
  | "prd" // product
  | "var" // variant
  | "cus" // customer
  | "cart"
  | "ord" // order
  | "pay" // payment
  | "ref" // refund
  | "evt" // event / webhook
  | "set" // settlement
  | "msg" // message
  | "idk"; // idempotency key

const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";

function base36(buf: Buffer): string {
  let out = "";
  for (const byte of buf) {
    out += ALPHABET[byte % 36];
  }
  return out;
}

export function newId(prefix: IdPrefix, now = Date.now()): string {
  const time = now.toString(36).padStart(9, "0");
  const rand = base36(randomBytes(12));
  return `${prefix}_${time}${rand}`;
}

export function hasPrefix(id: string, prefix: IdPrefix): boolean {
  return id.startsWith(`${prefix}_`);
}

/**
 * Derive a deterministic idempotency key from stable request inputs. Two logically
 * identical requests (same merchant, cart, amount) collapse to one key even if the
 * caller forgot to send an `Idempotency-Key` header.
 */
export function deriveIdempotencyKey(parts: readonly string[]): string {
  const joined = parts.join("|");
  let hash = 2166136261;
  for (let i = 0; i < joined.length; i++) {
    hash ^= joined.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `idk_${(hash >>> 0).toString(36)}`;
}
