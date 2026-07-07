import {
  ConflictError,
  Money,
  NotFoundError,
  ValidationError,
  newId,
  ok,
  err,
  systemClock,
  type Clock,
  type Currency,
  type DomainError,
  type Result,
} from "@dukastack/core";
import type { InventoryRepository, ProductPage, ProductRepository } from "./ports.js";
import type {
  CreateProductInput,
  InventoryItem,
  InventoryReservation,
  Product,
  ProductVariant,
} from "./types.js";

export interface OrderLine {
  readonly variantId: string;
  readonly quantity: number;
}

export interface ResolvedLine {
  readonly variantId: string;
  readonly productId: string;
  readonly title: string;
  readonly sku: string;
  readonly quantity: number;
  readonly unitPrice: Money;
  readonly lineTotal: Money;
}

export interface ResolvedCart {
  readonly lines: readonly ResolvedLine[];
  readonly currency: Currency;
  readonly subtotal: Money;
}

export interface CatalogServiceDeps {
  readonly products: ProductRepository;
  readonly inventory: InventoryRepository;
  readonly clock?: Clock;
  /** How long a checkout reservation is held before it can be swept (STK window). */
  readonly reservationTtlMs?: number;
}

const DEFAULT_RESERVATION_TTL_MS = 5 * 60_000; // 5 minutes covers the STK-push flow

/** Deterministic, collision-resistant slug. */
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "") // strip combining diacritics
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

/**
 * The catalog application service. Owns product lifecycle and the reservation
 * protocol that keeps checkout oversell-safe across the async M-Pesa STK window.
 */
export class CatalogService {
  private readonly products: ProductRepository;
  private readonly inventory: InventoryRepository;
  private readonly clock: Clock;
  private readonly ttlMs: number;

  constructor(deps: CatalogServiceDeps) {
    this.products = deps.products;
    this.inventory = deps.inventory;
    this.clock = deps.clock ?? systemClock;
    this.ttlMs = deps.reservationTtlMs ?? DEFAULT_RESERVATION_TTL_MS;
  }

  async createProduct(input: CreateProductInput): Promise<Result<Product, DomainError>> {
    if (input.variants.length === 0) {
      return err(new ConflictError("A product needs at least one variant"));
    }

    const productId = newId("prd", this.clock.nowMs());
    const handle = await this.uniqueHandle(input.merchantId, input.title);
    const now = this.clock.now();

    const variants: ProductVariant[] = input.variants.map((v) => ({
      id: newId("var", this.clock.nowMs()),
      productId,
      sku: v.sku,
      title: v.title,
      options: v.options ?? {},
      price: Money.of(v.priceMajor, v.currency),
      currency: v.currency,
      ...(v.barcode !== undefined ? { barcode: v.barcode } : {}),
      ...(v.weightGrams !== undefined ? { weightGrams: v.weightGrams } : {}),
    }));

    const product: Product = {
      id: productId,
      merchantId: input.merchantId,
      title: input.title,
      handle,
      description: input.description ?? "",
      status: input.status ?? "draft",
      images: input.images ?? [],
      variants,
      createdAt: now,
      updatedAt: now,
    };

    await this.products.save(product);

    // Seed inventory for each variant.
    await Promise.all(
      variants.map((variant, i) =>
        this.inventory.upsert({
          variantId: variant.id,
          onHand: input.variants[i]?.initialStock ?? 0,
          reserved: 0,
          policy: input.variants[i]?.policy ?? "deny",
        }),
      ),
    );

    return ok(product);
  }

  async getProduct(id: string): Promise<Product | null> {
    return this.products.findById(id);
  }

  async getProductByHandle(merchantId: string, handle: string): Promise<Product | null> {
    return this.products.findByHandle(merchantId, handle);
  }

  async listProducts(
    merchantId: string,
    opts: { status?: Product["status"]; limit?: number; cursor?: string } = {},
  ): Promise<ProductPage> {
    return this.products.list({
      merchantId,
      limit: Math.min(opts.limit ?? 24, 100),
      ...(opts.status !== undefined ? { status: opts.status } : {}),
      ...(opts.cursor !== undefined ? { cursor: opts.cursor } : {}),
    });
  }

  async getInventory(variantId: string): Promise<InventoryItem | null> {
    return this.inventory.get(variantId);
  }

  /**
   * Price a set of order lines authoritatively from the catalog (never trust a
   * client-supplied price). Returns a fully-priced cart or an error naming the
   * offending variant. All lines must share one currency.
   */
  async resolveLines(lines: readonly OrderLine[]): Promise<Result<ResolvedCart, DomainError>> {
    if (lines.length === 0) return err(new ValidationError("Cart is empty"));

    const resolved: ResolvedLine[] = [];
    let currency: Currency | null = null;

    for (const line of lines) {
      if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
        return err(
          new ValidationError("Line quantity must be a positive integer", {
            variantId: line.variantId,
          }),
        );
      }
      const found = await this.products.findVariant(line.variantId);
      if (!found) return err(new NotFoundError("Variant", line.variantId));

      if (currency === null) currency = found.variant.currency;
      else if (currency !== found.variant.currency) {
        return err(new ValidationError("All cart lines must share one currency"));
      }

      resolved.push({
        variantId: found.variant.id,
        productId: found.product.id,
        title: `${found.product.title} — ${found.variant.title}`,
        sku: found.variant.sku,
        quantity: line.quantity,
        unitPrice: found.variant.price,
        lineTotal: found.variant.price.multiply(line.quantity),
      });
    }

    const resolvedCurrency = currency ?? "KES";
    const subtotal = resolved.reduce(
      (sum, l) => sum.add(l.lineTotal),
      Money.zero(resolvedCurrency),
    );
    return ok({ lines: resolved, currency: resolvedCurrency, subtotal });
  }

  /** Absolute or relative stock adjustment used by the merchant admin (CAT-2). */
  async adjustStock(variantId: string, delta: number): Promise<Result<InventoryItem, DomainError>> {
    const item = await this.inventory.get(variantId);
    if (!item) return err(new NotFoundError("Inventory", variantId));
    const next: InventoryItem = { ...item, onHand: Math.max(0, item.onHand + delta) };
    await this.inventory.upsert(next);
    return ok(next);
  }

  /**
   * Reserve all order lines atomically (all-or-nothing). If any line lacks stock,
   * every already-acquired hold in this call is rolled back before returning the
   * error — no partial reservations, ever.
   */
  async reserveForOrder(
    orderId: string,
    lines: readonly OrderLine[],
  ): Promise<Result<readonly InventoryReservation[], DomainError>> {
    const acquired: InventoryReservation[] = [];
    const expiresAt = new Date(this.clock.nowMs() + this.ttlMs);

    for (const line of lines) {
      const res = await this.inventory.tryReserve(line.variantId, line.quantity);
      if (!res.ok) {
        // Roll back everything we grabbed so far.
        await Promise.all(acquired.map((r) => this.inventory.release(r.variantId, r.quantity)));
        return err(res.error);
      }
      const reservation: InventoryReservation = {
        id: newId("idk", this.clock.nowMs()),
        variantId: line.variantId,
        quantity: line.quantity,
        orderId,
        expiresAt,
        status: "held",
      };
      await this.inventory.saveReservation(reservation);
      acquired.push(reservation);
    }

    return ok(acquired);
  }

  /** Commit every held reservation for an order once payment succeeds. */
  async commitOrder(orderId: string): Promise<void> {
    const reservations = await this.inventory.findReservationsByOrder(orderId);
    for (const r of reservations) {
      if (r.status !== "held") continue;
      await this.inventory.commit(r.variantId, r.quantity);
      await this.inventory.saveReservation({ ...r, status: "committed" });
    }
  }

  /** Release every held reservation for an order when payment fails or expires. */
  async releaseOrder(orderId: string): Promise<void> {
    const reservations = await this.inventory.findReservationsByOrder(orderId);
    for (const r of reservations) {
      if (r.status !== "held") continue;
      await this.inventory.release(r.variantId, r.quantity);
      await this.inventory.saveReservation({ ...r, status: "released" });
    }
  }

  private async uniqueHandle(merchantId: string, title: string): Promise<string> {
    const base = slugify(title) || "product";
    let candidate = base;
    let n = 1;
    while (await this.products.findByHandle(merchantId, candidate)) {
      n += 1;
      candidate = `${base}-${n}`;
    }
    return candidate;
  }
}
