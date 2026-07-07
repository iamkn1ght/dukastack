import { describe, it, expect } from "vitest";
import { canTransition, isTerminal, transition } from "../src/index.js";

describe("payment state machine", () => {
  it("allows the happy path pending -> processing -> paid", () => {
    expect(canTransition("pending", "processing")).toBe(true);
    expect(canTransition("processing", "paid")).toBe(true);
  });

  it("allows processing -> failed (timeout/decline) but never paid -> pending", () => {
    expect(canTransition("processing", "failed")).toBe(true);
    expect(canTransition("paid", "pending")).toBe(false);
  });

  it("permits idempotent processing -> processing for STK retry", () => {
    expect(canTransition("processing", "processing")).toBe(true);
  });

  it("forbids resurrecting terminal states", () => {
    expect(canTransition("failed", "paid")).toBe(false);
    expect(canTransition("refunded", "paid")).toBe(false);
    expect(isTerminal("failed")).toBe(true);
    expect(isTerminal("refunded")).toBe(true);
    expect(isTerminal("paid")).toBe(false);
  });

  it("supports the refund ladder paid -> partially_refunded -> refunded", () => {
    expect(canTransition("paid", "partially_refunded")).toBe(true);
    expect(canTransition("partially_refunded", "refunded")).toBe(true);
    expect(canTransition("paid", "refunded")).toBe(true);
  });

  it("returns an IllegalTransitionError result on an illegal move", () => {
    const res = transition("paid", "processing");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("ILLEGAL_TRANSITION");
  });
});
