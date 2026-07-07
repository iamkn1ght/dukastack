/**
 * Domain error taxonomy.
 *
 * Every failure carries a stable, machine-readable `code` (used for API error
 * envelopes and client branching) and an optional `details` bag. `DomainError`
 * never leaks provider internals or PII into `message` — callers decide what to
 * surface. HTTP mapping lives at the API edge, not in the domain.
 */
export type ErrorCode =
  | "VALIDATION"
  | "NOT_FOUND"
  | "CONFLICT"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "RATE_LIMITED"
  | "IDEMPOTENCY_CONFLICT"
  | "REPLAY_DETECTED"
  | "INVALID_SIGNATURE"
  | "ILLEGAL_TRANSITION"
  | "INSUFFICIENT_STOCK"
  | "PROVIDER_ERROR"
  | "PROVIDER_UNAVAILABLE"
  | "RECONCILIATION_DISCREPANCY"
  | "INTERNAL";

export interface DomainErrorOptions {
  readonly details?: Readonly<Record<string, unknown>>;
  readonly cause?: unknown;
  /** True when a transient retry could plausibly succeed (network, 5xx, timeouts). */
  readonly retryable?: boolean;
}

export class DomainError extends Error {
  readonly code: ErrorCode;
  readonly details: Readonly<Record<string, unknown>>;
  readonly retryable: boolean;

  constructor(code: ErrorCode, message: string, options: DomainErrorOptions = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = "DomainError";
    this.code = code;
    this.details = options.details ?? {};
    this.retryable = options.retryable ?? false;
  }

  toJSON(): { code: ErrorCode; message: string; details: Record<string, unknown> } {
    return { code: this.code, message: this.message, details: { ...this.details } };
  }
}

export class ValidationError extends DomainError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super("VALIDATION", message, details === undefined ? {} : { details });
    this.name = "ValidationError";
  }
}

export class NotFoundError extends DomainError {
  constructor(entity: string, id: string) {
    super("NOT_FOUND", `${entity} not found`, { details: { entity, id } });
    this.name = "NotFoundError";
  }
}

export class ConflictError extends DomainError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super("CONFLICT", message, details === undefined ? {} : { details });
    this.name = "ConflictError";
  }
}

export class IllegalTransitionError extends DomainError {
  constructor(from: string, to: string, entity = "entity") {
    super("ILLEGAL_TRANSITION", `Illegal ${entity} transition: ${from} -> ${to}`, {
      details: { from, to, entity },
    });
    this.name = "IllegalTransitionError";
  }
}

export class InsufficientStockError extends DomainError {
  constructor(variantId: string, requested: number, available: number) {
    super("INSUFFICIENT_STOCK", "Insufficient stock for variant", {
      details: { variantId, requested, available },
    });
    this.name = "InsufficientStockError";
  }
}

export class ProviderError extends DomainError {
  constructor(message: string, options: DomainErrorOptions = {}) {
    super("PROVIDER_ERROR", message, options);
    this.name = "ProviderError";
  }
}

/** Narrowing helper so callers can branch on `DomainError` without `instanceof` chains. */
export const isDomainError = (value: unknown): value is DomainError => value instanceof DomainError;
