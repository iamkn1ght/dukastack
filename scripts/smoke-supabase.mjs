#!/usr/bin/env node
/**
 * Smoke test the Postgres adapters against a live database (Supabase).
 *   node --env-file-if-exists=.env scripts/smoke-supabase.mjs
 * Creates a throwaway product under `mch_smoke`, exercises the oversell-safe
 * reservation path, then deletes everything it created.
 */
import {
  createDb,
  PostgresProductRepository,
  PostgresInventoryRepository,
} from "@dukastack/postgres";
import { CatalogService } from "@dukastack/catalog";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL is required.");
  process.exit(1);
}

const { db, pool } = createDb({ connectionString, ssl: true });
const catalog = new CatalogService({
  products: new PostgresProductRepository(db),
  inventory: new PostgresInventoryRepository(db),
});

const assert = (cond, msg) => {
  if (!cond) throw new Error(`ASSERT FAILED: ${msg}`);
};

async function main() {
  const orderId = "smoke_ord_1";
  try {
    // 1. Create a product with tracked stock.
    const created = await catalog.createProduct({
      merchantId: "mch_smoke",
      title: "Smoke Test Dress",
      status: "active",
      variants: [{ sku: "ST-1", title: "One", priceMajor: 1234, currency: "KES", initialStock: 7 }],
    });
    assert(created.ok, "createProduct should succeed");
    const variant = created.value.variants[0];
    console.log(
      `✓ created product ${created.value.handle} · variant ${variant.id} @ ${variant.price.toString()}`,
    );

    // 2. Read it back by handle (round-trips through Postgres + mappers).
    const fetched = await catalog.getProductByHandle("mch_smoke", created.value.handle);
    assert(fetched && fetched.id === created.value.id, "product should round-trip");
    assert(
      fetched.variants[0].price.toString() === "KES 1234.00",
      "price should round-trip exactly",
    );
    console.log("✓ product round-tripped from Postgres");

    // 3. Oversell guard: reserve within stock, then over-reserve should fail.
    const ok = await catalog.reserveForOrder(orderId, [{ variantId: variant.id, quantity: 3 }]);
    assert(ok.ok, "reserving 3 of 7 should succeed");
    let inv = await catalog.getInventory(variant.id);
    assert(inv.reserved === 3, "reserved should be 3");
    const tooMany = await catalog.reserveForOrder("smoke_ord_2", [
      { variantId: variant.id, quantity: 5 },
    ]);
    assert(!tooMany.ok, "reserving 5 more (only 4 available) must fail");
    console.log("✓ atomic oversell guard held (3 reserved, 5 more denied)");

    // 4. Release and confirm stock restored.
    await catalog.releaseOrder(orderId);
    inv = await catalog.getInventory(variant.id);
    assert(inv.reserved === 0 && inv.onHand === 7, "release should restore availability");
    console.log("✓ release restored inventory");

    console.log("\nSMOKE TEST PASSED against live Postgres (Supabase).");
  } finally {
    // Cleanup — cascade deletes variants + inventory; remove reservations too.
    await db.query(`DELETE FROM inventory_reservations WHERE order_id LIKE 'smoke_ord%'`);
    await db.query(`DELETE FROM products WHERE merchant_id = 'mch_smoke'`);
    await pool.end();
    console.log("✓ cleaned up smoke data");
  }
}

main().catch((err) => {
  console.error(err.message ?? err);
  pool.end().finally(() => process.exit(1));
});
