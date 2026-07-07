import { describe, it, expect } from "vitest";
import { FixedClock, Money, normalizeMsisdn, unwrap } from "@dukastack/core";
import { DarajaProvider, darajaTimestamp, stkPassword, type PaymentIntent } from "../src/index.js";
import {
  MockHttpClient,
  darajaConfig,
  darajaSuccessCallback,
  darajaFailedCallback,
} from "./_helpers.ts";

const clock = new FixedClock(Date.UTC(2026, 6, 3, 9, 15, 0)); // 2026-07-03 09:15:00 UTC
const msisdn = unwrap(normalizeMsisdn("0712345678"));

function intent(over: Partial<PaymentIntent> = {}): PaymentIntent {
  return {
    paymentId: "pay_1",
    orderId: "ord_1",
    amount: Money.of(1500, "KES"),
    reference: "ord_1",
    description: "Kitenge Wrap Dress",
    customerMsisdn: msisdn,
    ...over,
  };
}

describe("Daraja helpers", () => {
  it("formats the EAT timestamp (UTC+3) that the password derivation needs", () => {
    // 09:15:00 UTC -> 12:15:00 EAT
    expect(darajaTimestamp(clock)).toBe("20260703121500");
  });

  it("derives the STK password as base64(shortcode+passkey+timestamp)", () => {
    const ts = "20260703121500";
    const expected = Buffer.from(`174379pk_test${ts}`).toString("base64");
    expect(stkPassword("174379", "pk_test", ts)).toBe(expected);
  });
});

describe("DarajaProvider.initiate (PAY-1, PAY-2)", () => {
  it("authenticates, pushes STK, and returns the CheckoutRequestID", async () => {
    const http = new MockHttpClient().push({ access_token: "tok_abc", expires_in: "3599" }).push({
      MerchantRequestID: "mr_1",
      CheckoutRequestID: "chk_777",
      ResponseCode: "0",
      ResponseDescription: "Success. Request accepted for processing",
      CustomerMessage: "Enter your M-Pesa PIN",
    });
    const provider = new DarajaProvider(darajaConfig, http, clock);

    const res = await provider.initiate(intent());
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.providerRef).toBe("chk_777");
    expect(res.value.outcome).toBe("processing");

    // The STK request carried the right shortcode, amount and callback token.
    const stkReq = JSON.parse(http.requests[1]!.body!);
    expect(stkReq.BusinessShortCode).toBe("174379");
    expect(stkReq.Amount).toBe("1500");
    expect(stkReq.PhoneNumber).toBe("254712345678");
    expect(stkReq.CallBackURL).toBe(`${darajaConfig.callbackUrl}/${darajaConfig.callbackToken}`);
    expect(stkReq.TransactionType).toBe("CustomerPayBillOnline");
  });

  it("reuses the cached OAuth token across calls", async () => {
    const http = new MockHttpClient()
      .push({ access_token: "tok_abc", expires_in: "3599" })
      .push({
        MerchantRequestID: "m",
        CheckoutRequestID: "chk_1",
        ResponseCode: "0",
        ResponseDescription: "ok",
        CustomerMessage: "ok",
      })
      .push({
        MerchantRequestID: "m",
        CheckoutRequestID: "chk_2",
        ResponseCode: "0",
        ResponseDescription: "ok",
        CustomerMessage: "ok",
      });
    const provider = new DarajaProvider(darajaConfig, http, clock);
    await provider.initiate(intent());
    await provider.initiate(intent());
    // 3 requests total (1 token + 2 STK), NOT 4 — token was cached.
    expect(http.requests).toHaveLength(3);
  });

  it("rejects a non-KES amount and a missing phone number", async () => {
    const provider = new DarajaProvider(darajaConfig, new MockHttpClient(), clock);
    const noPhone = await provider.initiate(intent({ customerMsisdn: undefined }));
    expect(noPhone.ok).toBe(false);
    const usd = await provider.initiate(intent({ amount: Money.of(10, "USD") }));
    expect(usd.ok).toBe(false);
  });

  it("maps a Daraja rejection to a ProviderError", async () => {
    const http = new MockHttpClient().push({ access_token: "tok", expires_in: "3599" }).push({
      requestId: "r",
      errorCode: "400.002.02",
      errorMessage: "Bad Request - Invalid Amount",
    });
    const provider = new DarajaProvider(darajaConfig, http, clock);
    const res = await provider.initiate(intent());
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("PROVIDER_ERROR");
  });
});

describe("DarajaProvider.verifyCallback (PAY-7)", () => {
  const provider = new DarajaProvider(darajaConfig, new MockHttpClient(), clock);

  it("accepts a callback carrying the correct path token", () => {
    const res = provider.verifyCallback({
      rawBody: "{}",
      headers: {},
      pathToken: darajaConfig.callbackToken,
    });
    expect(res.ok).toBe(true);
  });

  it("rejects a forged or missing token", () => {
    expect(provider.verifyCallback({ rawBody: "{}", headers: {}, pathToken: "wrong" }).ok).toBe(
      false,
    );
    expect(provider.verifyCallback({ rawBody: "{}", headers: {} }).ok).toBe(false);
  });
});

describe("DarajaProvider.parseCallback", () => {
  const provider = new DarajaProvider(darajaConfig, new MockHttpClient(), clock);

  it("normalizes a success callback with receipt and amount", () => {
    const raw = darajaSuccessCallback({
      checkoutRequestId: "chk_777",
      amount: 1500,
      receipt: "QGH1A2B3C",
    });
    const res = provider.parseCallback({ rawBody: raw, headers: {} });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.outcome).toBe("success");
    expect(res.value.providerRef).toBe("chk_777");
    expect(res.value.providerTransactionId).toBe("QGH1A2B3C");
    expect(res.value.dedupeKey).toBe("QGH1A2B3C");
    expect(res.value.amount?.equals(Money.of(1500, "KES"))).toBe(true);
  });

  it("normalizes a user-cancelled (failed) callback", () => {
    const raw = darajaFailedCallback("chk_777", 1032);
    const res = provider.parseCallback({ rawBody: raw, headers: {} });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.outcome).toBe("failed");
    expect(res.value.resultCode).toBe("1032");
    expect(res.value.dedupeKey).toBe("chk_777"); // falls back to checkout id
  });

  it("rejects a malformed body", () => {
    expect(provider.parseCallback({ rawBody: "not json", headers: {} }).ok).toBe(false);
    expect(provider.parseCallback({ rawBody: "{}", headers: {} }).ok).toBe(false);
  });
});

describe("DarajaProvider.refund (PAY-5, B2C)", () => {
  it("initiates a B2C payout and returns processing", async () => {
    const http = new MockHttpClient().push({ access_token: "tok", expires_in: "3599" }).push({
      ConversationID: "AG_123",
      OriginatorConversationID: "oc_1",
      ResponseCode: "0",
      ResponseDescription: "Accept the service request successfully.",
    });
    const provider = new DarajaProvider(darajaConfig, http, clock);
    const res = await provider.refund({
      payment: {
        id: "pay_1",
        orderId: "ord_1",
        merchantId: "mch_1",
        provider: "mpesa",
        amount: Money.of(1500, "KES"),
        status: "paid",
        idempotencyKey: "k",
        customerMsisdn: msisdn,
        attempts: [],
        refunds: [],
        metadata: {},
        createdAt: clock.now(),
        updatedAt: clock.now(),
      },
      amount: Money.of(500, "KES"),
      reason: "partial refund",
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.outcome).toBe("processing");
    expect(res.value.providerRef).toBe("AG_123");
    const b2c = JSON.parse(http.requests[1]!.body!);
    expect(b2c.Amount).toBe("500");
    expect(b2c.CommandID).toBe("BusinessPayment");
    expect(b2c.PartyB).toBe("254712345678");
  });
});
