import { Money, type Currency } from "@dukastack/core";
import { totalRefunded, type Payment } from "@dukastack/payments";
import type { FeeRecord, FinancialSummary } from "./types.js";

/**
 * Roll payments + metered fees into a merchant-facing daily summary (REC-2).
 * Filtered to a single settlement currency; callers summarize per currency.
 */
export function summarize(
  currency: Currency,
  payments: readonly Payment[],
  fees: readonly FeeRecord[] = [],
): FinancialSummary {
  const zero = Money.zero(currency);
  const inCurrency = payments.filter((p) => p.amount.currency === currency);

  let grossSales = zero;
  let pending = zero;
  let refunded = zero;
  let settledCount = 0;
  let pendingCount = 0;
  let failedCount = 0;

  for (const p of inCurrency) {
    switch (p.status) {
      case "paid":
      case "partially_refunded":
      case "refunded":
        grossSales = grossSales.add(p.amount);
        refunded = refunded.add(totalRefunded(p));
        settledCount += 1;
        break;
      case "pending":
      case "processing":
        pending = pending.add(p.amount);
        pendingCount += 1;
        break;
      case "failed":
        failedCount += 1;
        break;
    }
  }

  const netSales = grossSales.subtract(refunded);
  const feeTotal = fees
    .filter((f) => f.currency === currency)
    .reduce((sum, f) => sum.add(f.fee), zero);
  const payout = netSales.subtract(feeTotal);

  return {
    currency,
    grossSales,
    pending,
    refunded,
    netSales,
    fees: feeTotal,
    payout,
    settledCount,
    pendingCount,
    failedCount,
  };
}
