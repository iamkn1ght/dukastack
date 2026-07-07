import {
  InsufficientStockError,
  NotFoundError,
  err,
  ok,
  type DomainError,
  type Result,
} from "@dukastack/core";
import type { InventoryRepository } from "@dukastack/catalog";
import type { InventoryItem, InventoryReservation } from "@dukastack/catalog";
import type { Db } from "./db.js";
import { toInventory, toReservation, type InventoryRow, type ReservationRow } from "./mappers.js";

export class PostgresInventoryRepository implements InventoryRepository {
  constructor(private readonly db: Db) {}

  async get(variantId: string): Promise<InventoryItem | null> {
    const res = await this.db.query<InventoryRow>(`SELECT * FROM inventory WHERE variant_id = $1`, [
      variantId,
    ]);
    return res.rows[0] ? toInventory(res.rows[0]) : null;
  }

  async upsert(item: InventoryItem): Promise<void> {
    await this.db.query(
      `INSERT INTO inventory (variant_id, on_hand, reserved, policy)
       VALUES ($1,$2,$3,$4)
       ON CONFLICT (variant_id) DO UPDATE SET
         on_hand = EXCLUDED.on_hand, reserved = EXCLUDED.reserved, policy = EXCLUDED.policy`,
      [item.variantId, item.onHand, item.reserved, item.policy],
    );
  }

  /**
   * The atomic oversell guard (CAT-4). A single conditional UPDATE — two
   * concurrent checkouts racing for the last unit cannot both win, because the
   * `on_hand - reserved >= qty` predicate is evaluated under the row lock.
   */
  async tryReserve(
    variantId: string,
    quantity: number,
  ): Promise<Result<InventoryItem, DomainError>> {
    if (!Number.isInteger(quantity) || quantity <= 0) {
      return err(new InsufficientStockError(variantId, quantity, 0));
    }
    const res = await this.db.query<InventoryRow>(
      `UPDATE inventory
         SET reserved = reserved + $2
       WHERE variant_id = $1 AND (policy = 'continue' OR on_hand - reserved >= $2)
       RETURNING *`,
      [variantId, quantity],
    );
    if (res.rows[0]) return ok(toInventory(res.rows[0]));

    // Distinguish "no such variant" from "not enough stock".
    const existing = await this.get(variantId);
    if (!existing) return err(new NotFoundError("Inventory", variantId));
    return err(
      new InsufficientStockError(variantId, quantity, existing.onHand - existing.reserved),
    );
  }

  async commit(variantId: string, quantity: number): Promise<void> {
    await this.db.query(
      `UPDATE inventory
         SET on_hand = on_hand - LEAST(reserved, $2),
             reserved = reserved - LEAST(reserved, $2)
       WHERE variant_id = $1`,
      [variantId, quantity],
    );
  }

  async release(variantId: string, quantity: number): Promise<void> {
    await this.db.query(
      `UPDATE inventory SET reserved = reserved - LEAST(reserved, $2) WHERE variant_id = $1`,
      [variantId, quantity],
    );
  }

  async saveReservation(reservation: InventoryReservation): Promise<void> {
    await this.db.query(
      `INSERT INTO inventory_reservations (id, variant_id, quantity, order_id, expires_at, status)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status`,
      [
        reservation.id,
        reservation.variantId,
        reservation.quantity,
        reservation.orderId,
        reservation.expiresAt,
        reservation.status,
      ],
    );
  }

  async findReservation(id: string): Promise<InventoryReservation | null> {
    const res = await this.db.query<ReservationRow>(
      `SELECT * FROM inventory_reservations WHERE id = $1`,
      [id],
    );
    return res.rows[0] ? toReservation(res.rows[0]) : null;
  }

  async findReservationsByOrder(orderId: string): Promise<readonly InventoryReservation[]> {
    const res = await this.db.query<ReservationRow>(
      `SELECT * FROM inventory_reservations WHERE order_id = $1`,
      [orderId],
    );
    return res.rows.map(toReservation);
  }
}
