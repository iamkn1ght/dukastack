import Link from "next/link";
import { serverSdk } from "@/lib/sdk";
import { store } from "@/lib/store";
import { CartBadge } from "@/components/CartBadge";

// Revalidate the catalog every 60s — fast first paint, fresh enough for retail.
export const revalidate = 60;

export default async function CatalogPage() {
  let products;
  try {
    const res = await serverSdk().storefront.listProducts(store.merchantId, { limit: 24 });
    products = res.products;
  } catch {
    return (
      <div className="wrap" style={{ padding: "48px 20px" }}>
        <div className="alert alert--error" role="alert">
          We couldn&apos;t load the store right now. Please refresh in a moment.
        </div>
      </div>
    );
  }

  return (
    <div className="wrap" style={{ padding: "28px 20px 64px" }}>
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 24,
        }}
      >
        <div>
          <p className="eyebrow">Shop · M-Pesa checkout</p>
          <h1 style={{ fontSize: "clamp(30px,6vw,44px)", margin: "6px 0 0" }}>
            {store.merchantName}
          </h1>
        </div>
        <CartBadge />
      </header>

      {products.length === 0 ? (
        <div className="card" style={{ padding: 40, textAlign: "center" }}>
          <p className="eyebrow" style={{ marginBottom: 8 }}>
            Nothing here yet
          </p>
          <p style={{ margin: 0 }}>
            This store hasn&apos;t published any products yet. Check back soon.
          </p>
        </div>
      ) : (
        <ul className="grid" style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {products.map((product) => {
            const from = product.variants[0]?.price.display ?? "";
            return (
              <li key={product.id}>
                <Link
                  href={`/products/${product.handle}`}
                  className="card"
                  style={{ height: "100%" }}
                >
                  <div
                    style={{
                      aspectRatio: "1 / 1",
                      background: "var(--line-soft)",
                      overflow: "hidden",
                    }}
                  >
                    {product.images[0] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.images[0]}
                        alt={product.title}
                        loading="lazy"
                        width={400}
                        height={400}
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      />
                    ) : null}
                  </div>
                  <div style={{ padding: 14 }}>
                    <p style={{ margin: 0, fontWeight: 600, color: "var(--ink)" }}>
                      {product.title}
                    </p>
                    <p
                      style={{
                        margin: "6px 0 0",
                        color: "var(--clay-deep)",
                        fontFamily: "JetBrains Mono, monospace",
                        fontSize: 14,
                      }}
                    >
                      {from}
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
