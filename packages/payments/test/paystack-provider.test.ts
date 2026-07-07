import { createHmac } from "node:crypto";
import { describe, it, expect } from "vitest";
import { Money } from "@dukastack/core";
import { PaystackProvider, type PaymentIntent } from "../src/index.js";
import { MockHttpClient } from "./_helpers.ts";

const config = { secretKey: "sk_test_123", publicKey: "pk_test_123" };

function sign(body: string): string {
  return createHmac("sha512", config.secretKey).update(body).digest("hex");
}

const intent: PaymentIntent = {
  paymentId: "pay_1",
  orderId: "ord_1",
  amount: Money.of(1500, "KES"),
  reference: "pay_1",
  description: "card fallback",
  customerEmail: "njeri@example.com",
};

describe("PaystackProvider (PAY-6)", () => {
  it("initializes a transaction and returns the reference", async () => {
    const http = new MockHttpClient().push({
      status: true,
      message: "Authorization URL created",
      data: {
        authorization_url: "https://checkout.paystack.com/x",
        access_code: "ac",
        reference: "pay_1",
      },
    });
    const provider = new PaystackProvider(config, http);
    const res = await provider.initiate(intent);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.providerRef).toBe("pay_1");
    const body = JSON.parse(http.requests[0]!.body!);
    expect(body.amount).toBe(150000); // subunits
    expect(body.email).toBe("njeri@example.com");
  });

  it("requires an email for card checkout", async () => {
    const provider = new PaystackProvider(config, new MockHttpClient());
    const res = await provider.initiate({ ...intent, customerEmail: undefined });
    expect(res.ok).toBe(false);
  });

  it("verifies a valid HMAC-SHA512 signature and rejects a forged one", () => {
    const provider = new PaystackProvider(config, new MockHttpClient());
    const body = JSON.stringify({
      event: "charge.success",
      data: { reference: "pay_1", amount: 150000, currency: "KES", status: "success" },
    });
    expect(
      provider.verifyCallback({ rawBody: body, headers: { "x-paystack-signature": sign(body) } })
        .ok,
    ).toBe(true);
    expect(
      provider.verifyCallback({ rawBody: body, headers: { "x-paystack-signature": "deadbeef" } })
        .ok,
    ).toBe(false);
    expect(provider.verifyCallback({ rawBody: body, headers: {} }).ok).toBe(false);
  });

  it("parses a charge.success webhook into a settled event", () => {
    const provider = new PaystackProvider(config, new MockHttpClient());
    const body = JSON.stringify({
      event: "charge.success",
      data: { reference: "pay_1", amount: 150000, currency: "KES", status: "success", id: 998 },
    });
    const res = provider.parseCallback({ rawBody: body, headers: {} });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.outcome).toBe("success");
    expect(res.value.dedupeKey).toBe("ps_998");
    expect(res.value.amount?.equals(Money.of(1500, "KES"))).toBe(true);
  });
});
