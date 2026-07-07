import { createHmac } from "node:crypto";
import {
  Money,
  ProviderError,
  ValidationError,
  err,
  ok,
  safeEqual,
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
import type {
  PaystackConfig,
  PaystackInitializeResponse,
  PaystackRefundResponse,
  PaystackWebhookEvent,
} from "./paystack-types.js";

const DEFAULT_BASE = "https://api.paystack.co";

/**
 * Card fallback rail (PAY-6). Not the default path — M-Pesa's unit economics win —
 * but a required escape hatch for customers without a funded M-Pesa line. Webhooks
 * are authenticated with Paystack's HMAC-SHA512 signature over the raw body.
 */
export class PaystackProvider implements PaymentProvider {
  readonly name: ProviderName = "paystack";
  private readonly baseUrl: string;

  constructor(
    private readonly config: PaystackConfig,
    private readonly http: HttpClient,
  ) {
    this.baseUrl = config.baseUrl ?? DEFAULT_BASE;
  }

  async initiate(intent: PaymentIntent): Promise<Result<InitiateResult, DomainError>> {
    if (!intent.customerEmail) {
      return err(new ValidationError("Card checkout requires a customer email"));
    }
    const res = await this.http.request({
      method: "POST",
      url: `${this.baseUrl}/transaction/initialize`,
      headers: {
        Authorization: `Bearer ${this.config.secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: intent.customerEmail,
        amount: Number(intent.amount.minorUnits), // Paystack expects subunits
        currency: intent.amount.currency,
        reference: intent.paymentId,
        ...(this.config.callbackUrl ? { callback_url: this.config.callbackUrl } : {}),
        metadata: { orderId: intent.orderId, ...intent.metadata },
      }),
    });
    if (!res.ok) return res;
    if (res.value.status >= 500) {
      return err(new ProviderError("Paystack upstream error", { retryable: true }));
    }
    const json = safeJson<PaystackInitializeResponse>(res.value.body);
    if (!json?.status || !json.data) {
      return err(new ProviderError(json?.message ?? "Paystack initialize failed"));
    }
    return ok({ providerRef: json.data.reference, outcome: "processing", raw: json.data });
  }

  verifyCallback(input: CallbackInput): Result<void, DomainError> {
    const signature = input.headers["x-paystack-signature"];
    if (!signature) {
      return err(new ProviderError("Missing Paystack signature"));
    }
    const expected = createHmac("sha512", this.config.secretKey)
      .update(input.rawBody)
      .digest("hex");
    if (!safeEqual(expected, signature)) {
      return err(new ProviderError("Invalid Paystack signature", { retryable: false }));
    }
    return ok(undefined);
  }

  parseCallback(input: CallbackInput): Result<CallbackEvent, DomainError> {
    const evt = safeJson<PaystackWebhookEvent>(input.rawBody);
    if (!evt?.data?.reference) {
      return err(new ValidationError("Unexpected Paystack webhook shape"));
    }
    const success = evt.event === "charge.success" && evt.data.status === "success";
    const currency = (evt.data.currency ?? "KES") as Money["currency"];
    return ok({
      providerRef: evt.data.reference,
      outcome: success ? "success" : "failed",
      amount: Money.ofMinor(BigInt(Math.trunc(evt.data.amount)), currency),
      resultCode: evt.data.status,
      resultDesc: evt.event,
      dedupeKey: evt.data.id ? `ps_${evt.data.id}` : evt.data.reference,
      raw: evt,
      ...(success ? { providerTransactionId: evt.data.reference } : {}),
    });
  }

  async refund(request: RefundRequest): Promise<Result<RefundResult, DomainError>> {
    const reference = request.payment.providerTransactionId ?? request.payment.providerRef;
    if (!reference) {
      return err(new ValidationError("No Paystack transaction reference to refund"));
    }
    const res = await this.http.request({
      method: "POST",
      url: `${this.baseUrl}/refund`,
      headers: {
        Authorization: `Bearer ${this.config.secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        transaction: reference,
        amount: Number(request.amount.minorUnits),
      }),
    });
    if (!res.ok) return res;
    const json = safeJson<PaystackRefundResponse>(res.value.body);
    if (!json?.status) {
      return err(new ProviderError(json?.message ?? "Paystack refund failed"));
    }
    return ok({
      providerRef: String(json.data?.id ?? reference),
      outcome: "processing",
      raw: json.data,
    });
  }
}

function safeJson<T>(body: string): T | null {
  try {
    return JSON.parse(body) as T;
  } catch {
    return null;
  }
}
