import {
  ProviderError,
  err,
  ok,
  systemClock,
  type Clock,
  type DomainError,
  type Result,
} from "@dukastack/core";
import type { HttpClient } from "../../http.js";
import type {
  B2CAccepted,
  B2CRequest,
  DarajaConfig,
  OAuthTokenResponse,
  StkPushError,
  StkPushRequest,
  StkPushSuccess,
} from "./daraja-types.js";

const BASE_URLS: Record<DarajaConfig["environment"], string> = {
  sandbox: "https://sandbox.safaricom.co.ke",
  production: "https://api.safaricom.co.ke",
};

/** Nairobi is UTC+3 with no DST — Daraja timestamps are always East Africa Time. */
const EAT_OFFSET_MS = 3 * 60 * 60 * 1000;

/** `YYYYMMDDHHMMSS` in EAT, as Daraja's password derivation requires. */
export function darajaTimestamp(clock: Clock): string {
  const eat = new Date(clock.nowMs() + EAT_OFFSET_MS);
  const p = (n: number, w = 2): string => n.toString().padStart(w, "0");
  return (
    `${eat.getUTCFullYear()}` +
    `${p(eat.getUTCMonth() + 1)}${p(eat.getUTCDate())}` +
    `${p(eat.getUTCHours())}${p(eat.getUTCMinutes())}${p(eat.getUTCSeconds())}`
  );
}

/** STK password = base64(shortcode + passkey + timestamp). */
export function stkPassword(shortcode: string, passkey: string, timestamp: string): string {
  return Buffer.from(`${shortcode}${passkey}${timestamp}`, "utf8").toString("base64");
}

interface CachedToken {
  readonly token: string;
  readonly expiresAtMs: number;
}

/**
 * Low-level Daraja client. Owns OAuth token caching, STK push and B2C payment.
 * Framework- and HTTP-agnostic (takes an `HttpClient`), so it is fully testable
 * without touching the network.
 */
export class DarajaClient {
  private readonly baseUrl: string;
  private cachedToken: CachedToken | null = null;

  constructor(
    private readonly config: DarajaConfig,
    private readonly http: HttpClient,
    private readonly clock: Clock = systemClock,
  ) {
    this.baseUrl = BASE_URLS[config.environment];
  }

  /** Fetch (and cache) an OAuth token, refreshing ~60s before expiry. */
  async getAccessToken(): Promise<Result<string, DomainError>> {
    if (this.cachedToken && this.cachedToken.expiresAtMs - 60_000 > this.clock.nowMs()) {
      return ok(this.cachedToken.token);
    }
    const basic = Buffer.from(
      `${this.config.consumerKey}:${this.config.consumerSecret}`,
      "utf8",
    ).toString("base64");

    const res = await this.http.request({
      method: "GET",
      url: `${this.baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
      headers: { Authorization: `Basic ${basic}` },
    });
    if (!res.ok) return res;
    if (res.value.status !== 200) {
      return err(
        new ProviderError("Daraja OAuth failed", { details: { status: res.value.status } }),
      );
    }
    const parsed = safeJson<OAuthTokenResponse>(res.value.body);
    if (!parsed || !parsed.access_token) {
      return err(new ProviderError("Daraja OAuth returned no token"));
    }
    const ttlMs = (Number(parsed.expires_in) || 3599) * 1000;
    this.cachedToken = { token: parsed.access_token, expiresAtMs: this.clock.nowMs() + ttlMs };
    return ok(parsed.access_token);
  }

  async stkPush(body: StkPushRequest): Promise<Result<StkPushSuccess, DomainError>> {
    const token = await this.getAccessToken();
    if (!token.ok) return token;

    const res = await this.http.request({
      method: "POST",
      url: `${this.baseUrl}/mpesa/stkpush/v1/processrequest`,
      headers: { Authorization: `Bearer ${token.value}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) return res;

    const json = safeJson<StkPushSuccess & StkPushError>(res.value.body);
    if (res.value.status >= 500) {
      return err(new ProviderError("Daraja STK push upstream error", { retryable: true }));
    }
    if (!json) {
      return err(new ProviderError("Daraja STK push returned unparseable body"));
    }
    if (json.ResponseCode === "0" && json.CheckoutRequestID) {
      return ok(json);
    }
    return err(
      new ProviderError(json.errorMessage ?? json.ResponseDescription ?? "STK push rejected", {
        details: { errorCode: json.errorCode, responseCode: json.ResponseCode },
      }),
    );
  }

  async b2cPayment(body: B2CRequest): Promise<Result<B2CAccepted, DomainError>> {
    const token = await this.getAccessToken();
    if (!token.ok) return token;

    const res = await this.http.request({
      method: "POST",
      url: `${this.baseUrl}/mpesa/b2c/v1/paymentrequest`,
      headers: { Authorization: `Bearer ${token.value}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) return res;
    if (res.value.status >= 500) {
      return err(new ProviderError("Daraja B2C upstream error", { retryable: true }));
    }
    const json = safeJson<B2CAccepted>(res.value.body);
    if (json && json.ResponseCode === "0") return ok(json);
    return err(
      new ProviderError("Daraja B2C request rejected", {
        details: { body: res.value.body.slice(0, 200) },
      }),
    );
  }
}

function safeJson<T>(body: string): T | null {
  try {
    return JSON.parse(body) as T;
  } catch {
    return null;
  }
}
