import {
  ConflictError,
  Money,
  ValidationError,
  err,
  newId,
  ok,
  type Clock,
  type DomainError,
  type Msisdn,
  type Result,
} from "@dukastack/core";
import { transition } from "./state-machine.js";
import type { Payment, PaymentAttempt, ProviderName, Refund } from "./types.js";

export interface CreatePaymentParams {
  readonly orderId: string;
  readonly merchantId: string;
  readonly provider: ProviderName;
  readonly amount: Money;
  readonly idempotencyKey: string;
  readonly customerMsisdn?: Msisdn;
  readonly metadata?: Readonly<Record<string, string>>;
}

export function createPayment(params: CreatePaymentParams, clock: Clock): Payment {
  const now = clock.now();
  return {
    id: newId("pay", clock.nowMs()),
    orderId: params.orderId,
    merchantId: params.merchantId,
    provider: params.provider,
    amount: params.amount,
    status: "pending",
    idempotencyKey: params.idempotencyKey,
    attempts: [],
    refunds: [],
    metadata: params.metadata ?? {},
    createdAt: now,
    updatedAt: now,
    ...(params.customerMsisdn !== undefined ? { customerMsisdn: params.customerMsisdn } : {}),
  };
}

function withAttempt(payment: Payment, attempt: PaymentAttempt): PaymentAttempt[] {
  return [...payment.attempts, attempt];
}

/** Record an STK push having been sent — moves pending/processing -> processing. */
export function markProcessing(
  payment: Payment,
  providerRef: string,
  clock: Clock,
): Result<Payment, DomainError> {
  const next = transition(payment.status, "processing");
  if (!next.ok) return next;
  const attemptNo = payment.attempts.length + 1;
  return ok({
    ...payment,
    status: "processing",
    providerRef,
    attempts: withAttempt(payment, {
      attempt: attemptNo,
      providerRef,
      at: clock.now(),
      outcome: "initiated",
    }),
    updatedAt: clock.now(),
  });
}

export interface SettleParams {
  readonly providerTransactionId?: string;
  readonly resultCode?: string;
  readonly resultDesc?: string;
}

export function markPaid(
  payment: Payment,
  params: SettleParams,
  clock: Clock,
): Result<Payment, DomainError> {
  const next = transition(payment.status, "paid");
  if (!next.ok) return next;
  return ok({
    ...payment,
    status: "paid",
    attempts: withAttempt(payment, {
      attempt: payment.attempts.length + 1,
      at: clock.now(),
      outcome: "succeeded",
      ...(params.resultCode !== undefined ? { resultCode: params.resultCode } : {}),
      ...(params.resultDesc !== undefined ? { resultDesc: params.resultDesc } : {}),
      ...(payment.providerRef !== undefined ? { providerRef: payment.providerRef } : {}),
    }),
    updatedAt: clock.now(),
    ...(params.providerTransactionId !== undefined
      ? { providerTransactionId: params.providerTransactionId }
      : {}),
  });
}

export function markFailed(
  payment: Payment,
  params: SettleParams,
  clock: Clock,
): Result<Payment, DomainError> {
  const next = transition(payment.status, "failed");
  if (!next.ok) return next;
  return ok({
    ...payment,
    status: "failed",
    attempts: withAttempt(payment, {
      attempt: payment.attempts.length + 1,
      at: clock.now(),
      outcome: "failed",
      ...(params.resultCode !== undefined ? { resultCode: params.resultCode } : {}),
      ...(params.resultDesc !== undefined ? { resultDesc: params.resultDesc } : {}),
    }),
    updatedAt: clock.now(),
  });
}

export function totalRefunded(payment: Payment): Money {
  return payment.refunds
    .filter((r) => r.status === "succeeded")
    .reduce((sum, r) => sum.add(r.amount), Money.zero(payment.amount.currency));
}

export function refundableRemaining(payment: Payment): Money {
  return payment.amount.subtract(totalRefunded(payment));
}

/**
 * Apply a succeeded refund, recomputing status. Enforces the invariant that
 * cumulative refunds never exceed the captured amount (partial-refund safety, PAY-5).
 */
export function applyRefund(
  payment: Payment,
  refund: Refund,
  clock: Clock,
): Result<Payment, DomainError> {
  if (payment.status !== "paid" && payment.status !== "partially_refunded") {
    return err(
      new ConflictError("Only a settled payment can be refunded", { status: payment.status }),
    );
  }
  if (!refund.amount.isPositive) {
    return err(new ValidationError("Refund amount must be positive"));
  }
  const prospective = totalRefunded(payment).add(refund.amount);
  if (prospective.compare(payment.amount) > 0) {
    return err(
      new ValidationError("Refund exceeds refundable amount", {
        requested: refund.amount.toString(),
        remaining: refundableRemaining(payment).toString(),
      }),
    );
  }
  const fullyRefunded = prospective.equals(payment.amount);
  const targetStatus = fullyRefunded ? "refunded" : "partially_refunded";
  const next = transition(payment.status, targetStatus);
  if (!next.ok) return next;

  return ok({
    ...payment,
    status: targetStatus,
    refunds: [...payment.refunds, refund],
    updatedAt: clock.now(),
  });
}
