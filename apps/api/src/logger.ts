import type { Logger, LogFields } from "@dukastack/core";
import type { AppConfig } from "./config.js";

/**
 * Minimal structural shape shared by pino's `Logger` and Fastify's
 * `FastifyBaseLogger`, so the adapter works with whichever Fastify hands us.
 */
export interface PinoLike {
  debug(obj: object, msg?: string): void;
  info(obj: object, msg?: string): void;
  warn(obj: object, msg?: string): void;
  error(obj: object, msg?: string): void;
  child(bindings: object): PinoLike;
}

/** Adapt a pino-shaped logger to the domain `Logger` port. */
export class PinoLoggerAdapter implements Logger {
  constructor(private readonly pino: PinoLike) {}

  debug(msg: string, fields?: LogFields): void {
    this.pino.debug(fields ?? {}, msg);
  }
  info(msg: string, fields?: LogFields): void {
    this.pino.info(fields ?? {}, msg);
  }
  warn(msg: string, fields?: LogFields): void {
    this.pino.warn(fields ?? {}, msg);
  }
  error(msg: string, fields?: LogFields): void {
    this.pino.error(fields ?? {}, msg);
  }
  child(bindings: LogFields): Logger {
    return new PinoLoggerAdapter(this.pino.child(bindings));
  }
}

/**
 * Pino options for Fastify's built-in logger. Passing options (not a prebuilt
 * instance) keeps Fastify's default logger type intact and applies redaction so
 * secrets/PII never reach the logs (DPA-2019 data minimization).
 */
export function buildLoggerOptions(config: AppConfig): Record<string, unknown> {
  const redact = {
    paths: [
      "req.headers.authorization",
      'req.headers["x-api-key"]',
      "*.consumerSecret",
      "*.passkey",
      "*.securityCredential",
      "*.secretKey",
      "*.password",
    ],
    censor: "[redacted]",
  };
  return {
    level: config.logLevel,
    redact,
    ...(config.env === "development"
      ? { transport: { target: "pino-pretty", options: { colorize: true } } }
      : {}),
  };
}
