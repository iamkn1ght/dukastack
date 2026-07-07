import type { DomainError, Msisdn, Result } from "@dukastack/core";

export type MessageChannel = "sms" | "whatsapp";

export type TemplateId =
  | "order_confirmation" // MSG-1
  | "abandoned_cart" // MSG-2
  | "delivery_update"; // MSG-3

export interface OutboundMessage {
  readonly to: Msisdn;
  readonly channel: MessageChannel;
  readonly body: string;
  readonly templateId: TemplateId;
  /** Business reference (orderId/cartId) — carried through for tracing + dedupe. */
  readonly reference: string;
}

export interface MessageResult {
  readonly messageId: string;
  readonly channel: MessageChannel;
  readonly status: "queued" | "sent" | "failed";
}

/** Transport port (Todoku or any SMS/WhatsApp gateway). */
export interface MessageSender {
  send(message: OutboundMessage): Promise<Result<MessageResult, DomainError>>;
}

/**
 * "Send at most once" guard. Enforces MSG-2's "one recovery message" and stops
 * duplicate order confirmations when a callback is (safely) processed twice.
 */
export interface SendOnceGuard {
  firstSend(key: string): Promise<boolean>;
}
