import { ProviderError, type DomainError } from "./errors.js";
import { ok, err, type Result } from "./result.js";

export interface HttpRequest {
  readonly method: "GET" | "POST" | "PUT" | "DELETE";
  readonly url: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly body?: string;
  readonly timeoutMs?: number;
}

export interface HttpResponse {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
}

/**
 * HTTP port. Adapters (payments providers, comms senders) depend on this, never
 * on `fetch` directly, so every network call is mockable and every timeout/DNS
 * failure surfaces as a typed, retryable `DomainError` rather than a thrown surprise.
 */
export interface HttpClient {
  request(req: HttpRequest): Promise<Result<HttpResponse, DomainError>>;
}

const DEFAULT_TIMEOUT_MS = 15_000;

/** Production HTTP client over the platform `fetch`, with hard timeouts. */
export class FetchHttpClient implements HttpClient {
  constructor(private readonly defaultTimeoutMs = DEFAULT_TIMEOUT_MS) {}

  async request(req: HttpRequest): Promise<Result<HttpResponse, DomainError>> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), req.timeoutMs ?? this.defaultTimeoutMs);
    try {
      const init: RequestInit = { method: req.method, signal: controller.signal };
      if (req.headers) init.headers = req.headers as Record<string, string>;
      if (req.body !== undefined) init.body = req.body;
      const res = await fetch(req.url, init);
      const body = await res.text();
      const headers: Record<string, string> = {};
      res.headers.forEach((v, k) => (headers[k] = v));
      return ok({ status: res.status, headers, body });
    } catch (cause) {
      const aborted = cause instanceof Error && cause.name === "AbortError";
      return err(
        new ProviderError(aborted ? "Upstream request timed out" : "Upstream request failed", {
          retryable: true,
          cause,
        }),
      );
    } finally {
      clearTimeout(timeout);
    }
  }
}
