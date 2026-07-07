/** Format integer minor units as a localized money string, e.g. `KES 1,500`. */
export function formatMinor(minorUnits: string | bigint, currency: string): string {
  const zeroDecimal = currency === "UGX" || currency === "RWF";
  const exponent = zeroDecimal ? 0 : 2;
  const major = Number(BigInt(minorUnits)) / 10 ** exponent;
  const formatted = new Intl.NumberFormat("en-KE", {
    minimumFractionDigits: 0,
    maximumFractionDigits: exponent,
  }).format(major);
  return `${currency} ${formatted}`;
}
