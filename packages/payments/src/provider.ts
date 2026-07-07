import type { DomainError, Result } from "@dukastack/core";
import type {
  CallbackEvent,
  InitiateResult,
  PaymentIntent,
  RefundRequest,
  RefundResult,
} from "./types.js";

/** Raw inbound webhook, exactly as received, for verification + parsing. */
export interface CallbackInput {
  /** Untouched request body — signatures are computed over these exact bytes. */
  readonly rawBody: string;
  readonly headers: Readonly<Record<string, string | undefined>>;
  /** Secret token carried on the callback URL path (Daraja hardening). */
  readonly pathToken?: string;
  /** Caller source IP, for optional provider allowlisting. */
  readonly sourceIp?: string;
}

/**
 * The payment provider port (PAY-1). Every rail — M-Pesa/Daraja, Paystack, a
 * future aggregator — implements exactly this contract, so the engine treats
 * them as swappable modules and the checkout flow never branches on rail.
 */
export interface PaymentProvider {
  readonly name: import("./types.js").ProviderName;

  /** Begin collection (STK push / card charge). Idempotency is enforced upstream. */
  initiate(intent: PaymentIntent): Promise<Result<InitiateResult, DomainError>>;

  /** Authenticate an inbound callback (signature/token/IP) before it is trusted. */
  verifyCallback(input: CallbackInput): Result<void, DomainError>;

  /** Normalize a verified callback into a provider-agnostic event. */
  parseCallback(input: CallbackInput): Result<CallbackEvent, DomainError>;

  /** Issue a (possibly partial) refund (PAY-5). */
  refund(request: RefundRequest): Promise<Result<RefundResult, DomainError>>;
}
