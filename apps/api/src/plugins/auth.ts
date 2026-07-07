import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { safeEqual } from "@dukastack/core";

declare module "fastify" {
  interface FastifyRequest {
    /** Set once an API key is validated; identifies the calling merchant/agency. */
    apiKeyId?: string;
  }
}

/**
 * Server-to-server API-key auth for admin/agency surfaces. Keys are compared in
 * constant time. Public storefront reads and provider webhooks authenticate
 * differently (open reads / signature+token) and do not use this guard.
 */
export function makeApiKeyGuard(apiKeys: readonly string[]) {
  return async function apiKeyGuard(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const header = request.headers["x-api-key"];
    const presented = Array.isArray(header) ? header[0] : header;
    if (!presented) {
      reply.status(401).send({ error: { code: "UNAUTHORIZED", message: "Missing API key" } });
      return;
    }
    const match = apiKeys.some((key) => safeEqual(key, presented));
    if (!match) {
      reply.status(401).send({ error: { code: "UNAUTHORIZED", message: "Invalid API key" } });
      return;
    }
    // Store a stable, non-secret identifier (prefix) for audit logs.
    request.apiKeyId = presented.slice(0, 8);
  };
}

export function registerRequestId(app: FastifyInstance): void {
  app.addHook("onRequest", async (request, reply) => {
    const incoming = request.headers["x-request-id"];
    const id = (Array.isArray(incoming) ? incoming[0] : incoming) ?? request.id;
    reply.header("x-request-id", id);
  });
}
