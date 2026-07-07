import type { Currency, Money } from "@dukastack/core";

export type ProductStatus = "draft" | "active" | "archived";

/**
 * Inventory policy at the variant level.
 * - `deny`     — never sell below zero available (default; oversell prevention, CAT-4).
 * - `continue` — allow backorder (available may go negative).
 */
export type InventoryPolicy = "deny" | "continue";

export interface ProductVariant {
  readonly id: string;
  readonly productId: string;
  readonly sku: string;
  readonly title: string;
  /** Option map, e.g. `{ size: "M", color: "Clay" }`. */
  readonly options: Readonly<Record<string, string>>;
  readonly price: Money;
  readonly currency: Currency;
  readonly barcode?: string;
  readonly weightGrams?: number;
}

export interface Product {
  readonly id: string;
  readonly merchantId: string;
  readonly title: string;
  /** URL-safe slug, unique per merchant. */
  readonly handle: string;
  readonly description: string;
  readonly status: ProductStatus;
  readonly images: readonly string[];
  readonly variants: readonly ProductVariant[];
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/**
 * Inventory is tracked separately from the product aggregate so stock moves are
 * cheap, atomic, and don't churn product versions. `available = onHand - reserved`.
 */
export interface InventoryItem {
  readonly variantId: string;
  readonly onHand: number;
  readonly reserved: number;
  readonly policy: InventoryPolicy;
}

export interface InventoryReservation {
  readonly id: string;
  readonly variantId: string;
  readonly quantity: number;
  readonly orderId: string;
  readonly expiresAt: Date;
  readonly status: "held" | "committed" | "released";
}

/** Input DTOs (validated at the API edge before reaching the service). */
export interface CreateProductInput {
  readonly merchantId: string;
  readonly title: string;
  readonly description?: string;
  readonly status?: ProductStatus;
  readonly images?: readonly string[];
  readonly variants: readonly CreateVariantInput[];
}

export interface CreateVariantInput {
  readonly sku: string;
  readonly title: string;
  readonly options?: Readonly<Record<string, string>>;
  readonly priceMajor: number;
  readonly currency: Currency;
  readonly initialStock?: number;
  readonly policy?: InventoryPolicy;
  readonly barcode?: string;
  readonly weightGrams?: number;
}
