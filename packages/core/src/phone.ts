import { err, ok, type Result } from "./result.js";
import { ValidationError } from "./errors.js";

/**
 * A validated Kenyan mobile number in Safaricom MSISDN form: `2547XXXXXXXX` or
 * `2541XXXXXXXX` (12 digits, no `+`). Branded so an un-normalized string can
 * never be passed where Daraja expects an MSISDN.
 */
export type Msisdn = string & { readonly __brand: "Msisdn" };

const MSISDN_PATTERN = /^254(7|1)\d{8}$/;

/**
 * Normalize any common Kenyan input shape to canonical MSISDN.
 *
 * Accepts: `0712345678`, `712345678`, `+254712345678`, `254712345678`,
 * `0110000000`, and separator-formatted variants. Rejects everything else with a
 * `ValidationError` rather than guessing.
 */
export function normalizeMsisdn(input: string): Result<Msisdn, ValidationError> {
  if (typeof input !== "string" || input.trim() === "") {
    return err(new ValidationError("Phone number is required"));
  }

  // Keep digits only; drop `+`, spaces, dashes, parentheses.
  let digits = input.replace(/[^\d]/g, "");

  if (digits.startsWith("254") && digits.length === 12) {
    // already canonical
  } else if (digits.startsWith("0") && digits.length === 10) {
    digits = `254${digits.slice(1)}`;
  } else if (digits.length === 9 && (digits.startsWith("7") || digits.startsWith("1"))) {
    digits = `254${digits}`;
  } else if (digits.startsWith("254") && digits.length > 12) {
    // Occasionally a leading 0 sneaks in after the country code: 2540712...
    digits = `254${digits.slice(3).replace(/^0/, "")}`;
  }

  if (!MSISDN_PATTERN.test(digits)) {
    return err(
      new ValidationError("Not a valid Kenyan mobile number", {
        // Redact the subscriber portion in error details (PII minimization).
        received: maskMsisdn(input),
      }),
    );
  }

  return ok(digits as Msisdn);
}

export function isMsisdn(value: string): value is Msisdn {
  return MSISDN_PATTERN.test(value);
}

/**
 * Mask for logs/receipts: keep country code + operator prefix and last 3 digits,
 * hide the rest. e.g. `254712345678` -> `2547*****678`. DPA-2019 data minimization.
 */
export function maskMsisdn(input: string): string {
  const digits = input.replace(/[^\d]/g, "");
  if (digits.length < 6) return "***";
  return `${digits.slice(0, 4)}${"*".repeat(Math.max(0, digits.length - 7))}${digits.slice(-3)}`;
}
