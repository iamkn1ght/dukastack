import {
  noopLogger,
  ok,
  type DomainError,
  type Logger,
  type Msisdn,
  type Result,
} from "@dukastack/core";
import { templates } from "./templates.js";
import type {
  MessageChannel,
  MessageResult,
  MessageSender,
  OutboundMessage,
  SendOnceGuard,
} from "./types.js";

export type SendOutcome =
  | { readonly status: "sent"; readonly result: MessageResult }
  | { readonly status: "skipped_duplicate" };

export interface CommsServiceDeps {
  readonly sender: MessageSender;
  /** Optional dedupe guard; when omitted, every send is attempted. */
  readonly guard?: SendOnceGuard;
  readonly logger?: Logger;
  readonly defaultChannel?: MessageChannel;
}

export interface OrderConfirmationInput {
  readonly to: Msisdn;
  readonly merchantName: string;
  readonly orderNumber: string;
  readonly amountText: string;
  readonly reference: string;
  readonly channel?: MessageChannel;
}

export interface AbandonedCartInput {
  readonly to: Msisdn;
  readonly merchantName: string;
  readonly recoveryUrl: string;
  readonly itemCount: number;
  readonly reference: string;
  readonly channel?: MessageChannel;
}

export interface DeliveryUpdateInput {
  readonly to: Msisdn;
  readonly merchantName: string;
  readonly orderNumber: string;
  readonly statusText: string;
  readonly reference: string;
  readonly channel?: MessageChannel;
}

/**
 * Conversational-commerce use cases as first-class capabilities (not bolt-ons).
 * Each method renders a versioned template and dispatches through the transport,
 * with a dedupe key so confirmations/recovery messages fire exactly once.
 */
export class CommsService {
  private readonly sender: MessageSender;
  private readonly guard: SendOnceGuard | undefined;
  private readonly logger: Logger;
  private readonly defaultChannel: MessageChannel;

  constructor(deps: CommsServiceDeps) {
    this.sender = deps.sender;
    this.guard = deps.guard;
    this.logger = deps.logger ?? noopLogger;
    this.defaultChannel = deps.defaultChannel ?? "sms";
  }

  /** MSG-1: fire once when a payment settles. */
  async sendOrderConfirmation(
    input: OrderConfirmationInput,
  ): Promise<Result<SendOutcome, DomainError>> {
    return this.dispatch(`order_confirmation:${input.reference}`, {
      to: input.to,
      channel: input.channel ?? this.defaultChannel,
      templateId: "order_confirmation",
      reference: input.reference,
      body: templates.order_confirmation({
        merchantName: input.merchantName,
        orderNumber: input.orderNumber,
        amountText: input.amountText,
      }),
    });
  }

  /** MSG-2: exactly one recovery message per abandoned cart. */
  async sendAbandonedCartRecovery(
    input: AbandonedCartInput,
  ): Promise<Result<SendOutcome, DomainError>> {
    return this.dispatch(`abandoned_cart:${input.reference}`, {
      to: input.to,
      channel: input.channel ?? this.defaultChannel,
      templateId: "abandoned_cart",
      reference: input.reference,
      body: templates.abandoned_cart({
        merchantName: input.merchantName,
        recoveryUrl: input.recoveryUrl,
        itemCount: input.itemCount,
      }),
    });
  }

  /** MSG-3: delivery/status update hook (scaffolded for Itafika). */
  async sendDeliveryUpdate(input: DeliveryUpdateInput): Promise<Result<SendOutcome, DomainError>> {
    return this.dispatch(`delivery_update:${input.reference}:${input.statusText}`, {
      to: input.to,
      channel: input.channel ?? this.defaultChannel,
      templateId: "delivery_update",
      reference: input.reference,
      body: templates.delivery_update({
        merchantName: input.merchantName,
        orderNumber: input.orderNumber,
        statusText: input.statusText,
      }),
    });
  }

  private async dispatch(
    dedupeKey: string,
    message: OutboundMessage,
  ): Promise<Result<SendOutcome, DomainError>> {
    if (this.guard) {
      const first = await this.guard.firstSend(dedupeKey);
      if (!first) {
        this.logger.info("comms.skipped_duplicate", { dedupeKey });
        return ok({ status: "skipped_duplicate" });
      }
    }
    const res = await this.sender.send(message);
    if (!res.ok) {
      this.logger.warn("comms.send_failed", { dedupeKey, code: res.error.code });
      return res;
    }
    this.logger.info("comms.sent", { dedupeKey, messageId: res.value.messageId });
    return ok({ status: "sent", result: res.value });
  }
}
