"use client";

import Link from "next/link";
import { useCart } from "@/lib/cart";
import { formatMinor } from "@/lib/format";

/** Editable cart summary with quantity controls and an accessible empty state. */
export function CartView({ merchantId }: { merchantId: string }) {
  const cart = useCart();

  if (cart.items.length === 0) {
    return (
      <div className="card" style={{ padding: 28, textAlign: "center" }}>
        <p className="eyebrow" style={{ marginBottom: 8 }}>
          Your cart is empty
        </p>
        <p style={{ marginTop: 0 }}>Add something you love, then check out with M-Pesa.</p>
        <Link href={`/`} className="btn btn--ghost" style={{ marginTop: 8 }}>
          Browse products
        </Link>
      </div>
    );
  }

  return (
    <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 12 }}>
      {cart.items.map((item) => (
        <li
          key={item.variantId}
          className="card"
          style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14 }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ margin: 0, fontWeight: 600, color: "var(--ink)" }}>{item.title}</p>
            <p style={{ margin: "4px 0 0", color: "var(--muted)", fontSize: 14 }}>
              {formatMinor(item.unitPriceMinor, item.currency)} each
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button
              className="btn btn--ghost"
              style={{ minHeight: 40, padding: "6px 12px" }}
              aria-label={`Decrease quantity of ${item.title}`}
              onClick={() => cart.setQty(item.variantId, item.quantity - 1)}
            >
              −
            </button>
            <span aria-label="quantity" style={{ minWidth: 20, textAlign: "center" }}>
              {item.quantity}
            </span>
            <button
              className="btn btn--ghost"
              style={{ minHeight: 40, padding: "6px 12px" }}
              aria-label={`Increase quantity of ${item.title}`}
              onClick={() => cart.setQty(item.variantId, item.quantity + 1)}
            >
              +
            </button>
          </div>
        </li>
      ))}
      <li
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          padding: "12px 4px",
          borderTop: "2px solid var(--ink)",
        }}
      >
        <span className="eyebrow">Subtotal</span>
        <strong style={{ fontFamily: "Fraunces, serif", fontSize: 24, color: "var(--ink)" }}>
          {formatMinor(cart.subtotalMinor.toString(), cart.currency)}
        </strong>
      </li>
    </ul>
  );
}
