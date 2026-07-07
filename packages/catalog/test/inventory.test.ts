import { describe, it, expect } from "vitest";
import { availableToSell, reserve, commit, release } from "../src/index.js";
import type { InventoryItem } from "../src/index.js";

const item = (over: Partial<InventoryItem> = {}): InventoryItem => ({
  variantId: "var_1",
  onHand: 10,
  reserved: 0,
  policy: "deny",
  ...over,
});

describe("inventory transitions (oversell prevention, CAT-4)", () => {
  it("computes available as onHand - reserved", () => {
    expect(availableToSell(item({ onHand: 10, reserved: 3 }))).toBe(7);
  });

  it("reserves within available stock", () => {
    const r = reserve(item({ onHand: 5 }), 3);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.reserved).toBe(3);
  });

  it("refuses to oversell under a deny policy", () => {
    const r = reserve(item({ onHand: 2, policy: "deny" }), 3);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe("INSUFFICIENT_STOCK");
  });

  it("allows backorder under a continue policy", () => {
    const r = reserve(item({ onHand: 2, policy: "continue" }), 5);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.reserved).toBe(5);
  });

  it("rejects non-positive quantities", () => {
    expect(reserve(item(), 0).ok).toBe(false);
    expect(reserve(item(), -1).ok).toBe(false);
    expect(reserve(item(), 1.5).ok).toBe(false);
  });

  it("commit decrements onHand and reserved together", () => {
    const held = reserve(item({ onHand: 10 }), 4);
    expect(held.ok).toBe(true);
    if (!held.ok) return;
    const committed = commit(held.value, 4);
    expect(committed.onHand).toBe(6);
    expect(committed.reserved).toBe(0);
  });

  it("release returns held units to available without touching onHand", () => {
    const held = reserve(item({ onHand: 10 }), 4);
    if (!held.ok) return;
    const released = release(held.value, 4);
    expect(released.onHand).toBe(10);
    expect(released.reserved).toBe(0);
    expect(availableToSell(released)).toBe(10);
  });

  it("two sequential reservations cannot both take the last unit", () => {
    let current = item({ onHand: 1, policy: "deny" });
    const first = reserve(current, 1);
    expect(first.ok).toBe(true);
    if (first.ok) current = first.value;
    const second = reserve(current, 1);
    expect(second.ok).toBe(false); // the second checkout is correctly denied
  });
});
