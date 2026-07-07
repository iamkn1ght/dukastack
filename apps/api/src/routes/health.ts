import type { FastifyInstance } from "fastify";
import type { Container } from "../container.js";

/** Liveness/readiness for uptime monitors and load balancers (FND-4). */
export function registerHealthRoutes(app: FastifyInstance, container: Container): void {
  app.get("/health", async () => ({ status: "ok" }));

  app.get("/health/ready", async () => ({
    status: "ready",
    region: container.config.mpesa.environment === "production" ? "eu-west-1" : "sandbox",
    persistence: container.persistence,
    providers: {
      mpesa: true,
      paystack: container.config.paystack !== undefined,
    },
    takeRateBps: container.config.takeRateBps,
  }));
}
