import { InsufficientStockError, err, ok, type DomainError, type Result } from "@dukastack/core";
import type { InventoryItem } from "./types.js";

/** Available-to-sell = on hand minus what's already held by open reservations. */
export function availableToSell(item: InventoryItem): number {
  return item.onHand - item.reserved;
}

/**
 * Pure reservation transition — the single source of truth for oversell rules
 * (CAT-4). Kept pure so it is trivially testable and can be executed either
 * in-process (memory store) or transcribed to an atomic SQL predicate in Postgres:
 *
 *   UPDATE inventory SET reserved = reserved + $qty
 *   WHERE variant_id = $id AND (policy = 'continue' OR on_hand - reserved >= $qty)
 *   RETURNING *;
 */
export function reserve(item: InventoryItem, quantity: number): Result<InventoryItem, DomainError> {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    return err(new InsufficientStockError(item.variantId, quantity, availableToSell(item)));
  }
  if (item.policy === "deny" && availableToSell(item) < quantity) {
    return err(new InsufficientStockError(item.variantId, quantity, availableToSell(item)));
  }
  return ok({ ...item, reserved: item.reserved + quantity });
}

/** Commit a held reservation: goods leave the warehouse (onHand and reserved drop). */
export function commit(item: InventoryItem, quantity: number): InventoryItem {
  const q = Math.min(quantity, item.reserved);
  return { ...item, onHand: item.onHand - q, reserved: item.reserved - q };
}

/** Release a held reservation back to available (payment failed or cart expired). */
export function release(item: InventoryItem, quantity: number): InventoryItem {
  const q = Math.min(quantity, item.reserved);
  return { ...item, reserved: item.reserved - q };
}
