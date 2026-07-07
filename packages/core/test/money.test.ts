import { describe, it, expect } from "vitest";
import { Money, ValidationError } from "../src/index.js";

describe("Money", () => {
  it("constructs from major units without float drift", () => {
    expect(Money.of(150, "KES").minorUnits).toBe(15000n);
    expect(Money.of(0.1, "KES").add(Money.of(0.2, "KES")).minorUnits).toBe(30n); // 0.1+0.2 clean
    expect(Money.of(19.99, "USD").minorUnits).toBe(1999n);
  });

  it("respects per-currency minor-unit exponents", () => {
    expect(Money.of(1000, "UGX").minorUnits).toBe(1000n); // 0 exponent
    expect(Money.of(1000, "KES").minorUnits).toBe(100000n); // 2 exponent
  });

  it("adds and subtracts within a currency", () => {
    const total = Money.of(100, "KES").add(Money.of(50, "KES")).subtract(Money.of(30, "KES"));
    expect(total.equals(Money.of(120, "KES"))).toBe(true);
  });

  it("refuses cross-currency arithmetic", () => {
    expect(() => Money.of(1, "KES").add(Money.of(1, "USD"))).toThrow(ValidationError);
  });

  it("multiplies only by integer quantities", () => {
    expect(Money.of(250, "KES").multiply(3).equals(Money.of(750, "KES"))).toBe(true);
    expect(() => Money.of(250, "KES").multiply(1.5)).toThrow(ValidationError);
  });

  describe("percentageBps (take-rate metering)", () => {
    it("returns exactly zero at 0 bps", () => {
      expect(Money.of(10_000, "KES").percentageBps(0).isZero).toBe(true);
    });

    it("computes basis points with half-up rounding", () => {
      // 150 bps of KES 1,000.00 = KES 15.00
      expect(Money.of(1000, "KES").percentageBps(150).equals(Money.of(15, "KES"))).toBe(true);
      // 125 bps of KES 100.00 = 1.25 -> 125 minor units
      expect(Money.of(100, "KES").percentageBps(125).minorUnits).toBe(125n);
    });

    it("rejects negative or fractional bps", () => {
      expect(() => Money.of(100, "KES").percentageBps(-1)).toThrow(ValidationError);
      expect(() => Money.of(100, "KES").percentageBps(1.5)).toThrow(ValidationError);
    });
  });

  it("compares and orders", () => {
    expect(Money.of(10, "KES").compare(Money.of(20, "KES"))).toBe(-1);
    expect(Money.of(20, "KES").gte(Money.of(20, "KES"))).toBe(true);
    expect(Money.of(19, "KES").lte(Money.of(20, "KES"))).toBe(true);
  });

  it("renders whole units for Daraja STK", () => {
    expect(Money.of(1500, "KES").toWholeUnitString()).toBe("1500");
    expect(Money.of(1500.75, "KES").toWholeUnitString()).toBe("1500");
  });

  it("round-trips through JSON preserving exact value", () => {
    const original = Money.of(123456.78, "KES");
    const restored = Money.fromJSON(JSON.parse(JSON.stringify(original)));
    expect(restored.equals(original)).toBe(true);
  });

  it("formats for display", () => {
    expect(Money.of(1500, "KES").toString()).toBe("KES 1500.00");
    expect(Money.of(1500, "UGX").toString()).toBe("UGX 1500");
  });
});
