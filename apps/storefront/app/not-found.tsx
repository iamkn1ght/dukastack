import Link from "next/link";

export default function NotFound() {
  return (
    <div className="wrap" style={{ padding: "80px 20px", textAlign: "center", maxWidth: 480 }}>
      <p className="eyebrow" style={{ marginBottom: 8 }}>
        404
      </p>
      <h1 style={{ fontSize: 32, margin: "0 0 12px" }}>We couldn&apos;t find that</h1>
      <p style={{ color: "var(--ink-soft)", marginBottom: 24 }}>
        The product may have sold out or moved.
      </p>
      <Link href="/" className="btn btn--clay">
        Back to the store
      </Link>
    </div>
  );
}
