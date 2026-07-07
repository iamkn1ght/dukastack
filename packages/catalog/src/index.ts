/**
 * @dukastack/catalog — product/variant/price/inventory domain with oversell-safe
 * reservations. Persistence is abstracted behind ports; an in-memory store ships
 * for dev/test and the Postgres/Supabase adapter implements the same contract.
 */
export * from "./types.js";
export * from "./ports.js";
export * from "./inventory.js";
export * from "./memory-store.js";
export * from "./service.js";
