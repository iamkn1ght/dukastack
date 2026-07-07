import { IllegalTransitionError, err, ok, type Result } from "@dukastack/core";
import type { PaymentStatus } from "./types.js";

/**
 * The single authority on legal payment transitions. Encoded as an explicit
 * adjacency map so an illegal move (e.g. `paid -> pending`, or re-failing a
 * settled payment) is impossible by construction — this is what makes
 * double-charges and orphaned orders unrepresentable rather than merely unlikely.
 */
const TRANSITIONS: Readonly<Record<PaymentStatus, readonly PaymentStatus[]>> = {
  pending: ["processing", "failed"],
  // `processing -> processing` supports idempotent retry of a timed-out STK push.
  processing: ["processing", "paid", "failed"],
  paid: ["partially_refunded", "refunded"],
  partially_refunded: ["partially_refunded", "refunded"],
  failed: [],
  refunded: [],
};

const TERMINAL: ReadonlySet<PaymentStatus> = new Set(["failed", "refunded"]);

export function canTransition(from: PaymentStatus, to: PaymentStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function isTerminal(status: PaymentStatus): boolean {
  return TERMINAL.has(status);
}

/**
 * Guarded transition. Returns the target status on success or an
 * `IllegalTransitionError` — callers thread this through `Result`, they never
 * mutate status directly.
 */
export function transition(
  from: PaymentStatus,
  to: PaymentStatus,
): Result<PaymentStatus, IllegalTransitionError> {
  if (!canTransition(from, to)) {
    return err(new IllegalTransitionError(from, to, "payment"));
  }
  return ok(to);
}

export const paymentTransitions = TRANSITIONS;
