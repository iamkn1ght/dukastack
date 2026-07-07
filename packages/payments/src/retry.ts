import { isDomainError, type DomainError, type Result } from "@dukastack/core";

export interface RetryOptions {
  /** Number of retries AFTER the first attempt (so total attempts = retries + 1). */
  readonly retries: number;
  readonly baseDelayMs: number;
  readonly maxDelayMs: number;
  /** Apply full-jitter to spread retries and avoid thundering herds. Default true. */
  readonly jitter?: boolean;
}

export interface RetryDeps {
  readonly sleep?: (ms: number) => Promise<void>;
  /** Injectable RNG for deterministic tests; returns [0,1). */
  readonly random?: () => number;
}

const realSleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/**
 * Deterministic backoff: exponential, capped, optionally full-jittered. Kept pure
 * so the schedule is unit-testable without waiting on real time.
 */
export function computeBackoff(
  attempt: number,
  opts: RetryOptions,
  random: () => number = Math.random,
): number {
  const exp = Math.min(opts.maxDelayMs, opts.baseDelayMs * 2 ** attempt);
  if (opts.jitter === false) return exp;
  // Full jitter: uniform in [0, exp].
  return Math.floor(random() * exp);
}

/**
 * Run an operation that returns a `Result`, retrying only on `retryable`
 * DomainErrors (network, 5xx, timeout). Non-retryable errors (validation,
 * declines) fail fast — we never retry a payment the bank already rejected.
 * The operation itself must be idempotent (guaranteed by the idempotency key).
 */
export async function withRetry<T>(
  operation: (attempt: number) => Promise<Result<T, DomainError>>,
  opts: RetryOptions,
  deps: RetryDeps = {},
): Promise<Result<T, DomainError>> {
  const sleep = deps.sleep ?? realSleep;
  const random = deps.random ?? Math.random;

  let last: Result<T, DomainError> | undefined;
  for (let attempt = 0; attempt <= opts.retries; attempt++) {
    last = await operation(attempt);
    if (last.ok) return last;
    const retryable = isDomainError(last.error) && last.error.retryable;
    if (!retryable || attempt === opts.retries) return last;
    await sleep(computeBackoff(attempt, opts, random));
  }
  // Unreachable given retries >= 0, but keeps the type total.
  return last as Result<T, DomainError>;
}
