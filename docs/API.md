# Dukastack API (API-1 / API-3)

Base URL: `http://localhost:8080` (dev). All bodies are JSON. Errors use a
consistent envelope:

```json
{ "error": { "code": "INSUFFICIENT_STOCK", "message": "…", "details": {} } }
```

Codes map to HTTP status (`VALIDATION`→400, `NOT_FOUND`→404, `CONFLICT`/
`INSUFFICIENT_STOCK`→409, `UNAUTHORIZED`→401, `RATE_LIMITED`→429,
`PROVIDER_ERROR`→502).

## Authentication

- **Admin/agency** endpoints require `x-api-key: <key>`.
- **Storefront** endpoints (catalog reads, checkout, payment status) are public.
- **Webhooks** authenticate via provider signature/token, not the API key.

## Endpoints

### Catalog (admin)

```
POST /v1/products                      create a product with variants + stock
GET  /v1/products?merchantId=…         list (keyset paginated: ?cursor=&limit=)
GET  /v1/products/:id
POST /v1/variants/:variantId/stock     { "delta": 10 }  adjust stock
```

### Storefront (public)

```
GET  /v1/storefronts/:merchantId/products            active products
GET  /v1/storefronts/:merchantId/products/:handle     one product
POST /v1/checkout                                     start on-site checkout
GET  /v1/payments/:id                                 poll payment status
POST /v1/payments/:id/retry                           retry a timed-out STK
GET  /v1/feed/:merchantId/products                    machine-readable feed (agents)
```

### Orders & refunds (admin)

```
GET  /v1/orders?merchantId=…
GET  /v1/orders/:id
POST /v1/payments/:id/refund           { "amountMajor": 500, "reason": "…", "destinationPhone": "07…" }
```

### Webhooks (provider-authenticated)

```
POST /webhooks/mpesa/stk/:token        Daraja STK result
POST /webhooks/mpesa/b2c/result        Daraja B2C (refund) result
POST /webhooks/paystack                Paystack (x-paystack-signature)
```

## Worked example — checkout to confirmation

```bash
# 1. Start checkout (public). Returns a payment in `processing`.
curl -X POST http://localhost:8080/v1/checkout \
  -H 'content-type: application/json' \
  -d '{
    "merchantId": "mch_njeri",
    "merchantName": "Njeri Apparel",
    "method": "mpesa",
    "customerPhone": "0712345678",
    "lines": [{ "variantId": "var_...", "quantity": 1 }]
  }'
# → { "order": {...}, "payment": { "id": "pay_...", "status": "processing" } }

# 2. Customer enters their M-Pesa PIN; Daraja calls the webhook; poll status:
curl http://localhost:8080/v1/payments/pay_...
# → { "payment": { "status": "paid", "providerTransactionId": "QGH…" } }
```

The customer's phone receives the STK prompt; on success the order is confirmed,
inventory is committed, the fee is metered, and an SMS confirmation is sent.

## Using the typed SDK (API-2)

The fastest path for a developer ("Brian") is the zero-dependency SDK — no HTTP
plumbing, typed responses, typed errors.

```ts
import { DukastackClient } from "@dukastack/sdk";

const dukastack = new DukastackClient({ baseUrl: "https://api.dukastack.com" });

// Render a storefront
const { products } = await dukastack.storefront.listProducts("mch_njeri");

// Check out and wait for settlement
const { payment } = await dukastack.checkout.create({
  merchantId: "mch_njeri",
  merchantName: "Njeri Apparel",
  method: "mpesa",
  customerPhone: "0712345678",
  lines: [{ variantId, quantity: 1 }],
});
const settled = await dukastack.waitForPayment(payment.id); // polls to a terminal state
if (settled.status === "paid") {
  /* show confirmation */
}
```

Errors throw `DukastackApiError` carrying the server's `code`:

```ts
import { DukastackApiError } from "@dukastack/sdk";
try {
  await dukastack.checkout.create(req);
} catch (e) {
  if (e instanceof DukastackApiError && e.code === "INSUFFICIENT_STOCK") {
    /* … */
  }
}
```

A full storefront built only from these docs + the SDK lives in
[`apps/storefront`](../apps/storefront) — it uses no private APIs.
