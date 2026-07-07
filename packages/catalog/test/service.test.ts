import { describe, it, expect, beforeEach } from "vitest";
import { FixedClock } from "@dukastack/core";
import {
  CatalogService,
  InMemoryInventoryRepository,
  InMemoryProductRepository,
  slugify,
} from "../src/index.js";

function makeService(clock = new FixedClock(1_700_000_000_000)) {
  const products = new InMemoryProductRepository();
  const inventory = new InMemoryInventoryRepository();
  return {
    service: new CatalogService({ products, inventory, clock }),
    products,
    inventory,
    clock,
  };
}

const njeriTee = {
  merchantId: "mch_njeri",
  title: "Kitenge Wrap Dress",
  description: "Hand-finished in Nairobi",
  status: "active" as const,
  variants: [
    { sku: "KWD-M", title: "M", priceMajor: 3500, currency: "KES" as const, initialStock: 5 },
    { sku: "KWD-L", title: "L", priceMajor: 3500, currency: "KES" as const, initialStock: 2 },
  ],
};

describe("slugify", () => {
  it("produces url-safe handles", () => {
    expect(slugify("Kitenge Wrap Dress")).toBe("kitenge-wrap-dress");
    expect(slugify("  Café  Déjà-Vu!! ")).toBe("cafe-deja-vu");
  });
});

describe("CatalogService", () => {
  let ctx: ReturnType<typeof makeService>;
  beforeEach(() => {
    ctx = makeService();
  });

  it("creates a product with variants, prices and seeded inventory", async () => {
    const res = await ctx.service.createProduct(njeriTee);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const product = res.value;
    expect(product.handle).toBe("kitenge-wrap-dress");
    expect(product.variants).toHaveLength(2);
    expect(product.variants[0]!.price.toString()).toBe("KES 3500.00");
    const inv = await ctx.service.getInventory(product.variants[0]!.id);
    expect(inv?.onHand).toBe(5);
  });

  it("assigns unique handles when titles collide", async () => {
    const a = await ctx.service.createProduct(njeriTee);
    const b = await ctx.service.createProduct(njeriTee);
    if (!a.ok || !b.ok) throw new Error("setup failed");
    expect(a.value.handle).toBe("kitenge-wrap-dress");
    expect(b.value.handle).toBe("kitenge-wrap-dress-2");
  });

  it("rejects a product with no variants", async () => {
    const res = await ctx.service.createProduct({ ...njeriTee, variants: [] });
    expect(res.ok).toBe(false);
  });

  it("reserves an order all-or-nothing and rolls back on shortfall", async () => {
    const created = await ctx.service.createProduct(njeriTee);
    if (!created.ok) throw new Error("setup failed");
    const [m, l] = created.value.variants;

    // L only has 2 in stock; ask for 1 M (ok) + 3 L (short) -> whole reservation fails
    const res = await ctx.service.reserveForOrder("ord_1", [
      { variantId: m!.id, quantity: 1 },
      { variantId: l!.id, quantity: 3 },
    ]);
    expect(res.ok).toBe(false);

    // The M hold must have been rolled back — full availability restored.
    const invM = await ctx.service.getInventory(m!.id);
    expect(invM?.reserved).toBe(0);
    expect(invM?.onHand).toBe(5);
  });

  it("commits reservations on payment success (stock leaves the warehouse)", async () => {
    const created = await ctx.service.createProduct(njeriTee);
    if (!created.ok) throw new Error("setup failed");
    const m = created.value.variants[0]!;

    const reserved = await ctx.service.reserveForOrder("ord_2", [{ variantId: m.id, quantity: 2 }]);
    expect(reserved.ok).toBe(true);

    await ctx.service.commitOrder("ord_2");
    const inv = await ctx.service.getInventory(m.id);
    expect(inv?.onHand).toBe(3);
    expect(inv?.reserved).toBe(0);
  });

  it("releases reservations on payment failure (stock returns)", async () => {
    const created = await ctx.service.createProduct(njeriTee);
    if (!created.ok) throw new Error("setup failed");
    const m = created.value.variants[0]!;

    await ctx.service.reserveForOrder("ord_3", [{ variantId: m.id, quantity: 2 }]);
    await ctx.service.releaseOrder("ord_3");
    const inv = await ctx.service.getInventory(m.id);
    expect(inv?.onHand).toBe(5);
    expect(inv?.reserved).toBe(0);
  });

  it("adjusts stock for the merchant admin and never goes negative", async () => {
    const created = await ctx.service.createProduct(njeriTee);
    if (!created.ok) throw new Error("setup failed");
    const m = created.value.variants[0]!;
    await ctx.service.adjustStock(m.id, 10);
    expect((await ctx.service.getInventory(m.id))?.onHand).toBe(15);
    await ctx.service.adjustStock(m.id, -100);
    expect((await ctx.service.getInventory(m.id))?.onHand).toBe(0);
  });

  it("paginates products with a keyset cursor", async () => {
    for (let i = 0; i < 3; i++) {
      await ctx.service.createProduct({ ...njeriTee, title: `Dress ${i}` });
    }
    const page1 = await ctx.service.listProducts("mch_njeri", { limit: 2 });
    expect(page1.items).toHaveLength(2);
    expect(page1.nextCursor).not.toBeNull();
    const page2 = await ctx.service.listProducts("mch_njeri", {
      limit: 2,
      cursor: page1.nextCursor!,
    });
    expect(page2.items.length).toBeGreaterThanOrEqual(1);
  });
});
