import { describe, it, expect, beforeEach } from "vitest";
import { normalizeMsisdn, unwrap } from "@dukastack/core";
import {
  CommsService,
  InMemoryMessageSender,
  InMemorySendOnceGuard,
  templates,
} from "../src/index.js";

const to = unwrap(normalizeMsisdn("0712345678"));

describe("templates", () => {
  it("renders a confirmation with merchant, order and amount", () => {
    const body = templates.order_confirmation({
      merchantName: "Njeri Apparel",
      orderNumber: "1042",
      amountText: "KES 1,500",
    });
    expect(body).toContain("Njeri Apparel");
    expect(body).toContain("1042");
    expect(body).toContain("KES 1,500");
  });

  it("pluralizes the abandoned-cart item count", () => {
    expect(
      templates.abandoned_cart({ merchantName: "M", recoveryUrl: "u", itemCount: 1 }),
    ).toContain("1 item");
    expect(
      templates.abandoned_cart({ merchantName: "M", recoveryUrl: "u", itemCount: 3 }),
    ).toContain("3 items");
  });
});

describe("CommsService", () => {
  let sender: InMemoryMessageSender;
  let service: CommsService;

  beforeEach(() => {
    sender = new InMemoryMessageSender();
    service = new CommsService({
      sender,
      guard: new InMemorySendOnceGuard(),
      defaultChannel: "sms",
    });
  });

  it("sends an order confirmation (MSG-1)", async () => {
    const res = await service.sendOrderConfirmation({
      to,
      merchantName: "Njeri Apparel",
      orderNumber: "1042",
      amountText: "KES 1,500",
      reference: "ord_1042",
    });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.value.status).toBe("sent");
    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0]?.templateId).toBe("order_confirmation");
  });

  it("sends exactly one abandoned-cart recovery per cart (MSG-2)", async () => {
    const input = {
      to,
      merchantName: "Njeri Apparel",
      recoveryUrl: "https://njeri.dukastack.shop/cart/abc",
      itemCount: 2,
      reference: "cart_abc",
    };
    const first = await service.sendAbandonedCartRecovery(input);
    const second = await service.sendAbandonedCartRecovery(input);
    expect(first.ok && first.value.status).toBe("sent");
    expect(second.ok && second.value.status).toBe("skipped_duplicate");
    expect(sender.sent).toHaveLength(1); // never spams the customer twice
  });

  it("does not double-send a confirmation for the same order", async () => {
    const input = {
      to,
      merchantName: "M",
      orderNumber: "1",
      amountText: "KES 100",
      reference: "ord_dup",
    };
    await service.sendOrderConfirmation(input);
    const again = await service.sendOrderConfirmation(input);
    expect(again.ok && again.value.status).toBe("skipped_duplicate");
  });

  it("allows multiple distinct delivery updates (MSG-3)", async () => {
    await service.sendDeliveryUpdate({
      to,
      merchantName: "M",
      orderNumber: "1",
      statusText: "dispatched",
      reference: "ord_1",
    });
    await service.sendDeliveryUpdate({
      to,
      merchantName: "M",
      orderNumber: "1",
      statusText: "delivered",
      reference: "ord_1",
    });
    expect(sender.sent).toHaveLength(2);
  });
});
