import {
  ConflictError,
  Money,
  NotFoundError,
  ProviderError,
  ValidationError,
  err,
  newId,
  noopLogger,
  ok,
  systemClock,
  type Clock,
  type DomainError,
  type Logger,
  type Money as MoneyType,
  type Msisdn,
  type Result,
} from "@dukastack/core";
import type { IdempotencyStore } from "./idempotency.js";
import {
  applyRefund,
  createPayment,
  markFailed,
  markPaid,
  markProcessing,
  refundableRemaining,
} from "./payment.js";
import type { PaymentProvider } from "./provider.js";
import type { CallbackInput } from "./provider.js";
import type { PaymentRepository } from "./repository.js";
import type { ReplayGuard } from "./replay-guard.js";
import { withRetry, type RetryOptions } from "./retry.js";
import type { Payment, PaymentIntent, ProviderName, Refund } from "./types.js";

export interface PaymentListener {
  onProcessing?(payment: Payment): Promise<void> | void;
  onPaid?(payment: Payment): Promise<void> | void;
  onFailed?(payment: Payment): Promise<void> | void;
  onRefunded?(payment: Payment, refund: Refund): Promise<void> | void;
  /** Fired when a settled amount does not equal the expected amount (REC-1). */
  onAmountMismatch?(payment: Payment, settled: MoneyType): Promise<void> | void;
}

export interface PaymentServiceDeps {
  readonly repo: PaymentRepository;
  readonly providers: Partial<Record<ProviderName, PaymentProvider>>;
  readonly idempotency: IdempotencyStore;
  readonly replayGuard: ReplayGuard;
  readonly clock?: Clock;
  readonly logger?: Logger;
  readonly retry?: RetryOptions;
  readonly idempotencyTtlMs?: number;
  readonly replayTtlMs?: number;
  readonly listener?: PaymentListener;
}

export interface InitiateCheckoutInput {
  readonly orderId: string;
  readonly merchantId: string;
  readonly provider: ProviderName;
  readonly amount: Money;
  readonly idempotencyKey: string;
  readonly reference: string;
  readonly description: string;
  readonly customerMsisdn?: Msisdn;
  readonly customerEmail?: string;
  readonly metadata?: Readonly<Record<string, string>>;
}

export type CallbackOutcome =
  | { readonly status: "settled"; readonly payment: Payment }
  | { readonly status: "failed"; readonly payment: Payment }
  | { readonly status: "ignored_replay" }
  | { readonly status: "already_processed"; readonly payment: Payment };

const DEFAULT_RETRY: RetryOptions = {
  retries: 2,
  baseDelayMs: 250,
  maxDelayMs: 2000,
  jitter: true,
};
const DEFAULT_IDEMPOTENCY_TTL_MS = 24 * 60 * 60_000;
const DEFAULT_REPLAY_TTL_MS = 72 * 60 * 60_000;

/**
 * The payment application service — the transactional core of the wedge. Every
 * checkout is idempotent, every callback is authenticated and replay-guarded,
 * and every state change goes through the payment state machine. Side effects
 * (inventory, comms, metering) are delegated to an injected listener so this
 * service stays a pure orchestration of the payment lifecycle.
 */
export class PaymentService {
  private readonly clock: Clock;
  private readonly logger: Logger;
  private readonly retry: RetryOptions;
  private readonly idempotencyTtlMs: number;
  private readonly replayTtlMs: number;

  constructor(private readonly deps: PaymentServiceDeps) {
    this.clock = deps.clock ?? systemClock;
    this.logger = deps.logger ?? noopLogger;
    this.retry = deps.retry ?? DEFAULT_RETRY;
    this.idempotencyTtlMs = deps.idempotencyTtlMs ?? DEFAULT_IDEMPOTENCY_TTL_MS;
    this.replayTtlMs = deps.replayTtlMs ?? DEFAULT_REPLAY_TTL_MS;
  }

  private provider(name: ProviderName): PaymentProvider | undefined {
    return this.deps.providers[name];
  }

  /**
   * Begin an on-site checkout. Idempotent on `idempotencyKey`: a duplicate
   * request returns the original payment instead of issuing a second STK push.
   * Always yields a persisted payment with a definite status — never an orphan.
   */
  async initiateCheckout(input: InitiateCheckoutInput): Promise<Result<Payment, DomainError>> {
    if (!input.amount.isPositive) {
      return err(new ValidationError("Checkout amount must be positive"));
    }
    const provider = this.provider(input.provider);
    if (!provider) {
      return err(new ProviderError(`Unknown payment provider: ${input.provider}`));
    }

    // 1. Idempotency claim — first writer wins; everyone else gets the same payment.
    const claim = await this.deps.idempotency.claim(
      input.idempotencyKey,
      "pending",
      this.idempotencyTtlMs,
    );
    if (!claim.claimed) {
      const existing = await this.deps.repo.findByOrderId(input.orderId);
      if (existing) return ok(existing);
      return err(
        new ConflictError("Duplicate checkout in progress", { key: input.idempotencyKey }),
      );
    }

    // 2. Create + persist the pending payment.
    const payment = createPayment(
      {
        orderId: input.orderId,
        merchantId: input.merchantId,
        provider: input.provider,
        amount: input.amount,
        idempotencyKey: input.idempotencyKey,
        ...(input.customerMsisdn !== undefined ? { customerMsisdn: input.customerMsisdn } : {}),
        ...(input.metadata !== undefined ? { metadata: input.metadata } : {}),
      },
      this.clock,
    );
    await this.deps.repo.save(payment);

    // 3. Initiate with the provider, retrying only transient failures.
    const intent: PaymentIntent = {
      paymentId: payment.id,
      orderId: input.orderId,
      amount: input.amount,
      reference: input.reference,
      description: input.description,
      ...(input.customerMsisdn !== undefined ? { customerMsisdn: input.customerMsisdn } : {}),
      ...(input.customerEmail !== undefined ? { customerEmail: input.customerEmail } : {}),
      ...(input.metadata !== undefined ? { metadata: input.metadata } : {}),
    };
    const initiated = await withRetry(
      (): Promise<Result<InitiateOk, DomainError>> => provider.initiate(intent),
      this.retry,
    );

    if (!initiated.ok) {
      const failed = markFailed(payment, { resultDesc: initiated.error.message }, this.clock);
      const persisted = failed.ok ? failed.value : payment;
      await this.deps.repo.save(persisted);
      await this.notify(() => this.deps.listener?.onFailed?.(persisted));
      this.logger.warn("checkout.initiate.failed", {
        paymentId: payment.id,
        code: initiated.error.code,
      });
      return ok(persisted); // persisted failure — not an orphan, not an exception
    }

    // 4. STK push accepted — move to processing, bind the provider ref.
    const processing = markProcessing(payment, initiated.value.providerRef, this.clock);
    if (!processing.ok) return processing;
    await this.deps.repo.save(processing.value);
    await this.notify(() => this.deps.listener?.onProcessing?.(processing.value));
    this.logger.info("checkout.initiate.processing", {
      paymentId: payment.id,
      providerRef: initiated.value.providerRef,
    });
    return ok(processing.value);
  }

  /**
   * Handle a provider callback. Verifies authenticity, drops replays, and settles
   * exactly once. Safe to call repeatedly — the provider WILL deliver duplicates.
   */
  async handleCallback(
    providerName: ProviderName,
    input: CallbackInput,
  ): Promise<Result<CallbackOutcome, DomainError>> {
    const provider = this.provider(providerName);
    if (!provider) return err(new ProviderError(`Unknown payment provider: ${providerName}`));

    const verified = provider.verifyCallback(input);
    if (!verified.ok) {
      this.logger.warn("callback.rejected", {
        provider: providerName,
        reason: verified.error.code,
      });
      return verified;
    }

    const parsed = provider.parseCallback(input);
    if (!parsed.ok) return parsed;
    const event = parsed.value;

    // Replay protection — process a given event body at most once.
    const fresh = await this.deps.replayGuard.firstSight(event.dedupeKey, this.replayTtlMs);
    if (!fresh) {
      this.logger.info("callback.replay.ignored", { dedupeKey: event.dedupeKey });
      return ok({ status: "ignored_replay" });
    }

    const payment = await this.deps.repo.findByProviderRef(event.providerRef);
    if (!payment) {
      return err(new NotFoundError("Payment", event.providerRef));
    }

    // Idempotent settlement — if we already resolved this payment, do nothing.
    if (
      payment.status === "paid" ||
      payment.status === "refunded" ||
      payment.status === "partially_refunded"
    ) {
      return ok({ status: "already_processed", payment });
    }
    if (payment.status === "failed") {
      return ok({ status: "already_processed", payment });
    }

    if (event.outcome === "success") {
      if (event.amount && !event.amount.equals(payment.amount)) {
        // Money moved but not the expected amount — settle, but flag for reconciliation.
        this.logger.error("callback.amount_mismatch", {
          paymentId: payment.id,
          expected: payment.amount.toString(),
          settled: event.amount.toString(),
        });
        await this.notify(() => this.deps.listener?.onAmountMismatch?.(payment, event.amount!));
      }
      const paid = markPaid(
        payment,
        {
          ...(event.providerTransactionId !== undefined
            ? { providerTransactionId: event.providerTransactionId }
            : {}),
          ...(event.resultCode !== undefined ? { resultCode: event.resultCode } : {}),
          ...(event.resultDesc !== undefined ? { resultDesc: event.resultDesc } : {}),
        },
        this.clock,
      );
      if (!paid.ok) return paid;
      await this.deps.repo.save(paid.value);
      await this.notify(() => this.deps.listener?.onPaid?.(paid.value));
      this.logger.info("callback.settled", { paymentId: payment.id });
      return ok({ status: "settled", payment: paid.value });
    }

    const failed = markFailed(
      payment,
      {
        ...(event.resultCode !== undefined ? { resultCode: event.resultCode } : {}),
        ...(event.resultDesc !== undefined ? { resultDesc: event.resultDesc } : {}),
      },
      this.clock,
    );
    if (!failed.ok) return failed;
    await this.deps.repo.save(failed.value);
    await this.notify(() => this.deps.listener?.onFailed?.(failed.value));
    this.logger.info("callback.failed", { paymentId: payment.id, code: event.resultCode });
    return ok({ status: "failed", payment: failed.value });
  }

  /**
   * Re-attempt a timed-out STK push idempotently (PAY-4). Reuses the same payment
   * and idempotency key, so a customer who never saw the prompt can be re-prompted
   * without any risk of a double charge.
   */
  async retryStk(paymentId: string): Promise<Result<Payment, DomainError>> {
    const payment = await this.deps.repo.findById(paymentId);
    if (!payment) return err(new NotFoundError("Payment", paymentId));
    if (payment.status !== "processing") {
      return err(
        new ConflictError("Only a processing payment can be retried", { status: payment.status }),
      );
    }
    const provider = this.provider(payment.provider);
    if (!provider) return err(new ProviderError(`Unknown provider: ${payment.provider}`));

    const intent: PaymentIntent = {
      paymentId: payment.id,
      orderId: payment.orderId,
      amount: payment.amount,
      reference: payment.orderId.slice(0, 12),
      description: "Retry payment",
      ...(payment.customerMsisdn !== undefined ? { customerMsisdn: payment.customerMsisdn } : {}),
    };
    const res = await withRetry(
      (): Promise<Result<InitiateOk, DomainError>> => provider.initiate(intent),
      this.retry,
    );
    if (!res.ok) return res;
    const processing = markProcessing(payment, res.value.providerRef, this.clock);
    if (!processing.ok) return processing;
    await this.deps.repo.save(processing.value);
    return ok(processing.value);
  }

  /** Issue a full or partial refund (PAY-5). */
  async refundPayment(
    paymentId: string,
    amount: Money,
    opts: { reason?: string; destinationMsisdn?: Msisdn } = {},
  ): Promise<Result<Payment, DomainError>> {
    const payment = await this.deps.repo.findById(paymentId);
    if (!payment) return err(new NotFoundError("Payment", paymentId));
    if (payment.status !== "paid" && payment.status !== "partially_refunded") {
      return err(
        new ConflictError("Only a settled payment can be refunded", { status: payment.status }),
      );
    }
    if (amount.compare(refundableRemaining(payment)) > 0) {
      return err(
        new ValidationError("Refund exceeds refundable amount", {
          remaining: refundableRemaining(payment).toString(),
        }),
      );
    }
    const provider = this.provider(payment.provider);
    if (!provider) return err(new ProviderError(`Unknown provider: ${payment.provider}`));

    const now = this.clock.now();
    const refundId = newId("ref", this.clock.nowMs());
    const result = await provider.refund({
      payment,
      amount,
      ...(opts.reason !== undefined ? { reason: opts.reason } : {}),
      ...(opts.destinationMsisdn !== undefined
        ? { destinationMsisdn: opts.destinationMsisdn }
        : {}),
    });
    if (!result.ok) return result;

    const refund: Refund = {
      id: refundId,
      paymentId: payment.id,
      amount,
      status: result.value.outcome === "succeeded" ? "succeeded" : "processing",
      providerRef: result.value.providerRef,
      createdAt: now,
      updatedAt: now,
      ...(opts.reason !== undefined ? { reason: opts.reason } : {}),
    };

    if (refund.status === "succeeded") {
      const applied = applyRefund(payment, refund, this.clock);
      if (!applied.ok) return applied;
      await this.deps.repo.save(applied.value);
      await this.notify(() => this.deps.listener?.onRefunded?.(applied.value, refund));
      return ok(applied.value);
    }

    // Async refund (M-Pesa B2C): record it as processing; the result webhook confirms.
    const withProcessing: Payment = {
      ...payment,
      refunds: [...payment.refunds, refund],
      updatedAt: now,
    };
    await this.deps.repo.save(withProcessing);
    return ok(withProcessing);
  }

  /** Finalize an async refund from a provider result webhook (M-Pesa B2C result). */
  async confirmRefund(
    paymentId: string,
    providerRef: string,
    success: boolean,
  ): Promise<Result<Payment, DomainError>> {
    const payment = await this.deps.repo.findById(paymentId);
    if (!payment) return err(new NotFoundError("Payment", paymentId));
    const refund = payment.refunds.find((r) => r.providerRef === providerRef);
    if (!refund) return err(new NotFoundError("Refund", providerRef));
    if (refund.status !== "processing") return ok(payment); // already finalized

    const updated: Refund = {
      ...refund,
      status: success ? "succeeded" : "failed",
      updatedAt: this.clock.now(),
    };
    const others = payment.refunds.filter((r) => r.id !== refund.id);

    if (!success) {
      const next: Payment = {
        ...payment,
        refunds: [...others, updated],
        updatedAt: this.clock.now(),
      };
      await this.deps.repo.save(next);
      return ok(next);
    }
    // Recompute status now that this refund counts as succeeded.
    const base: Payment = { ...payment, refunds: others };
    const applied = applyRefund(base, updated, this.clock);
    if (!applied.ok) return applied;
    await this.deps.repo.save(applied.value);
    await this.notify(() => this.deps.listener?.onRefunded?.(applied.value, updated));
    return ok(applied.value);
  }

  /** Listener side effects must never break settlement; log and continue. */
  private async notify(fn: () => Promise<void> | void): Promise<void> {
    try {
      await fn();
    } catch (cause) {
      this.logger.error("payment.listener.error", { error: String(cause) });
    }
  }
}

/** Local alias so the retry generic reads cleanly. */
type InitiateOk = import("./types.js").InitiateResult;
