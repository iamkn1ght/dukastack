import type { FastifyInstance } from "fastify";
import { Money, NotFoundError, ValidationError, isErr, normalizeMsisdn } from "@dukastack/core";
import { CheckoutSchema, RefundSchema } from "../http/schemas.js";
import { serializeOrder, serializePayment } from "../http/serializers.js";
import type { RouteDeps } from "./catalog.js";

/**
 * On-site checkout, payment status polling and retry (STF-2/STF-3, PAY-4) plus
 * the admin refund endpoint (PAY-5). Checkout is public (storefront-facing);
 * refunds require an API key.
 */
export function registerCheckoutRoutes(app: FastifyInstance, deps: RouteDeps): void {
  const { checkout, payments, orders, paymentRepo } = deps.container;

  // Tighter rate limit on the payment-initiation endpoint.
  app.post(
    "/v1/checkout",
    { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const body = CheckoutSchema.parse(request.body);

      let customerMsisdn;
      if (body.method === "mpesa") {
        if (!body.customerPhone) throw new ValidationError("customerPhone is required for M-Pesa");
        const normalized = normalizeMsisdn(body.customerPhone);
        if (isErr(normalized)) throw normalized.error;
        customerMsisdn = normalized.value;
      }

      const idempotencyHeader = request.headers["idempotency-key"];
      const idempotencyKey =
        body.idempotencyKey ??
        (Array.isArray(idempotencyHeader) ? idempotencyHeader[0] : idempotencyHeader);

      const res = await checkout.createCheckout({
        merchantId: body.merchantId,
        merchantName: body.merchantName,
        method: body.method,
        lines: body.lines,
        ...(customerMsisdn !== undefined ? { customerMsisdn } : {}),
        ...(body.customerEmail !== undefined ? { customerEmail: body.customerEmail } : {}),
        ...(idempotencyKey !== undefined ? { idempotencyKey } : {}),
      });
      if (!res.ok) throw res.error;

      reply.status(201).send({
        order: serializeOrder(res.value.order, res.value.payment),
        payment: serializePayment(res.value.payment),
      });
    },
  );

  // Public payment-status polling (id is unguessable).
  app.get("/v1/payments/:id", async (request) => {
    const { id } = request.params as { id: string };
    const payment = await paymentRepo.findById(id);
    if (!payment) throw new NotFoundError("Payment", id);
    return { payment: serializePayment(payment) };
  });

  // Retry a timed-out STK push (idempotent — never double charges).
  app.post(
    "/v1/payments/:id/retry",
    { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
    async (request) => {
      const { id } = request.params as { id: string };
      const res = await payments.retryStk(id);
      if (!res.ok) throw res.error;
      return { payment: serializePayment(res.value) };
    },
  );

  // Refund (admin, API key).
  app.post("/v1/payments/:id/refund", { preHandler: deps.apiKeyGuard }, async (request) => {
    const { id } = request.params as { id: string };
    const body = RefundSchema.parse(request.body);
    const payment = await paymentRepo.findById(id);
    if (!payment) throw new NotFoundError("Payment", id);

    const amount = Money.of(body.amountMajor, payment.amount.currency);
    let destinationMsisdn;
    if (body.destinationPhone) {
      const normalized = normalizeMsisdn(body.destinationPhone);
      if (isErr(normalized)) throw normalized.error;
      destinationMsisdn = normalized.value;
    }
    const res = await payments.refundPayment(id, amount, {
      ...(body.reason !== undefined ? { reason: body.reason } : {}),
      ...(destinationMsisdn !== undefined ? { destinationMsisdn } : {}),
    });
    if (!res.ok) throw res.error;
    return { payment: serializePayment(res.value) };
  });

  // Orders (admin).
  app.get("/v1/orders", { preHandler: deps.apiKeyGuard }, async (request) => {
    const { merchantId, limit } = request.query as { merchantId?: string; limit?: string };
    if (!merchantId) throw new ValidationError("merchantId query parameter is required");
    const list = await orders.listByMerchant(merchantId, Math.min(Number(limit) || 50, 100));
    const withPayments = await Promise.all(
      list.map(async (o) => serializeOrder(o, await paymentRepo.findByOrderId(o.id))),
    );
    return { orders: withPayments };
  });

  app.get("/v1/orders/:id", { preHandler: deps.apiKeyGuard }, async (request) => {
    const { id } = request.params as { id: string };
    const order = await orders.findById(id);
    if (!order) throw new NotFoundError("Order", id);
    return { order: serializeOrder(order, await paymentRepo.findByOrderId(id)) };
  });
}
