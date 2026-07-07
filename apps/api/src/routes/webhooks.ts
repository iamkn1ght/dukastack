import type { FastifyInstance, FastifyRequest } from "fastify";
import type { Container } from "../container.js";

interface RawRequest extends FastifyRequest {
  rawBody?: string;
}

/**
 * Provider webhooks. These are UNAUTHENTICATED at the HTTP layer (the provider
 * cannot present our API key) — authenticity is enforced *inside* the payment
 * service via signature/token verification and replay protection. We always
 * reply 200 to a well-formed-but-unactionable callback so the provider does not
 * hammer us with retries; genuine auth failures return 401.
 */
export function registerWebhookRoutes(app: FastifyInstance, container: Container): void {
  const { payments } = container;

  // M-Pesa STK result — token carried on the path (Daraja can't sign bodies).
  app.post("/webhooks/mpesa/stk/:token", async (request: RawRequest, reply) => {
    const { token } = request.params as { token: string };
    const res = await payments.handleCallback("mpesa", {
      rawBody: request.rawBody ?? JSON.stringify(request.body ?? {}),
      headers: request.headers as Record<string, string | undefined>,
      pathToken: token,
      ...(request.ip ? { sourceIp: request.ip } : {}),
    });
    if (!res.ok) {
      // Bad token/forgery → 401; unknown payment → still ack to stop retries.
      const status = res.error.code === "NOT_FOUND" ? 200 : 401;
      reply.status(status).send({ received: true });
      return;
    }
    // Daraja expects this exact acknowledgement shape.
    reply.status(200).send({ ResultCode: 0, ResultDesc: "Accepted" });
  });

  // M-Pesa B2C refund result — confirms an async refund (PAY-5).
  app.post("/webhooks/mpesa/b2c/result", async (request: RawRequest, reply) => {
    const body = (request.body ?? {}) as {
      Result?: {
        ResultCode?: number;
        ConversationID?: string;
        ReferenceData?: { ReferenceItem?: { Value?: string } };
      };
    };
    const result = body.Result;
    if (result?.ConversationID) {
      const paymentId = result.ReferenceData?.ReferenceItem?.Value;
      if (paymentId) {
        await payments.confirmRefund(paymentId, result.ConversationID, result.ResultCode === 0);
      }
    }
    reply.status(200).send({ ResultCode: 0, ResultDesc: "Accepted" });
  });

  // Paystack card webhook — HMAC-SHA512 verified inside the provider.
  app.post("/webhooks/paystack", async (request: RawRequest, reply) => {
    const res = await payments.handleCallback("paystack", {
      rawBody: request.rawBody ?? JSON.stringify(request.body ?? {}),
      headers: request.headers as Record<string, string | undefined>,
    });
    if (!res.ok) {
      const status = res.error.code === "NOT_FOUND" ? 200 : 401;
      reply.status(status).send({ received: true });
      return;
    }
    reply.status(200).send({ received: true });
  });
}
