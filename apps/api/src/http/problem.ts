import { DomainError, type ErrorCode } from "@dukastack/core";
import { ZodError } from "zod";

const STATUS_BY_CODE: Record<ErrorCode, number> = {
  VALIDATION: 400,
  NOT_FOUND: 404,
  CONFLICT: 409,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  RATE_LIMITED: 429,
  IDEMPOTENCY_CONFLICT: 409,
  REPLAY_DETECTED: 409,
  INVALID_SIGNATURE: 401,
  ILLEGAL_TRANSITION: 409,
  INSUFFICIENT_STOCK: 409,
  PROVIDER_ERROR: 502,
  PROVIDER_UNAVAILABLE: 503,
  RECONCILIATION_DISCREPANCY: 409,
  INTERNAL: 500,
};

export interface ErrorEnvelope {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly details?: Record<string, unknown>;
  };
}

export interface MappedError {
  readonly status: number;
  readonly body: ErrorEnvelope;
}

/** Map any thrown value to a safe, typed HTTP problem — never leak internals. */
export function toHttpProblem(error: unknown): MappedError {
  if (error instanceof DomainError) {
    return {
      status: STATUS_BY_CODE[error.code],
      body: { error: { code: error.code, message: error.message, details: { ...error.details } } },
    };
  }
  if (error instanceof ZodError) {
    return {
      status: 400,
      body: {
        error: {
          code: "VALIDATION",
          message: "Request validation failed",
          details: {
            issues: error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
          },
        },
      },
    };
  }
  // Unknown error: 500 with no internal detail.
  return { status: 500, body: { error: { code: "INTERNAL", message: "Internal server error" } } };
}
