import type { Money, Msisdn } from "@dukastack/core";

export type ProviderName = "mpesa" | "paystack";

/**
 * Payment lifecycle. `processing` is the STK-push-in-flight state; a callback
 * (or a timeout sweep) MUST resolve it to `paid` or `failed` — a payment can
 * never be orphaned in `processing`.
 */
export type PaymentStatus =
  | "pending"
  | "processing"
  | "paid"
  | "failed"
  | "partially_refunded"
  | "refunded";

export type RefundStatus = "pending" | "processing" | "succeeded" | "failed";

export interface Refund {
  readonly id: string;
  readonly paymentId: string;
  readonly amount: Money;
  readonly reason?: string;
  readonly status: RefundStatus;
  readonly providerRef?: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface PaymentAttempt {
  readonly attempt: number;
  readonly providerRef?: string;
  readonly at: Date;
  readonly outcome: "initiated" | "succeeded" | "failed";
  readonly resultCode?: string;
  readonly resultDesc?: string;
}

/**
 * The Payment aggregate. Immutable snapshots — every transition returns a new
 * value so history is easy to reason about and audit.
 */
export interface Payment {
  readonly id: string;
  readonly orderId: string;
  readonly merchantId: string;
  readonly provider: ProviderName;
  readonly amount: Money;
  readonly status: PaymentStatus;
  readonly idempotencyKey: string;
  /** Provider-side identifier (Daraja CheckoutRequestID / Paystack reference). */
  readonly providerRef?: string;
  /** Confirmed provider transaction id (Daraja MpesaReceiptNumber). */
  readonly providerTransactionId?: string;
  readonly customerMsisdn?: Msisdn;
  readonly attempts: readonly PaymentAttempt[];
  readonly refunds: readonly Refund[];
  readonly metadata: Readonly<Record<string, string>>;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/** Normalized instruction handed to a provider to begin collection. */
export interface PaymentIntent {
  readonly paymentId: string;
  readonly orderId: string;
  readonly amount: Money;
  readonly reference: string;
  readonly description: string;
  readonly customerMsisdn?: Msisdn;
  readonly customerEmail?: string;
  readonly metadata?: Readonly<Record<string, string>>;
}

export interface InitiateResult {
  readonly providerRef: string;
  readonly outcome: "processing" | "failed";
  readonly message?: string;
  readonly raw?: unknown;
}

/** Provider-agnostic view of an inbound callback after normalization. */
export interface CallbackEvent {
  readonly providerRef: string;
  readonly outcome: "success" | "failed";
  readonly amount?: Money;
  readonly providerTransactionId?: string;
  readonly resultCode?: string;
  readonly resultDesc?: string;
  /** Stable id used for replay protection (event id / receipt / checkout id). */
  readonly dedupeKey: string;
  readonly raw: unknown;
}

export interface RefundRequest {
  readonly payment: Payment;
  readonly amount: Money;
  readonly reason?: string;
  readonly destinationMsisdn?: Msisdn;
}

export interface RefundResult {
  readonly providerRef: string;
  readonly outcome: "processing" | "succeeded" | "failed";
  readonly message?: string;
  readonly raw?: unknown;
}
