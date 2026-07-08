#!/usr/bin/env node
/**
 * Pilot onboarding seed (PIL-1). Stands up a design-partner merchant's catalog
 * against a running API using the public SDK — the same path an agency would use
 * to onboard a merchant. Idempotent-ish: safe to re-run (handles collide by handle
 * server-side).
 *
 * Usage:
 *   DUKASTACK_API_BASE=http://localhost:8080 \
 *   DUKASTACK_API_KEY=dk_live_xxx \
 *   MERCHANT_ID=mch_njeri \
 *   node scripts/seed.mjs
 */
import { DukastackClient } from "@dukastack/sdk";

const baseUrl = process.env.DUKASTACK_API_BASE ?? "http://localhost:8080";
const apiKey = process.env.DUKASTACK_API_KEY;
const merchantId = process.env.MERCHANT_ID ?? "mch_njeri";

if (!apiKey) {
  console.error("DUKASTACK_API_KEY is required.");
  process.exit(1);
}

const client = new DukastackClient({ baseUrl, apiKey });

const CATALOG = [
  {
    merchantId,
    title: "Kitenge Wrap Dress",
    description: "Hand-finished wrap dress in bold Kitenge print. Made in Nairobi.",
    status: "active",
    variants: [
      { sku: "KWD-S", title: "S", priceMajor: 3500, currency: "KES", initialStock: 8 },
      { sku: "KWD-M", title: "M", priceMajor: 3500, currency: "KES", initialStock: 12 },
      { sku: "KWD-L", title: "L", priceMajor: 3500, currency: "KES", initialStock: 6 },
    ],
  },
  {
    merchantId,
    title: "Beaded Leather Sandals",
    description: "Maasai-beaded leather sandals, cushioned sole.",
    status: "active",
    variants: [
      { sku: "BLS-38", title: "Size 38", priceMajor: 2500, currency: "KES", initialStock: 10 },
      { sku: "BLS-40", title: "Size 40", priceMajor: 2500, currency: "KES", initialStock: 10 },
    ],
  },
  {
    merchantId,
    title: "Shea & Baobab Body Butter",
    description: "Whipped shea and baobab body butter, 200ml.",
    status: "active",
    variants: [
      { sku: "SBB-200", title: "200ml", priceMajor: 1200, currency: "KES", initialStock: 40 },
    ],
  },
];

async function main() {
  console.log(`Seeding ${CATALOG.length} products for ${merchantId} at ${baseUrl}`);
  for (const product of CATALOG) {
    try {
      const { product: created } = await client.products.create(product);
      console.log(`  ✓ ${created.title} (${created.handle}) — ${created.variants.length} variants`);
    } catch (err) {
      console.error(`  ✗ ${product.title}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  console.log("Done. Point a storefront at NEXT_PUBLIC_MERCHANT_ID=" + merchantId);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
