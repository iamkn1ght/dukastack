import type { Money } from "@dukastack/core";

/** Human-facing money, e.g. `KES 1,500` / `KES 1,500.50`. */
export function formatMoney(money: Money): string {
  const major = money.toMajorNumber();
  const formatted = new Intl.NumberFormat("en-KE", {
    minimumFractionDigits: 0,
    maximumFractionDigits: money.exponent,
  }).format(major);
  return `${money.currency} ${formatted}`;
}

/** Wire representation of money in API responses — exact + display together. */
export function serializeMoney(money: Money): {
  minorUnits: string;
  currency: string;
  major: number;
  display: string;
} {
  return {
    minorUnits: money.minorUnits.toString(),
    currency: money.currency,
    major: money.toMajorNumber(),
    display: formatMoney(money),
  };
}
