import {
  Money,
  ProviderError,
  ValidationError,
  err,
  ok,
  safeEqual,
  systemClock,
  type Clock,
  type DomainError,
  type Result,
} from "@dukastack/core";
import type { HttpClient } from "../../http.js";
import type { CallbackInput, PaymentProvider } from "../../provider.js";
import type {
  CallbackEvent,
  InitiateResult,
  PaymentIntent,
  ProviderName,
  RefundRequest,
  RefundResult,
} from "../../types.js";
import { DarajaClient, darajaTimestamp, stkPassword } from "./daraja-client.js";
import type { DarajaConfig, StkCallback, StkPushRequest } from "./daraja-types.js";

/**
 * The M-Pesa rail (PAY-1). Wraps Daraja STK Push for collection and B2C for
 * refunds, and normalizes Daraja's idiosyncratic callback into a
 * provider-agnostic `CallbackEvent`. This is the default, best-unit-economics
 * path — Kipkiren Pay is this provider pointed at KMV's aggregated shortcode.
 */
export class DarajaProvider implements PaymentProvider {
  readonly name: ProviderName = "mpesa";
  private readonly client: DarajaClient;

  constructor(
    private readonly config: DarajaConfig,
    http: HttpClient,
    private readonly clock: Clock = systemClock,
  ) {
    this.client = new DarajaClient(config, http, clock);
  }

  async initiate(intent: PaymentIntent): Promise<Result<InitiateResult, DomainError>> {
    if (!intent.customerMsisdn) {
      return err(new ValidationError("M-Pesa checkout requires a customer phone number"));
    }
    if (intent.amount.currency !== "KES") {
      return err(
        new ValidationError("M-Pesa settles in KES only", { currency: intent.amount.currency }),
      );
    }

    const timestamp = darajaTimestamp(this.clock);
    const request: StkPushRequest = {
      BusinessShortCode: this.config.shortcode,
      Password: stkPassword(this.config.shortcode, this.config.passkey, timestamp),
      Timestamp: timestamp,
      TransactionType:
        this.config.transactionType === "till" ? "CustomerBuyGoodsOnline" : "CustomerPayBillOnline",
      Amount: intent.amount.toWholeUnitString(),
      PartyA: intent.customerMsisdn,
      PartyB: this.config.shortcode,
      PhoneNumber: intent.customerMsisdn,
      CallBackURL: `${this.config.callbackUrl}/${this.config.callbackToken}`,
      AccountReference: intent.reference.slice(0, 12),
      TransactionDesc: (intent.description || "Payment").slice(0, 60),
    };

    const res = await this.client.stkPush(request);
    if (!res.ok) return res;
    return ok({
      providerRef: res.value.CheckoutRequestID,
      outcome: "processing",
      message: res.value.CustomerMessage,
      raw: res.value,
    });
  }

  verifyCallback(input: CallbackInput): Result<void, DomainError> {
    // Daraja does not sign callbacks; the defense is a high-entropy secret token
    // on the callback path (compared in constant time) plus optional IP allowlisting.
    if (!input.pathToken || !safeEqual(input.pathToken, this.config.callbackToken)) {
      return err(new ProviderError("Invalid M-Pesa callback token", { retryable: false }));
    }
    return ok(undefined);
  }

  parseCallback(input: CallbackInput): Result<CallbackEvent, DomainError> {
    let body: StkCallback;
    try {
      body = JSON.parse(input.rawBody) as StkCallback;
    } catch {
      return err(new ValidationError("Malformed M-Pesa callback body"));
    }
    const cb = body?.Body?.stkCallback;
    if (!cb || typeof cb.ResultCode !== "number" || !cb.CheckoutRequestID) {
      return err(new ValidationError("Unexpected M-Pesa callback shape"));
    }

    const success = cb.ResultCode === 0;
    const items = cb.CallbackMetadata?.Item ?? [];
    const meta = Object.fromEntries(items.map((i) => [i.Name, i.Value]));

    const receipt =
      typeof meta["MpesaReceiptNumber"] === "string" ? meta["MpesaReceiptNumber"] : undefined;
    const amountValue = meta["Amount"];
    const amount =
      typeof amountValue === "number" || typeof amountValue === "string"
        ? Money.of(Number(amountValue), "KES")
        : undefined;

    const event: CallbackEvent = {
      providerRef: cb.CheckoutRequestID,
      outcome: success ? "success" : "failed",
      resultCode: String(cb.ResultCode),
      resultDesc: cb.ResultDesc,
      // Prefer the receipt (globally unique) for dedupe; fall back to the checkout id.
      dedupeKey: receipt ?? cb.CheckoutRequestID,
      raw: body,
      ...(amount ? { amount } : {}),
      ...(receipt ? { providerTransactionId: receipt } : {}),
    };
    return ok(event);
  }

  async refund(request: RefundRequest): Promise<Result<RefundResult, DomainError>> {
    if (!this.config.b2c) {
      return err(new ProviderError("B2C is not configured; cannot refund over M-Pesa"));
    }
    const destination = request.destinationMsisdn ?? request.payment.customerMsisdn;
    if (!destination) {
      return err(
        new ValidationError("A destination phone number is required to refund over M-Pesa"),
      );
    }

    const res = await this.client.b2cPayment({
      InitiatorName: this.config.b2c.initiatorName,
      SecurityCredential: this.config.b2c.securityCredential,
      CommandID: "BusinessPayment",
      Amount: request.amount.toWholeUnitString(),
      PartyA: this.config.b2c.shortcode,
      PartyB: destination,
      Remarks: (request.reason ?? "Refund").slice(0, 100),
      QueueTimeOutURL: this.config.b2c.timeoutUrl,
      ResultURL: this.config.b2c.resultUrl,
      Occassion: request.payment.orderId.slice(0, 100),
    });
    if (!res.ok) return res;
    return ok({
      providerRef: res.value.ConversationID,
      // B2C confirms asynchronously on ResultURL; the refund starts as processing.
      outcome: "processing",
      message: res.value.ResponseDescription,
      raw: res.value,
    });
  }
}
