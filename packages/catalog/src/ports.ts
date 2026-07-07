import type { Result } from "@dukastack/core";
import type { InventoryItem, InventoryReservation, Product, ProductVariant } from "./types.js";

/**
 * Persistence ports. The domain depends on these interfaces, never on a concrete
 * database — so the same service runs against an in-memory store in tests and
 * Postgres/Supabase in production (dependency inversion).
 */
export interface ProductRepository {
  save(product: Product): Promise<void>;
  findById(id: string): Promise<Product | null>;
  findByHandle(merchantId: string, handle: string): Promise<Product | null>;
  /** Resolve a variant (and its parent product) by variant id. */
  findVariant(variantId: string): Promise<{ product: Product; variant: ProductVariant } | null>;
  list(query: ProductListQuery): Promise<ProductPage>;
}

export interface ProductListQuery {
  readonly merchantId: string;
  readonly status?: Product["status"];
  readonly limit: number;
  /** Opaque cursor (variant/product id) for keyset pagination — scales past OFFSET. */
  readonly cursor?: string;
}

export interface ProductPage {
  readonly items: readonly Product[];
  readonly nextCursor: string | null;
}

export interface InventoryRepository {
  get(variantId: string): Promise<InventoryItem | null>;
  upsert(item: InventoryItem): Promise<void>;
  saveReservation(reservation: InventoryReservation): Promise<void>;
  findReservation(id: string): Promise<InventoryReservation | null>;
  findReservationsByOrder(orderId: string): Promise<readonly InventoryReservation[]>;
  /**
   * Atomically attempt to reserve `quantity` for a variant honoring its policy.
   * Returns the updated item on success or a domain error on insufficient stock.
   * Implementations MUST make this atomic (single conditional UPDATE in SQL) so
   * two concurrent checkouts can never both win the last unit.
   */
  tryReserve(
    variantId: string,
    quantity: number,
  ): Promise<Result<InventoryItem, import("@dukastack/core").DomainError>>;
  /** Atomically move a held reservation into committed stock (decrements onHand). */
  commit(variantId: string, quantity: number): Promise<void>;
  /** Atomically release a held reservation back to available. */
  release(variantId: string, quantity: number): Promise<void>;
}
