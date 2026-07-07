"use client";

import Link from "next/link";
import { useCart } from "@/lib/cart";

/** Compact cart link with a live item count for the storefront header. */
export function CartBadge() {
  const cart = useCart();
  return (
    <Link
      href="/checkout"
      className="btn btn--ghost"
      aria-label={`Cart, ${cart.count} item${cart.count === 1 ? "" : "s"}`}
      style={{ position: "relative" }}
    >
      Cart
      {cart.count > 0 && (
        <span
          aria-hidden
          style={{
            marginLeft: 8,
            background: "var(--clay)",
            color: "#fff",
            borderRadius: 999,
            padding: "1px 8px",
            fontSize: 12,
            fontWeight: 600,
          }}
        >
          {cart.count}
        </span>
      )}
    </Link>
  );
}
