/**
 * @dukastack/payments — the M-Pesa-native payment engine.
 *
 * Providers are swappable modules behind `PaymentProvider`; the `PaymentService`
 * owns the idempotent, replay-guarded, state-machine-driven lifecycle. Zero
 * runtime dependencies beyond `@dukastack/core` and Node built-ins.
 */
export * from "./types.js";
export * from "./state-machine.js";
export * from "./payment.js";
export * from "./provider.js";
export * from "./http.js";
export * from "./idempotency.js";
export * from "./replay-guard.js";
export * from "./retry.js";
export * from "./repository.js";
export * from "./service.js";

// Providers
export { DarajaProvider } from "./providers/mpesa/daraja-provider.js";
export { DarajaClient, darajaTimestamp, stkPassword } from "./providers/mpesa/daraja-client.js";
export type * from "./providers/mpesa/daraja-types.js";
export { PaystackProvider } from "./providers/paystack/paystack-provider.js";
export type * from "./providers/paystack/paystack-types.js";
