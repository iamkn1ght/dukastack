import type { Currency } from "@dukastack/core";
import type { Payment } from "@dukastack/payments";
import type {
  Discrepancy,
  MatchedSettlement,
  ReconciliationReport,
  SettlementRecord,
} from "./types.js";

const SETTLED_STATUSES: ReadonlySet<Payment["status"]> = new Set([
  "paid",
  "partially_refunded",
  "refunded",
]);

/**
 * Reconcile our payment records against a provider settlement statement (REC-1).
 * Every settled payment must map to exactly one settlement of the right amount;
 * anything else is a discrepancy a human is alerted to. This is what lets a
 * finance person tie every shilling on the M-Pesa statement to an order.
 */
export function reconcile(
  currency: Currency,
  payments: readonly Payment[],
  settlements: readonly SettlementRecord[],
): ReconciliationReport {
  const matched: MatchedSettlement[] = [];
  const discrepancies: Discrepancy[] = [];

  // Index settlements by provider tx id and detect duplicates.
  const settlementByTx = new Map<string, SettlementRecord>();
  const seenTx = new Set<string>();
  for (const s of settlements) {
    if (seenTx.has(s.providerTransactionId)) {
      discrepancies.push({
        type: "duplicate_settlement",
        detail: "Provider transaction id settled more than once",
        providerTransactionId: s.providerTransactionId,
        actual: s.amount,
      });
      continue;
    }
    seenTx.add(s.providerTransactionId);
    settlementByTx.set(s.providerTransactionId, s);
  }

  const matchedTxIds = new Set<string>();

  for (const payment of payments) {
    if (!SETTLED_STATUSES.has(payment.status)) continue;
    const txId = payment.providerTransactionId;
    if (!txId) {
      discrepancies.push({
        type: "missing_settlement",
        detail: "Settled payment has no provider transaction id",
        paymentId: payment.id,
        orderId: payment.orderId,
        expected: payment.amount,
      });
      continue;
    }
    const settlement = settlementByTx.get(txId);
    if (!settlement) {
      discrepancies.push({
        type: "missing_settlement",
        detail: "No settlement found for a settled payment",
        paymentId: payment.id,
        orderId: payment.orderId,
        providerTransactionId: txId,
        expected: payment.amount,
      });
      continue;
    }
    matchedTxIds.add(txId);
    if (!settlement.amount.equals(payment.amount)) {
      discrepancies.push({
        type: "amount_mismatch",
        detail: "Settled amount does not match the payment amount",
        paymentId: payment.id,
        orderId: payment.orderId,
        providerTransactionId: txId,
        expected: payment.amount,
        actual: settlement.amount,
      });
      continue;
    }
    matched.push({
      paymentId: payment.id,
      orderId: payment.orderId,
      providerTransactionId: txId,
      amount: payment.amount,
    });
  }

  // Money on the statement with no matching payment = orphan settlement.
  for (const s of settlementByTx.values()) {
    if (!matchedTxIds.has(s.providerTransactionId)) {
      discrepancies.push({
        type: "unmatched_settlement",
        detail: "Settlement has no matching settled payment",
        providerTransactionId: s.providerTransactionId,
        actual: s.amount,
      });
    }
  }

  return {
    currency,
    matched,
    discrepancies,
    matchedCount: matched.length,
    discrepancyCount: discrepancies.length,
    balanced: discrepancies.length === 0,
  };
}
