"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useCart } from "@/lib/cart";

interface Variant {
  id: string;
  title: string;
  price: { minorUnits: string; currency: string; display: string };
}

interface Props {
  merchantId: string;
  productHandle: string;
  productTitle: string;
  variants: Variant[];
}

/**
 * Variant picker + add-to-cart with an optimistic "Added" confirmation. Fully
 * keyboard operable; the live region announces the result to screen readers.
 */
export function AddToCart({ merchantId, productHandle, productTitle, variants }: Props) {
  const cart = useCart();
  const router = useRouter();
  const [variantId, setVariantId] = useState(variants[0]?.id ?? "");
  const [added, setAdded] = useState(false);

  const variant = variants.find((v) => v.id === variantId) ?? variants[0];
  if (!variant) return null;

  function add() {
    cart.add(
      {
        variantId: variant!.id,
        productHandle,
        title: `${productTitle} — ${variant!.title}`,
        unitPriceMinor: variant!.price.minorUnits,
        currency: variant!.price.currency,
        quantity: 1,
      },
      merchantId,
    );
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1800);
  }

  return (
    <div>
      {variants.length > 1 && (
        <div className="field">
          <label htmlFor="variant">Option</label>
          <select
            id="variant"
            value={variantId}
            onChange={(e) => setVariantId(e.target.value)}
            style={{
              minHeight: 48,
              padding: "12px 14px",
              border: "1px solid var(--line)",
              borderRadius: 4,
              fontSize: 16,
            }}
          >
            {variants.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title} — {v.price.display}
              </option>
            ))}
          </select>
        </div>
      )}

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button className="btn btn--clay" onClick={add} aria-live="polite">
          {added ? "Added ✓" : `Add to cart · ${variant.price.display}`}
        </button>
        <button className="btn btn--ghost" onClick={() => router.push(`/checkout`)}>
          Go to checkout
        </button>
      </div>
      <p role="status" className="visually-hidden">
        {added ? `${productTitle} added to cart` : ""}
      </p>
    </div>
  );
}
