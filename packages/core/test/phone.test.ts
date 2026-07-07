import { describe, it, expect } from "vitest";
import { normalizeMsisdn, isMsisdn, maskMsisdn, isOk, isErr, unwrap } from "../src/index.js";

describe("normalizeMsisdn", () => {
  it.each([
    ["0712345678", "254712345678"],
    ["712345678", "254712345678"],
    ["+254712345678", "254712345678"],
    ["254712345678", "254712345678"],
    ["0110000000", "254110000000"],
    ["+254 712 345 678", "254712345678"],
    ["0712-345-678", "254712345678"],
  ])("normalizes %s -> %s", (input, expected) => {
    const result = normalizeMsisdn(input);
    expect(isOk(result)).toBe(true);
    expect(unwrap(result)).toBe(expected);
  });

  it.each(["", "   ", "12345", "0812345678", "25471234567", "notaphone", "254712345"])(
    "rejects invalid input %s",
    (input) => {
      expect(isErr(normalizeMsisdn(input))).toBe(true);
    },
  );

  it("does not leak the full number in the validation error", () => {
    const result = normalizeMsisdn("0812345678");
    if (isErr(result)) {
      expect(JSON.stringify(result.error.details)).not.toContain("812345678");
    }
  });
});

describe("isMsisdn", () => {
  it("guards canonical form only", () => {
    expect(isMsisdn("254712345678")).toBe(true);
    expect(isMsisdn("0712345678")).toBe(false);
  });
});

describe("maskMsisdn", () => {
  it("keeps prefix and last 3 digits, hides the middle", () => {
    expect(maskMsisdn("254712345678")).toBe("2547*****678");
  });
});
