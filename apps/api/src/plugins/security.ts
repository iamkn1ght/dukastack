import type { FastifyInstance } from "fastify";
import helmet from "@fastify/helmet";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import type { AppConfig } from "../config.js";

/**
 * Baseline hardening: security headers (helmet), a strict CORS allowlist, and a
 * global rate limit. Payment mutation/webhook routes layer tighter, per-route
 * limits on top of this floor.
 */
export async function registerSecurity(app: FastifyInstance, config: AppConfig): Promise<void> {
  await app.register(helmet, { contentSecurityPolicy: false });

  await app.register(cors, {
    origin: config.corsOrigins.length > 0 ? config.corsOrigins : false,
    methods: ["GET", "POST", "PUT", "DELETE"],
    allowedHeaders: ["Content-Type", "x-api-key", "x-request-id", "idempotency-key"],
    maxAge: 600,
  });

  await app.register(rateLimit, {
    global: true,
    max: 300,
    timeWindow: "1 minute",
    // Rate-limit keys prefer the authenticated API key, else the source IP.
    keyGenerator: (req) => {
      const key = req.headers["x-api-key"];
      return (Array.isArray(key) ? key[0] : key) ?? req.ip;
    },
  });
}
