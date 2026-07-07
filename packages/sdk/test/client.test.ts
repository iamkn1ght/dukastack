import { describe, it, expect } from "vitest";
import { DukastackClient, DukastackApiError } from "../src/index.js";

type Handler = (url: string, init: RequestInit) => Response | Promise<Response>;

function clientWith(handler: Handler, apiKey?: string) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init: init ?? {} });
    return handler(url, init ?? {});
  }) as typeof fetch;
  const client = new DukastackClient({
    baseUrl: "https://api.dukastack.test/",
    fetch: fetchImpl,
    ...(apiKey !== undefined ? { apiKey } : {}),
  });
  return { client, calls };
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("DukastackClient", () => {
  it("builds storefront product URLs and returns typed data", async () => {
    const { client, calls } = clientWith(() =>
      json({ products: [{ id: "prd_1" }], nextCursor: null }),
    );
    const res = await client.storefront.listProducts("mch_1", { limit: 10 });
    expect(res.products[0]?.id).toBe("prd_1");
    expect(calls[0]?.url).toBe("https://api.dukastack.test/v1/storefronts/mch_1/products?limit=10");
  });

  it("sends the API key header only when configured", async () => {
    const withKey = clientWith(() => json({ product: {} }), "dk_key");
    await withKey.client.products.get("prd_1");
    expect((withKey.calls[0]?.init.headers as Record<string, string>)["x-api-key"]).toBe("dk_key");

    const noKey = clientWith(() => json({ product: {} }));
    await noKey.client.storefront.getProduct("m", "h");
    expect((noKey.calls[0]?.init.headers as Record<string, string>)["x-api-key"]).toBeUndefined();
  });

  it("posts a checkout body with an idempotency header", async () => {
    const { client, calls } = clientWith(() => json({ order: {}, payment: {} }, 201));
    await client.checkout.create({
      merchantId: "m",
      merchantName: "Njeri",
      method: "mpesa",
      lines: [{ variantId: "var_1", quantity: 1 }],
      customerPhone: "0712345678",
      idempotencyKey: "idk_abc12345",
    });
    const init = calls[0]?.init;
    expect(init?.method).toBe("POST");
    expect((init?.headers as Record<string, string>)["idempotency-key"]).toBe("idk_abc12345");
    expect(JSON.parse(String(init?.body)).merchantId).toBe("m");
  });

  it("throws a typed DukastackApiError on non-2xx", async () => {
    const { client } = clientWith(() =>
      json({ error: { code: "INSUFFICIENT_STOCK", message: "out of stock" } }, 409),
    );
    await expect(
      client.checkout.create({ merchantId: "m", merchantName: "N", method: "mpesa", lines: [] }),
    ).rejects.toMatchObject({ status: 409, code: "INSUFFICIENT_STOCK" });
  });

  it("polls waitForPayment until the payment leaves processing", async () => {
    const statuses = ["processing", "processing", "paid"];
    let i = 0;
    const { client } = clientWith(() => json({ payment: { id: "pay_1", status: statuses[i++] } }));
    const payment = await client.waitForPayment("pay_1", { intervalMs: 1, attempts: 5 });
    expect(payment.status).toBe("paid");
  });

  it("exposes DukastackApiError as an Error subclass", () => {
    const e = new DukastackApiError(400, "VALIDATION", "bad");
    expect(e).toBeInstanceOf(Error);
    expect(e.code).toBe("VALIDATION");
  });
});
