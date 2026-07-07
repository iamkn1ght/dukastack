/**
 * A typed `Result` for domain operations that can fail in expected ways.
 *
 * Domain and application code returns `Result` instead of throwing for expected
 * failures (validation, state-machine violations, provider rejections). Throwing
 * is reserved for genuinely exceptional, programmer-error conditions. This keeps
 * error paths explicit in the type system and impossible to silently ignore.
 */
export type Result<T, E = Error> = Ok<T> | Err<E>;

export interface Ok<T> {
  readonly ok: true;
  readonly value: T;
}

export interface Err<E> {
  readonly ok: false;
  readonly error: E;
}

export const ok = <T>(value: T): Ok<T> => ({ ok: true, value });

export const err = <E>(error: E): Err<E> => ({ ok: false, error });

export const isOk = <T, E>(result: Result<T, E>): result is Ok<T> => result.ok;

export const isErr = <T, E>(result: Result<T, E>): result is Err<E> => !result.ok;

/** Map the success value, leaving errors untouched. */
export const mapResult = <T, U, E>(result: Result<T, E>, fn: (value: T) => U): Result<U, E> =>
  result.ok ? ok(fn(result.value)) : result;

/**
 * Unwrap a success value or throw. Use only at boundaries where a failure is a
 * true invariant violation (e.g. after you have already asserted `isOk`), never
 * as a shortcut around handling expected errors.
 */
export const unwrap = <T, E>(result: Result<T, E>): T => {
  if (result.ok) return result.value;
  throw result.error instanceof Error
    ? result.error
    : new Error(`Called unwrap on an Err: ${String(result.error)}`);
};
