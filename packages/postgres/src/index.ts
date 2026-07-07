/**
 * @dukastack/postgres — Postgres/Supabase adapters implementing the domain
 * repository & store ports. The only package that depends on `pg`; swapping the
 * in-memory stores for these is a change to the API's composition root alone.
 */
export { type Db, type QueryResult, PgDatabase, createDb, type PoolOptions } from "./db.js";
export { runMigrations } from "./migrate.js";
export { PostgresProductRepository } from "./product-repository.js";
export { PostgresInventoryRepository } from "./inventory-repository.js";
export { PostgresPaymentRepository } from "./payment-repository.js";
export { PostgresIdempotencyStore, PostgresReplayGuard, PostgresSendOnceGuard } from "./stores.js";

// Row mappers are exported for consumers implementing app-local adapters
// (e.g. the API's orders/fees tables) against the same Db.
export * as mappers from "./mappers.js";
