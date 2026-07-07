import Link from "next/link";
import { store } from "@/lib/store";
import { CartView } from "@/components/CartView";
import { CheckoutClient } from "@/components/CheckoutClient";

export const metadata = { title: "Checkout · Dukastack" };

/**
 * Checkout page (STF-2). Cart on top, on-site M-Pesa payment below — the customer
 * never leaves the store. Client components own the interactivity; this shell is
 * a fast server render.
 */
export default function CheckoutPage() {
  return (
    <div className="wrap" style={{ padding: "24px 20px 64px", maxWidth: 640 }}>
      <header style={{ marginBottom: 20 }}>
        <Link href="/" className="btn btn--ghost" style={{ minHeight: 40, padding: "6px 12px" }}>
          ← Keep shopping
        </Link>
        <h1 style={{ fontSize: "clamp(26px,5vw,36px)", margin: "16px 0 0" }}>Checkout</h1>
      </header>

      <section aria-label="Your cart" style={{ marginBottom: 28 }}>
        <CartView merchantId={store.merchantId} />
      </section>

      <section aria-label="Payment" className="card" style={{ padding: 20 }}>
        <p className="eyebrow" style={{ marginBottom: 12 }}>
          Pay with M-Pesa
        </p>
        <CheckoutClient merchantName={store.merchantName} />
      </section>

      <p style={{ marginTop: 20, fontSize: 13, color: "var(--muted)", textAlign: "center" }}>
        Secured by Dukastack · Payments settle over M-Pesa. Your number is only used for this order.
      </p>
    </div>
  );
}
