import type { FastifyInstance, preHandlerHookHandler } from "fastify";
import { NotFoundError, ValidationError } from "@dukastack/core";
import type { Container } from "../container.js";
import { AdjustStockSchema, CreateProductSchema, ListQuerySchema } from "../http/schemas.js";
import { serializeProduct } from "../http/serializers.js";

export interface RouteDeps {
  readonly container: Container;
  readonly apiKeyGuard: preHandlerHookHandler;
}

/** Catalog & admin surface (CAT-1/CAT-2/CAT-3) plus public storefront reads. */
export function registerCatalogRoutes(app: FastifyInstance, deps: RouteDeps): void {
  const { catalog } = deps.container;

  // --- Admin (API key) ---
  app.post("/v1/products", { preHandler: deps.apiKeyGuard }, async (request, reply) => {
    const input = CreateProductSchema.parse(request.body);
    const res = await catalog.createProduct(input);
    if (!res.ok) throw res.error;
    reply.status(201).send({ product: serializeProduct(res.value) });
  });

  app.get("/v1/products", { preHandler: deps.apiKeyGuard }, async (request) => {
    const q = ListQuerySchema.parse(request.query);
    const merchantId = (request.query as { merchantId?: string }).merchantId;
    if (!merchantId) throw new ValidationError("merchantId query parameter is required");
    const page = await catalog.listProducts(merchantId, {
      ...(q.status !== undefined ? { status: q.status } : {}),
      ...(q.limit !== undefined ? { limit: q.limit } : {}),
      ...(q.cursor !== undefined ? { cursor: q.cursor } : {}),
    });
    return { products: page.items.map(serializeProduct), nextCursor: page.nextCursor };
  });

  app.get("/v1/products/:id", { preHandler: deps.apiKeyGuard }, async (request) => {
    const { id } = request.params as { id: string };
    const product = await catalog.getProduct(id);
    if (!product) throw new NotFoundError("Product", id);
    return { product: serializeProduct(product) };
  });

  app.post(
    "/v1/variants/:variantId/stock",
    { preHandler: deps.apiKeyGuard },
    async (request) => {
      const { variantId } = request.params as { variantId: string };
      const { delta } = AdjustStockSchema.parse(request.body);
      const res = await catalog.adjustStock(variantId, delta);
      if (!res.ok) throw res.error;
      return { variantId, onHand: res.value.onHand, reserved: res.value.reserved };
    },
  );

  // --- Public storefront reads (no auth) ---
  app.get("/v1/storefronts/:merchantId/products", async (request) => {
    const { merchantId } = request.params as { merchantId: string };
    const q = ListQuerySchema.parse(request.query);
    const page = await catalog.listProducts(merchantId, {
      status: "active",
      ...(q.limit !== undefined ? { limit: q.limit } : {}),
      ...(q.cursor !== undefined ? { cursor: q.cursor } : {}),
    });
    return { products: page.items.map(serializeProduct), nextCursor: page.nextCursor };
  });

  app.get("/v1/storefronts/:merchantId/products/:handle", async (request) => {
    const { merchantId, handle } = request.params as { merchantId: string; handle: string };
    const product = await catalog.getProductByHandle(merchantId, handle);
    if (!product || product.status !== "active") {
      throw new NotFoundError("Product", handle);
    }
    return { product: serializeProduct(product) };
  });
}
