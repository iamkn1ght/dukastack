import {
  ok,
  type DomainError,
  type HttpClient,
  type HttpRequest,
  type HttpResponse,
  type Result,
} from "@dukastack/core";
import { InMemoryMessageSender } from "@dukastack/comms";
import { loadConfig } from "../src/config.js";
import { buildApp } from "../src/app.js";

export class MockHttpClient implements HttpClient {
  readonly requests: HttpRequest[] = [];
  private readonly queue: Array<Result<HttpResponse, DomainError>> = [];

  push(body: unknown, status = 200): this {
    this.queue.push(ok({ status, headers: {}, body: JSON.stringify(body) }));
    return this;
  }

  async request(req: HttpRequest): Promise<Result<HttpResponse, DomainError>> {
    this.requests.push(req);
    const next = this.queue.shift();
    if (!next) throw new Error(`MockHttpClient: no queued response for ${req.method} ${req.url}`);
    return next;
  }
}

export const TEST_ENV: NodeJS.ProcessEnv = {
  NODE_ENV: "test",
  LOG_LEVEL: "error",
  DUKASTACK_API_KEYS: "dk_test_key_123",
  DUKASTACK_TAKE_RATE_BPS: "0",
  MPESA_ENVIRONMENT: "sandbox",
  MPESA_SHORTCODE: "174379",
  MPESA_PASSKEY: "pk_test",
  MPESA_CONSUMER_KEY: "ck",
  MPESA_CONSUMER_SECRET: "cs",
  MPESA_CALLBACK_URL: "https://api.dukastack.test/webhooks/mpesa/stk",
  MPESA_CALLBACK_TOKEN: "tok_secret_callback_123",
  MPESA_B2C_SHORTCODE: "600000",
  MPESA_B2C_INITIATOR_NAME: "dukastack_api",
  MPESA_B2C_SECURITY_CREDENTIAL: "enc_cred",
  MPESA_B2C_RESULT_URL: "https://api.dukastack.test/webhooks/mpesa/b2c/result",
  MPESA_B2C_TIMEOUT_URL: "https://api.dukastack.test/webhooks/mpesa/b2c/timeout",
};

export async function makeTestApp(http: MockHttpClient) {
  const config = loadConfig(TEST_ENV);
  const sender = new InMemoryMessageSender();
  const { app, container } = await buildApp(config, {
    httpClient: http,
    messageSender: sender,
  });
  return { app, container, sender, config, apiKey: "dk_test_key_123" };
}

export function darajaSuccessCallback(
  checkoutRequestId: string,
  amount: number,
  receipt: string,
): string {
  return JSON.stringify({
    Body: {
      stkCallback: {
        MerchantRequestID: "mr_1",
        CheckoutRequestID: checkoutRequestId,
        ResultCode: 0,
        ResultDesc: "The service request is processed successfully.",
        CallbackMetadata: {
          Item: [
            { Name: "Amount", Value: amount },
            { Name: "MpesaReceiptNumber", Value: receipt },
            { Name: "PhoneNumber", Value: 254712345678 },
          ],
        },
      },
    },
  });
}
