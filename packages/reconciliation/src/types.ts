import type { Currency, Money } from "@dukastack/core";

/**
 * A row from a provider settlement statement (M-Pesa reconciliation report / a
 * Daraja C2B confirmation / a Paystack settlement). This is the "bank truth" we
 * match our payment records against.
 */
export interface SettlementRecord {
  readonly providerTransactionId: string;
  readonly amount: Money;
  readonly occurredAt: Date;
  readonly reference?: string;
  readonly raw?: unknown;
}

export type DiscrepancyType =
  | "missing_settlement" // we think it's paid, no money on the statement
  | "unmatched_settlement" // money on the statement, no matching payment
  | "amount_mismatch" // paid amount ≠ settled amount
  | "duplicate_settlement"; // same provider tx id settled more than once

export interface Discrepancy {
  readonly type: DiscrepancyType;
  readonly detail: string;
  readonly paymentId?: string;
  readonly orderId?: string;
  readonly providerTransactionId?: string;
  readonly expected?: Money;
  readonly actual?: Money;
}

export interface MatchedSettlement {
  readonly paymentId: string;
  readonly orderId: string;
  readonly providerTransactionId: string;
  readonly amount: Money;
}

export interface ReconciliationReport {
  readonly currency: Currency;
  readonly matched: readonly MatchedSettlement[];
  readonly discrepancies: readonly Discrepancy[];
  readonly matchedCount: number;
  readonly discrepancyCount: number;
  readonly balanced: boolean;
}

/** A metered take-rate line (REC-3). Ships at 0 bps in MVP but is always recorded. */
export interface FeeRecord {
  readonly paymentId: string;
  readonly orderId: string;
  readonly merchantId: string;
  readonly currency: Currency;
  readonly gross: Money;
  readonly feeBps: number;
  readonly fee: Money;
  readonly net: Money;
  readonly computedAt: Date;
}

/** Merchant-facing financial visibility (REC-2). */
export interface FinancialSummary {
  readonly currency: Currency;
  readonly grossSales: Money;
  readonly pending: Money;
  readonly refunded: Money;
  readonly netSales: Money;
  readonly fees: Money;
  readonly payout: Money;
  readonly settledCount: number;
  readonly pendingCount: number;
  readonly failedCount: number;
}
