import { ok, type DomainError, type Result } from "@dukastack/core";
import type { HttpClient, HttpRequest, HttpResponse } from "../src/index.js";

/** Scriptable HTTP client for provider tests — no network, fully deterministic. */
export class MockHttpClient implements HttpClient {
  readonly requests: HttpRequest[] = [];
  private readonly queue: Array<Result<HttpResponse, DomainError>> = [];

  /** Queue a JSON 200 response. */
  push(body: unknown, status = 200): this {
    this.queue.push(ok({ status, headers: {}, body: JSON.stringify(body) }));
    return this;
  }

  /** Queue a raw (already-string) response. */
  pushRaw(body: string, status = 200): this {
    this.queue.push(ok({ status, headers: {}, body }));
    return this;
  }

  /** Queue a transport-level failure (DomainError). */
  pushError(error: DomainError): this {
    this.queue.push({ ok: false, error });
    return this;
  }

  async request(req: HttpRequest): Promise<Result<HttpResponse, DomainError>> {
    this.requests.push(req);
    const next = this.queue.shift();
    if (!next) throw new Error(`MockHttpClient: no queued response for ${req.method} ${req.url}`);
    return next;
  }
}

export const darajaConfig = {
  environment: "sandbox" as const,
  consumerKey: "ck_test",
  consumerSecret: "cs_test",
  shortcode: "174379",
  passkey: "pk_test",
  transactionType: "paybill" as const,
  callbackUrl: "https://api.dukastack.test/webhooks/mpesa/stk",
  callbackToken: "tok_super_secret_value_123",
  b2c: {
    shortcode: "600000",
    initiatorName: "dukastack_api",
    securityCredential: "encrypted_credential",
    resultUrl: "https://api.dukastack.test/webhooks/mpesa/b2c/result",
    timeoutUrl: "https://api.dukastack.test/webhooks/mpesa/b2c/timeout",
  },
};

/** Build a Daraja STK success callback body as Safaricom would send it. */
export function darajaSuccessCallback(params: {
  checkoutRequestId: string;
  amount: number;
  receipt: string;
  phone?: string;
}): string {
  return JSON.stringify({
    Body: {
      stkCallback: {
        MerchantRequestID: "mr_1",
        CheckoutRequestID: params.checkoutRequestId,
        ResultCode: 0,
        ResultDesc: "The service request is processed successfully.",
        CallbackMetadata: {
          Item: [
            { Name: "Amount", Value: params.amount },
            { Name: "MpesaReceiptNumber", Value: params.receipt },
            { Name: "TransactionDate", Value: 20260703121500 },
            { Name: "PhoneNumber", Value: params.phone ?? 254712345678 },
          ],
        },
      },
    },
  });
}

export function darajaFailedCallback(checkoutRequestId: string, code = 1032): string {
  return JSON.stringify({
    Body: {
      stkCallback: {
        MerchantRequestID: "mr_1",
        CheckoutRequestID: checkoutRequestId,
        ResultCode: code,
        ResultDesc: "Request cancelled by user",
      },
    },
  });
}
