import type { FastifyInstance } from "fastify";
import { toHttpProblem } from "../http/problem.js";

/**
 * Central error boundary. Domain errors map to their HTTP status; validation
 * errors to 400; everything else to a body-less 500 (with the real error logged
 * server-side). Also normalizes Fastify's own 404/429 into our envelope shape.
 */
export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error, request, reply) => {
    // Fastify rate-limit sets statusCode 429 on its error.
    if ((error as { statusCode?: number }).statusCode === 429) {
      reply.status(429).send({
        error: { code: "RATE_LIMITED", message: "Too many requests, please slow down." },
      });
      return;
    }
    const mapped = toHttpProblem(error);
    if (mapped.status >= 500) {
      request.log.error({ err: error }, "unhandled_error");
    } else {
      request.log.warn({ code: mapped.body.error.code }, "request_error");
    }
    reply.status(mapped.status).send(mapped.body);
  });

  app.setNotFoundHandler((request, reply) => {
    reply.status(404).send({
      error: { code: "NOT_FOUND", message: `No route for ${request.method} ${request.url}` },
    });
  });
}
