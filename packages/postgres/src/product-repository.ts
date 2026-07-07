import type { ProductListQuery, ProductPage, ProductRepository } from "@dukastack/catalog";
import type { Product, ProductVariant } from "@dukastack/catalog";
import type { Db } from "./db.js";
import { toProduct, toVariant, type ProductRow, type VariantRow } from "./mappers.js";

export class PostgresProductRepository implements ProductRepository {
  constructor(private readonly db: Db) {}

  async save(product: Product): Promise<void> {
    await this.db.tx(async (tx) => {
      await tx.query(
        `INSERT INTO products (id, merchant_id, title, handle, description, status, images, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (id) DO UPDATE SET
           title = EXCLUDED.title, handle = EXCLUDED.handle, description = EXCLUDED.description,
           status = EXCLUDED.status, images = EXCLUDED.images, updated_at = EXCLUDED.updated_at`,
        [
          product.id,
          product.merchantId,
          product.title,
          product.handle,
          product.description,
          product.status,
          JSON.stringify(product.images),
          product.createdAt,
          product.updatedAt,
        ],
      );
      // Variants are declared with the product; replace the set wholesale.
      await tx.query(`DELETE FROM product_variants WHERE product_id = $1`, [product.id]);
      for (const v of product.variants) {
        await tx.query(
          `INSERT INTO product_variants (id, product_id, sku, title, options, price_minor, currency, barcode, weight_grams)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [
            v.id,
            v.productId,
            v.sku,
            v.title,
            JSON.stringify(v.options),
            v.price.minorUnits.toString(),
            v.currency,
            v.barcode ?? null,
            v.weightGrams ?? null,
          ],
        );
      }
    });
  }

  async findById(id: string): Promise<Product | null> {
    const products = await this.db.query<ProductRow>(`SELECT * FROM products WHERE id = $1`, [id]);
    const row = products.rows[0];
    if (!row) return null;
    return toProduct(row, await this.variantsFor([id]));
  }

  async findByHandle(merchantId: string, handle: string): Promise<Product | null> {
    const products = await this.db.query<ProductRow>(
      `SELECT * FROM products WHERE merchant_id = $1 AND handle = $2`,
      [merchantId, handle],
    );
    const row = products.rows[0];
    if (!row) return null;
    return toProduct(row, await this.variantsFor([row.id]));
  }

  async findVariant(
    variantId: string,
  ): Promise<{ product: Product; variant: ProductVariant } | null> {
    const variants = await this.db.query<VariantRow>(
      `SELECT * FROM product_variants WHERE id = $1`,
      [variantId],
    );
    const vrow = variants.rows[0];
    if (!vrow) return null;
    const product = await this.findById(vrow.product_id);
    if (!product) return null;
    return { product, variant: toVariant(vrow) };
  }

  async list(query: ProductListQuery): Promise<ProductPage> {
    const conditions = ["merchant_id = $1"];
    const params: unknown[] = [query.merchantId];
    if (query.status) {
      params.push(query.status);
      conditions.push(`status = $${params.length}`);
    }
    if (query.cursor) {
      params.push(query.cursor);
      conditions.push(`id > $${params.length}`);
    }
    params.push(query.limit);
    const rows = await this.db.query<ProductRow>(
      `SELECT * FROM products WHERE ${conditions.join(" AND ")} ORDER BY id ASC LIMIT $${params.length}`,
      params,
    );
    const variants = await this.variantsFor(rows.rows.map((r) => r.id));
    const byProduct = new Map<string, VariantRow[]>();
    for (const v of variants) {
      (byProduct.get(v.product_id) ?? byProduct.set(v.product_id, []).get(v.product_id)!).push(v);
    }
    const items = rows.rows.map((r) => toProduct(r, byProduct.get(r.id) ?? []));
    const nextCursor = items.length === query.limit ? (rows.rows.at(-1)?.id ?? null) : null;
    return { items, nextCursor };
  }

  private async variantsFor(productIds: readonly string[]): Promise<VariantRow[]> {
    if (productIds.length === 0) return [];
    const res = await this.db.query<VariantRow>(
      `SELECT * FROM product_variants WHERE product_id = ANY($1) ORDER BY id ASC`,
      [productIds],
    );
    return res.rows;
  }
}
