import { NotFoundError, err, ok, type DomainError, type Result } from "@dukastack/core";
import type {
  InventoryRepository,
  ProductListQuery,
  ProductPage,
  ProductRepository,
} from "./ports.js";
import type { InventoryItem, InventoryReservation, Product, ProductVariant } from "./types.js";
import {
  commit as commitPure,
  release as releasePure,
  reserve as reservePure,
} from "./inventory.js";

/**
 * In-memory reference implementations. JavaScript's single-threaded event loop
 * makes each synchronous mutation atomic, so these faithfully model the atomic
 * SQL semantics the Postgres adapter provides — ideal for tests and local dev.
 */
export class InMemoryProductRepository implements ProductRepository {
  private readonly byId = new Map<string, Product>();

  async save(product: Product): Promise<void> {
    this.byId.set(product.id, product);
  }

  async findById(id: string): Promise<Product | null> {
    return this.byId.get(id) ?? null;
  }

  async findByHandle(merchantId: string, handle: string): Promise<Product | null> {
    for (const p of this.byId.values()) {
      if (p.merchantId === merchantId && p.handle === handle) return p;
    }
    return null;
  }

  async findVariant(
    variantId: string,
  ): Promise<{ product: Product; variant: ProductVariant } | null> {
    for (const p of this.byId.values()) {
      const variant = p.variants.find((v) => v.id === variantId);
      if (variant) return { product: p, variant };
    }
    return null;
  }

  async list(query: ProductListQuery): Promise<ProductPage> {
    const all = [...this.byId.values()]
      .filter((p) => p.merchantId === query.merchantId)
      .filter((p) => (query.status ? p.status === query.status : true))
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

    const start = query.cursor ? all.findIndex((p) => p.id > query.cursor!) : 0;
    const slice = all.slice(
      start < 0 ? all.length : start,
      (start < 0 ? all.length : start) + query.limit,
    );
    const nextCursor = slice.length === query.limit ? (slice.at(-1)?.id ?? null) : null;
    return { items: slice, nextCursor };
  }
}

export class InMemoryInventoryRepository implements InventoryRepository {
  private readonly items = new Map<string, InventoryItem>();
  private readonly reservations = new Map<string, InventoryReservation>();

  async get(variantId: string): Promise<InventoryItem | null> {
    return this.items.get(variantId) ?? null;
  }

  async upsert(item: InventoryItem): Promise<void> {
    this.items.set(item.variantId, item);
  }

  async saveReservation(reservation: InventoryReservation): Promise<void> {
    this.reservations.set(reservation.id, reservation);
  }

  async findReservation(id: string): Promise<InventoryReservation | null> {
    return this.reservations.get(id) ?? null;
  }

  async findReservationsByOrder(orderId: string): Promise<readonly InventoryReservation[]> {
    return [...this.reservations.values()].filter((r) => r.orderId === orderId);
  }

  async tryReserve(
    variantId: string,
    quantity: number,
  ): Promise<Result<InventoryItem, DomainError>> {
    const item = this.items.get(variantId);
    if (!item) return err(new NotFoundError("Inventory", variantId));
    const result = reservePure(item, quantity);
    if (result.ok) this.items.set(variantId, result.value);
    return result.ok ? ok(result.value) : result;
  }

  async commit(variantId: string, quantity: number): Promise<void> {
    const item = this.items.get(variantId);
    if (!item) throw new NotFoundError("Inventory", variantId);
    this.items.set(variantId, commitPure(item, quantity));
  }

  async release(variantId: string, quantity: number): Promise<void> {
    const item = this.items.get(variantId);
    if (!item) throw new NotFoundError("Inventory", variantId);
    this.items.set(variantId, releasePure(item, quantity));
  }
}
