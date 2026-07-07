import {
  ProviderError,
  err,
  ok,
  type DomainError,
  type HttpClient,
  type Result,
} from "@dukastack/core";
import type { MessageResult, MessageSender, OutboundMessage, SendOnceGuard } from "./types.js";

export interface TodokuConfig {
  readonly apiBase: string;
  readonly apiKey: string;
  readonly defaultSender: string;
}

interface TodokuResponse {
  readonly id: string;
  readonly status?: string;
}

/**
 * Todoku transport adapter (KMV's shared messaging rail). Sends over SMS or
 * WhatsApp via a single API. Network errors are typed + retryable so the caller
 * can decide whether a confirmation is worth retrying.
 */
export class TodokuSender implements MessageSender {
  constructor(
    private readonly config: TodokuConfig,
    private readonly http: HttpClient,
  ) {}

  async send(message: OutboundMessage): Promise<Result<MessageResult, DomainError>> {
    const res = await this.http.request({
      method: "POST",
      url: `${this.config.apiBase}/v1/messages`,
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        channel: message.channel,
        to: message.to,
        message: message.body,
        sender: this.config.defaultSender,
        reference: message.reference,
      }),
    });
    if (!res.ok) return res;
    if (res.value.status >= 500) {
      return err(new ProviderError("Todoku upstream error", { retryable: true }));
    }
    if (res.value.status >= 400) {
      return err(
        new ProviderError("Todoku rejected the message", { details: { status: res.value.status } }),
      );
    }
    let parsed: TodokuResponse | null = null;
    try {
      parsed = JSON.parse(res.value.body) as TodokuResponse;
    } catch {
      parsed = null;
    }
    if (!parsed?.id) return err(new ProviderError("Todoku returned no message id"));
    return ok({ messageId: parsed.id, channel: message.channel, status: "queued" });
  }
}

/** In-memory sender for dev/tests — captures everything it was asked to send. */
export class InMemoryMessageSender implements MessageSender {
  readonly sent: OutboundMessage[] = [];
  private seq = 0;

  async send(message: OutboundMessage): Promise<Result<MessageResult, DomainError>> {
    this.sent.push(message);
    this.seq += 1;
    return ok({ messageId: `msg_mem_${this.seq}`, channel: message.channel, status: "queued" });
  }
}

/** In-memory send-once guard (Postgres unique index / Redis SETNX in prod). */
export class InMemorySendOnceGuard implements SendOnceGuard {
  private readonly seen = new Set<string>();

  async firstSend(key: string): Promise<boolean> {
    if (this.seen.has(key)) return false;
    this.seen.add(key);
    return true;
  }
}
