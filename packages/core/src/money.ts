import { ValidationError } from "./errors.js";

/**
 * ISO-4217 currencies Dukastack settles in today. M-Pesa is KES-native; the type
 * is deliberately narrow so a mismatched-currency operation is a compile error,
 * not a runtime surprise.
 */
export type Currency = "KES" | "USD" | "TZS" | "UGX" | "RWF";

const MINOR_UNIT_EXPONENT: Record<Currency, number> = {
  KES: 2,
  USD: 2,
  TZS: 2,
  UGX: 0,
  RWF: 0,
};

/**
 * Money as an immutable value object holding an integer count of **minor units**
 * (e.g. cents) in a `bigint`. Never floats — float arithmetic on money is a
 * class of production bug we refuse to ship. `bigint` also removes any overflow
 * ceiling as GMV scales.
 */
export class Money {
  private constructor(
    readonly minorUnits: bigint,
    readonly currency: Currency,
  ) {}

  static ofMinor(minorUnits: bigint | number, currency: Currency): Money {
    const value = typeof minorUnits === "number" ? BigInt(Math.trunc(minorUnits)) : minorUnits;
    if (typeof minorUnits === "number" && !Number.isInteger(minorUnits)) {
      throw new ValidationError("Minor units must be an integer", { minorUnits });
    }
    return new Money(value, currency);
  }

  /** Build from a major-unit amount (e.g. `Money.of(150, "KES")` = KES 150.00). */
  static of(major: number, currency: Currency): Money {
    if (!Number.isFinite(major)) {
      throw new ValidationError("Amount must be a finite number", { major });
    }
    const exponent = MINOR_UNIT_EXPONENT[currency];
    const factor = 10 ** exponent;
    // Round half-away-from-zero at the minor unit to avoid float drift.
    const scaled = Math.round(major * factor);
    return new Money(BigInt(scaled), currency);
  }

  static zero(currency: Currency): Money {
    return new Money(0n, currency);
  }

  get exponent(): number {
    return MINOR_UNIT_EXPONENT[this.currency];
  }

  get isZero(): boolean {
    return this.minorUnits === 0n;
  }

  get isPositive(): boolean {
    return this.minorUnits > 0n;
  }

  get isNegative(): boolean {
    return this.minorUnits < 0n;
  }

  private assertSameCurrency(other: Money): void {
    if (other.currency !== this.currency) {
      throw new ValidationError("Cannot operate on mismatched currencies", {
        left: this.currency,
        right: other.currency,
      });
    }
  }

  add(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(this.minorUnits + other.minorUnits, this.currency);
  }

  subtract(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(this.minorUnits - other.minorUnits, this.currency);
  }

  multiply(factor: number): Money {
    if (!Number.isInteger(factor)) {
      throw new ValidationError("Money can only be multiplied by an integer quantity", { factor });
    }
    return new Money(this.minorUnits * BigInt(factor), this.currency);
  }

  /**
   * A fee expressed in basis points (1 bp = 0.01%), rounded half-up to the minor
   * unit. Used by take-rate metering (REC-3). `bps=0` yields exactly zero.
   */
  percentageBps(bps: number): Money {
    if (!Number.isInteger(bps) || bps < 0) {
      throw new ValidationError("Basis points must be a non-negative integer", { bps });
    }
    const numerator = this.minorUnits * BigInt(bps);
    const denominator = 10_000n;
    // Round half-up on the absolute value, then restore sign.
    const sign = numerator < 0n ? -1n : 1n;
    const abs = numerator < 0n ? -numerator : numerator;
    const rounded = (abs + denominator / 2n) / denominator;
    return new Money(sign * rounded, this.currency);
  }

  compare(other: Money): -1 | 0 | 1 {
    this.assertSameCurrency(other);
    if (this.minorUnits < other.minorUnits) return -1;
    if (this.minorUnits > other.minorUnits) return 1;
    return 0;
  }

  equals(other: Money): boolean {
    return this.currency === other.currency && this.minorUnits === other.minorUnits;
  }

  gte(other: Money): boolean {
    return this.compare(other) >= 0;
  }

  lte(other: Money): boolean {
    return this.compare(other) <= 0;
  }

  /** Major-unit number for display only — never feed this back into arithmetic. */
  toMajorNumber(): number {
    return Number(this.minorUnits) / 10 ** this.exponent;
  }

  /** Whole-unit integer amount Daraja expects for STK push (KES has no cents on-rail). */
  toWholeUnitString(): string {
    const factor = 10n ** BigInt(this.exponent);
    return (this.minorUnits / factor).toString();
  }

  toString(): string {
    return `${this.currency} ${this.toMajorNumber().toFixed(this.exponent)}`;
  }

  toJSON(): { minorUnits: string; currency: Currency } {
    return { minorUnits: this.minorUnits.toString(), currency: this.currency };
  }

  static fromJSON(json: { minorUnits: string; currency: Currency }): Money {
    return new Money(BigInt(json.minorUnits), json.currency);
  }
}
