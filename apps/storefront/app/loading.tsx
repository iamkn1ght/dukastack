/** Catalog loading skeleton — keeps the layout stable (no CLS) while data streams. */
export default function Loading() {
  return (
    <div className="wrap" style={{ padding: "28px 20px 64px" }}>
      <div className="skeleton" style={{ height: 40, width: 240, marginBottom: 24 }} />
      <ul className="grid" style={{ listStyle: "none", padding: 0, margin: 0 }}>
        {Array.from({ length: 6 }).map((_, i) => (
          <li key={i} className="card">
            <div className="skeleton" style={{ aspectRatio: "1 / 1" }} />
            <div style={{ padding: 14 }}>
              <div className="skeleton" style={{ height: 16, width: "80%", marginBottom: 8 }} />
              <div className="skeleton" style={{ height: 14, width: "40%" }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
