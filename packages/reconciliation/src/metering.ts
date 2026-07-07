import { systemClock, type Clock } from "@dukastack/core";
import type { Payment } from "@dukastack/payments";
import type { FeeRecord } from "./types.js";

/**
 * Take-rate metering (REC-3). Computes the thin basis-point fee on a settled
 * payment and the merchant's net. Crucially this runs from day one even at
 * `bps = 0` — so the moment pricing turns on (Phase 1, FEE-1) the plumbing,
 * reporting and history already exist and nothing else has to change.
 */
export function meterTakeRate(
  payment: Payment,
  feeBps: number,
  clock: Clock = systemClock,
): FeeRecord {
  const gross = payment.amount;
  const fee = gross.percentageBps(feeBps);
  const net = gross.subtract(fee);
  return {
    paymentId: payment.id,
    orderId: payment.orderId,
    merchantId: payment.merchantId,
    currency: gross.currency,
    gross,
    feeBps,
    fee,
    net,
    computedAt: clock.now(),
  };
}

/**
 * The savings pitch made legible (Phase 1, FEE-3): what the merchant would have
 * paid an aggregator vs what Dukastack's native rail costs, on the same gross.
 */
export function feeSavingsVsAggregator(
  gross: Payment["amount"],
  dukastackBps: number,
  aggregatorBps: number,
): { dukastackFee: Payment["amount"]; aggregatorFee: Payment["amount"]; saved: Payment["amount"] } {
  const dukastackFee = gross.percentageBps(dukastackBps);
  const aggregatorFee = gross.percentageBps(aggregatorBps);
  return { dukastackFee, aggregatorFee, saved: aggregatorFee.subtract(dukastackFee) };
}
