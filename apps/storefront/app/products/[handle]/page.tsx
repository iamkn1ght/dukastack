import Link from "next/link";
import { notFound } from "next/navigation";
import { serverSdk } from "@/lib/sdk";
import { store } from "@/lib/store";
import { AddToCart } from "@/components/AddToCart";
import { CartBadge } from "@/components/CartBadge";

export const revalidate = 60;

export default async function ProductPage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;

  let product;
  try {
    const res = await serverSdk().storefront.getProduct(store.merchantId, handle);
    product = res.product;
  } catch {
    notFound();
  }

  return (
    <div className="wrap" style={{ padding: "20px 20px 64px" }}>
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 20,
        }}
      >
        <Link href="/" className="btn btn--ghost" style={{ minHeight: 40, padding: "6px 12px" }}>
          ← Back
        </Link>
        <CartBadge />
      </header>

      <div style={{ display: "grid", gap: 28, gridTemplateColumns: "1fr", alignItems: "start" }}>
        <div
          style={{
            aspectRatio: "1 / 1",
            background: "var(--line-soft)",
            borderRadius: 4,
            overflow: "hidden",
            maxWidth: 520,
          }}
        >
          {product.images[0] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={product.images[0]}
              alt={product.title}
              width={520}
              height={520}
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          ) : null}
        </div>

        <div style={{ maxWidth: 520 }}>
          <p className="eyebrow">{store.merchantName}</p>
          <h1 style={{ fontSize: "clamp(26px,5vw,38px)", margin: "6px 0 12px" }}>
            {product.title}
          </h1>
          {product.description && (
            <p style={{ color: "var(--ink-soft)", marginBottom: 20 }}>{product.description}</p>
          )}
          <AddToCart
            merchantId={product.merchantId}
            productHandle={product.handle}
            productTitle={product.title}
            variants={product.variants.map((v) => ({ id: v.id, title: v.title, price: v.price }))}
          />
        </div>
      </div>
    </div>
  );
}
