import { describe, it, expect } from "vitest";
import { MockHttpClient, makeTestApp, darajaSuccessCallback } from "./_helpers.ts";

const TOKEN = "tok_secret_callback_123";
const APIKEY = "dk_test_key_123";

async function seedProduct(app: Awaited<ReturnType<typeof makeTestApp>>["app"], initialStock = 5) {
  const res = await app.inject({
    method: "POST",
    url: "/v1/products",
    headers: { "x-api-key": APIKEY },
    payload: {
      merchantId: "mch_njeri",
      title: "Kitenge Wrap Dress",
      status: "active",
      variants: [{ sku: "KWD-M", title: "M", priceMajor: 1500, currency: "KES", initialStock }],
    },
  });
  const body = res.json();
  return { productRes: res, variantId: body.product.variants[0].id as string };
}

/** Queue the OAuth token + STK push responses Daraja would return. */
function queueStk(http: MockHttpClient, checkoutRequestId = "chk_777") {
  http.push({ access_token: "tok_abc", expires_in: "3599" }).push({
    MerchantRequestID: "mr_1",
    CheckoutRequestID: checkoutRequestId,
    ResponseCode: "0",
    ResponseDescription: "Success",
    CustomerMessage: "Enter PIN",
  });
}

describe("Dukastack API — end to end", () => {
  it("runs the full Done-test flow: catalog → checkout → STK callback → paid → refund", async () => {
    const http = new MockHttpClient();
    const { app, sender, container } = await makeTestApp(http);

    // 1. Merchant creates a product (non-engineer admin surface, CAT-2).
    const { variantId } = await seedProduct(app);

    // 2. Customer checks out on-site with M-Pesa (STF-2/STF-3, PAY-2).
    queueStk(http);
    const checkout = await app.inject({
      method: "POST",
      url: "/v1/checkout",
      payload: {
        merchantId: "mch_njeri",
        merchantName: "Njeri Apparel",
        method: "mpesa",
        customerPhone: "0712345678",
        lines: [{ variantId, quantity: 1 }],
      },
    });
    expect(checkout.statusCode).toBe(201);
    const checkoutBody = checkout.json();
    expect(checkoutBody.payment.status).toBe("processing");
    expect(checkoutBody.payment.providerRef).toBe("chk_777");
    const paymentId = checkoutBody.payment.id as string;

    // Inventory is held (reserved) but not yet committed.
    const invAfterCheckout = await container.catalog.getInventory(variantId);
    expect(invAfterCheckout?.reserved).toBe(1);
    expect(invAfterCheckout?.onHand).toBe(5);

    // 3. Daraja calls back success (PAY-3). Money reconciles, order settles.
    const callback = await app.inject({
      method: "POST",
      url: `/webhooks/mpesa/stk/${TOKEN}`,
      headers: { "content-type": "application/json" },
      payload: darajaSuccessCallback("chk_777", 1500, "QGH1A2B3C"),
    });
    expect(callback.statusCode).toBe(200);
    expect(callback.json().ResultCode).toBe(0);

    // 4. Payment is paid; inventory committed; confirmation sent (MSG-1).
    const status = await app.inject({ method: "GET", url: `/v1/payments/${paymentId}` });
    expect(status.json().payment.status).toBe("paid");

    const invAfterPaid = await container.catalog.getInventory(variantId);
    expect(invAfterPaid?.onHand).toBe(4);
    expect(invAfterPaid?.reserved).toBe(0);

    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0]?.templateId).toBe("order_confirmation");

    // Take-rate metered (REC-3) even at 0 bps.
    const fees = await container.fees.listByMerchant("mch_njeri");
    expect(fees).toHaveLength(1);
    expect(fees[0]?.fee.isZero).toBe(true);

    // 5. A replayed callback is ignored — settles once only (PAY-7).
    const replay = await app.inject({
      method: "POST",
      url: `/webhooks/mpesa/stk/${TOKEN}`,
      headers: { "content-type": "application/json" },
      payload: darajaSuccessCallback("chk_777", 1500, "QGH1A2B3C"),
    });
    expect(replay.statusCode).toBe(200);
    expect(sender.sent).toHaveLength(1); // no duplicate confirmation

    // 6. Partial refund over M-Pesa B2C (PAY-5).
    http.push({
      ConversationID: "AG_123",
      OriginatorConversationID: "oc_1",
      ResponseCode: "0",
      ResponseDescription: "Accepted",
    });
    const refund = await app.inject({
      method: "POST",
      url: `/v1/payments/${paymentId}/refund`,
      headers: { "x-api-key": APIKEY },
      payload: { amountMajor: 500, reason: "size exchange", destinationPhone: "0712345678" },
    });
    expect(refund.statusCode).toBe(200);
    expect(refund.json().payment.refunds[0].status).toBe("processing");

    // 7. B2C result webhook confirms the refund.
    const b2cResult = await app.inject({
      method: "POST",
      url: "/webhooks/mpesa/b2c/result",
      headers: { "content-type": "application/json" },
      payload: {
        Result: {
          ResultCode: 0,
          ConversationID: "AG_123",
          ReferenceData: { ReferenceItem: { Value: paymentId } },
        },
      },
    });
    expect(b2cResult.statusCode).toBe(200);
    const finalStatus = await app.inject({ method: "GET", url: `/v1/payments/${paymentId}` });
    expect(finalStatus.json().payment.status).toBe("partially_refunded");

    await app.close();
  });

  it("rejects a forged callback token (PAY-7)", async () => {
    const http = new MockHttpClient();
    const { app } = await makeTestApp(http);
    const { variantId } = await seedProduct(app);
    queueStk(http);
    await app.inject({
      method: "POST",
      url: "/v1/checkout",
      payload: {
        merchantId: "mch_njeri",
        merchantName: "Njeri Apparel",
        method: "mpesa",
        customerPhone: "0712345678",
        lines: [{ variantId, quantity: 1 }],
      },
    });
    const forged = await app.inject({
      method: "POST",
      url: "/webhooks/mpesa/stk/WRONG_TOKEN",
      headers: { "content-type": "application/json" },
      payload: darajaSuccessCallback("chk_777", 1500, "QGH1"),
    });
    expect(forged.statusCode).toBe(401);
    await app.close();
  });

  it("prevents overselling at checkout (CAT-4)", async () => {
    const http = new MockHttpClient();
    const { app } = await makeTestApp(http);
    const { variantId } = await seedProduct(app, 2);
    const res = await app.inject({
      method: "POST",
      url: "/v1/checkout",
      payload: {
        merchantId: "mch_njeri",
        merchantName: "Njeri Apparel",
        method: "mpesa",
        customerPhone: "0712345678",
        lines: [{ variantId, quantity: 5 }],
      },
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("INSUFFICIENT_STOCK");
    await app.close();
  });

  it("requires an API key for admin routes", async () => {
    const http = new MockHttpClient();
    const { app } = await makeTestApp(http);
    const res = await app.inject({
      method: "POST",
      url: "/v1/products",
      payload: {
        merchantId: "m",
        title: "x",
        variants: [{ sku: "s", title: "t", priceMajor: 1, currency: "KES" }],
      },
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it("validates checkout input (400 on bad body)", async () => {
    const http = new MockHttpClient();
    const { app } = await makeTestApp(http);
    const res = await app.inject({
      method: "POST",
      url: "/v1/checkout",
      payload: { merchantId: "m" },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe("VALIDATION");
    await app.close();
  });

  it("serves a machine-readable agentic feed (API-4)", async () => {
    const http = new MockHttpClient();
    const { app } = await makeTestApp(http);
    const { variantId } = await seedProduct(app, 3);
    const res = await app.inject({ method: "GET", url: "/v1/feed/mch_njeri/products" });
    expect(res.statusCode).toBe(200);
    const feed = res.json();
    expect(feed.version).toBe("dukastack.feed.v1");
    expect(feed.items[0].id).toBe(variantId);
    expect(feed.items[0].availability).toBe("in_stock");
    expect(feed.items[0].checkout.settlement).toBe("mpesa");
    await app.close();
  });

  it("reports health and readiness (FND-4)", async () => {
    const http = new MockHttpClient();
    const { app } = await makeTestApp(http);
    const health = await app.inject({ method: "GET", url: "/health" });
    expect(health.json().status).toBe("ok");
    const ready = await app.inject({ method: "GET", url: "/health/ready" });
    expect(ready.json().providers.mpesa).toBe(true);
    await app.close();
  });
});
