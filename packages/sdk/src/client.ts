import type {
  CheckoutRequest,
  CheckoutResponse,
  CreateProductRequest,
  OrderDTO,
  PaymentDTO,
  ProductDTO,
} from "./types.js";

export interface DukastackClientOptions {
  readonly baseUrl: string;
  /** API key for admin/agency surfaces. Omit for public storefront usage. */
  readonly apiKey?: string;
  /** Injectable fetch (defaults to global). */
  readonly fetch?: typeof fetch;
  readonly timeoutMs?: number;
}

/** Structured API error the SDK throws on non-2xx responses. */
export class DukastackApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "DukastackApiError";
  }
}

interface FeedItem {
  readonly id: string;
  readonly productId: string;
  readonly title: string;
  readonly price: { amountMinor: string; currency: string };
  readonly availability: "in_stock" | "out_of_stock";
  readonly availableQuantity: number;
}

/**
 * Typed Dukastack API client (API-2). Zero dependencies — uses the platform
 * `fetch`. Every method returns a typed response or throws a `DukastackApiError`
 * with the server's error code, so callers branch on codes, not HTTP trivia.
 */
export class DukastackClient {
  private readonly baseUrl: string;
  private readonly apiKey: string | undefined;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: DukastackClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/$/, "");
    this.apiKey = options.apiKey;
    this.fetchImpl = options.fetch ?? globalThis.fetch;
    this.timeoutMs = options.timeoutMs ?? 20_000;
  }

  // --- Storefront (public) ---
  readonly storefront = {
    listProducts: (merchantId: string, params: { limit?: number; cursor?: string } = {}) =>
      this.request<{ products: ProductDTO[]; nextCursor: string | null }>(
        "GET",
        `/v1/storefronts/${encodeURIComponent(merchantId)}/products${this.qs(params)}`,
      ),
    getProduct: (merchantId: string, handle: string) =>
      this.request<{ product: ProductDTO }>(
        "GET",
        `/v1/storefronts/${encodeURIComponent(merchantId)}/products/${encodeURIComponent(handle)}`,
      ),
  };

  readonly checkout = {
    create: (body: CheckoutRequest) =>
      this.request<CheckoutResponse>("POST", "/v1/checkout", body, {
        ...(body.idempotencyKey ? { "idempotency-key": body.idempotencyKey } : {}),
      }),
  };

  readonly payments = {
    get: (paymentId: string) =>
      this.request<{ payment: PaymentDTO }>("GET", `/v1/payments/${encodeURIComponent(paymentId)}`),
    retry: (paymentId: string) =>
      this.request<{ payment: PaymentDTO }>(
        "POST",
        `/v1/payments/${encodeURIComponent(paymentId)}/retry`,
      ),
    refund: (
      paymentId: string,
      body: { amountMajor: number; reason?: string; destinationPhone?: string },
    ) =>
      this.request<{ payment: PaymentDTO }>(
        "POST",
        `/v1/payments/${encodeURIComponent(paymentId)}/refund`,
        body,
      ),
  };

  readonly products = {
    create: (body: CreateProductRequest) =>
      this.request<{ product: ProductDTO }>("POST", "/v1/products", body),
    list: (merchantId: string, params: { status?: string; limit?: number; cursor?: string } = {}) =>
      this.request<{ products: ProductDTO[]; nextCursor: string | null }>(
        "GET",
        `/v1/products${this.qs({ merchantId, ...params })}`,
      ),
    get: (id: string) =>
      this.request<{ product: ProductDTO }>("GET", `/v1/products/${encodeURIComponent(id)}`),
    adjustStock: (variantId: string, delta: number) =>
      this.request<{ variantId: string; onHand: number; reserved: number }>(
        "POST",
        `/v1/variants/${encodeURIComponent(variantId)}/stock`,
        { delta },
      ),
  };

  readonly orders = {
    list: (merchantId: string, limit = 50) =>
      this.request<{ orders: OrderDTO[] }>("GET", `/v1/orders${this.qs({ merchantId, limit })}`),
    get: (id: string) =>
      this.request<{ order: OrderDTO }>("GET", `/v1/orders/${encodeURIComponent(id)}`),
  };

  /** Poll a payment until it leaves `processing` or the attempt budget runs out. */
  async waitForPayment(
    paymentId: string,
    opts: { intervalMs?: number; attempts?: number } = {},
  ): Promise<PaymentDTO> {
    const interval = opts.intervalMs ?? 3000;
    const attempts = opts.attempts ?? 20;
    let last: PaymentDTO | null = null;
    for (let i = 0; i < attempts; i++) {
      const { payment } = await this.payments.get(paymentId);
      last = payment;
      if (payment.status !== "processing" && payment.status !== "pending") return payment;
      await new Promise((r) => setTimeout(r, interval));
    }
    if (!last) throw new DukastackApiError(504, "TIMEOUT", "Payment status unavailable");
    return last;
  }

  getFeed = (merchantId: string) =>
    this.request<{ version: string; items: FeedItem[] }>(
      "GET",
      `/v1/feed/${encodeURIComponent(merchantId)}/products`,
    );

  private qs(params: Record<string, string | number | undefined>): string {
    const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== "");
    if (entries.length === 0) return "";
    return `?${entries.map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join("&")}`;
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    extraHeaders: Record<string, string> = {},
  ): Promise<T> {
    const headers: Record<string, string> = { Accept: "application/json", ...extraHeaders };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (this.apiKey) headers["x-api-key"] = this.apiKey;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method,
        headers,
        signal: controller.signal,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
      const text = await res.text();
      const json = text ? (JSON.parse(text) as unknown) : {};
      if (!res.ok) {
        const envelope = json as {
          error?: { code?: string; message?: string; details?: Record<string, unknown> };
        };
        throw new DukastackApiError(
          res.status,
          envelope.error?.code ?? "UNKNOWN",
          envelope.error?.message ?? `Request failed with ${res.status}`,
          envelope.error?.details,
        );
      }
      return json as T;
    } finally {
      clearTimeout(timeout);
    }
  }
}
