import { describe, it, expect } from "vitest";
import { reconcile, type SettlementRecord } from "@dukastack/reconciliation";
import { Money } from "@dukastack/core";
import { MockHttpClient, makeTestApp, darajaSuccessCallback } from "./_helpers.ts";

const TOKEN = "tok_secret_callback_123";
const APIKEY = "dk_test_key_123";

/**
 * THE DONE TEST (PIL-3), codified and automated.
 *
 * "3+ consecutive orders complete on-site, reconcile, and are visible — with no
 *  Dukastack staff touching the transaction."
 *
 * This runs the entire wedge end-to-end N times in a row against the real HTTP
 * surface, then reconciles the settled payments against a simulated M-Pesa
 * statement and asserts the books balance. If this test is green, the MVP passes
 * its single Done test for the code-implementable portion; the only remaining
 * inputs are real Daraja production credentials and a live merchant/customer.
 */
describe("The Done Test — unattended, repeatable", () => {
  it("settles 3 consecutive real-shaped orders and reconciles the books", async () => {
    const http = new MockHttpClient();
    const { app, container } = await makeTestApp(http);

    // A non-engineer merchant's catalog (seeded via the same public admin API).
    const seed = await app.inject({
      method: "POST",
      url: "/v1/products",
      headers: { "x-api-key": APIKEY },
      payload: {
        merchantId: "mch_pilot",
        title: "Beaded Sandals",
        status: "active",
        variants: [
          { sku: "BS-40", title: "Size 40", priceMajor: 2500, currency: "KES", initialStock: 100 },
        ],
      },
    });
    const variantId = seed.json().product.variants[0].id as string;

    const settlements: SettlementRecord[] = [];
    const ORDERS = 3;

    // The Daraja client caches its OAuth token, so it's fetched once for all orders.
    http.push({ access_token: "tok", expires_in: "3599" });

    for (let i = 0; i < ORDERS; i++) {
      // One STK-push response per checkout.
      http.push({
        MerchantRequestID: `mr_${i}`,
        CheckoutRequestID: `chk_${i}`,
        ResponseCode: "0",
        ResponseDescription: "Success",
        CustomerMessage: "Enter PIN",
      });

      const checkout = await app.inject({
        method: "POST",
        url: "/v1/checkout",
        payload: {
          merchantId: "mch_pilot",
          merchantName: "Pilot Merchant",
          method: "mpesa",
          customerPhone: "0712345678",
          lines: [{ variantId, quantity: 1 }],
        },
      });
      expect(checkout.statusCode).toBe(201);
      const paymentId = checkout.json().payment.id as string;

      const receipt = `QGH00${i}`;
      const callback = await app.inject({
        method: "POST",
        url: `/webhooks/mpesa/stk/${TOKEN}`,
        headers: { "content-type": "application/json" },
        payload: darajaSuccessCallback(`chk_${i}`, 2500, receipt),
      });
      expect(callback.statusCode).toBe(200);

      // Order is visible and paid via the admin surface — no staff action taken.
      const order = await app.inject({
        method: "GET",
        url: `/v1/orders/${checkout.json().order.id}`,
        headers: { "x-api-key": APIKEY },
      });
      expect(order.json().order.status).toBe("paid");

      // Record the "bank truth" this order should reconcile against.
      settlements.push({
        providerTransactionId: receipt,
        amount: Money.of(2500, "KES"),
        occurredAt: new Date(0),
      });
    }

    // Reconcile all settled payments against the simulated M-Pesa statement.
    const allPayments = await Promise.all(
      Array.from({ length: ORDERS }, (_, i) => container.paymentRepo.findByProviderRef(`chk_${i}`)),
    );
    const report = reconcile(
      "KES",
      allPayments.filter((p): p is NonNullable<typeof p> => p !== null),
      settlements,
    );

    expect(report.matchedCount).toBe(ORDERS);
    expect(report.balanced).toBe(true);

    // Inventory decremented by exactly the number of orders — no oversell, no drift.
    const inv = await container.catalog.getInventory(variantId);
    expect(inv?.onHand).toBe(100 - ORDERS);
    expect(inv?.reserved).toBe(0);

    await app.close();
  });
});
