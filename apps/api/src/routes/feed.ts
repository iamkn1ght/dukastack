import type { FastifyInstance } from "fastify";
import type { Container } from "../container.js";

/**
 * Machine-readable product feed (API-4). This is the seam that keeps the future
 * M-Pesa-native agentic checkout unblocked: a stable, structured surface an AI
 * agent (or an ACP-equivalent endpoint) can read to discover buyable items and
 * the affordance to transact against them. Deliberately provider-neutral and
 * versioned so the agentic surface can be layered on without a catalog change.
 */
export function registerFeedRoutes(app: FastifyInstance, container: Container): void {
  const { catalog } = container;

  app.get("/v1/feed/:merchantId/products", async (request) => {
    const { merchantId } = request.params as { merchantId: string };
    const limit = Math.min(Number((request.query as { limit?: string }).limit) || 100, 200);
    const page = await catalog.listProducts(merchantId, { status: "active", limit });

    const items = await Promise.all(
      page.items.flatMap((product) =>
        product.variants.map(async (variant) => {
          const inventory = await catalog.getInventory(variant.id);
          const available = inventory ? inventory.onHand - inventory.reserved : 0;
          return {
            id: variant.id,
            productId: product.id,
            title: `${product.title} — ${variant.title}`,
            description: product.description,
            sku: variant.sku,
            options: variant.options,
            image: product.images[0] ?? null,
            price: {
              amountMinor: variant.price.minorUnits.toString(),
              currency: variant.price.currency,
            },
            availability: available > 0 ? "in_stock" : "out_of_stock",
            availableQuantity: Math.max(0, available),
            // Affordance an agent uses to begin an M-Pesa-native purchase.
            checkout: {
              method: "dukastack.checkout.v1",
              endpoint: "/v1/checkout",
              merchantId,
              settlement: "mpesa",
            },
          };
        }),
      ),
    );

    return {
      version: "dukastack.feed.v1",
      merchantId,
      generatedAt: new Date(container.clock.nowMs()).toISOString(),
      currency: items[0]?.price.currency ?? "KES",
      items,
    };
  });
}
