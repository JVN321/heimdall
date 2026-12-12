import { Button } from "@resort/ui";

/**
 * P0 shell: layout only. MF2 host config + routing + SSE listener land in P5.
 * It renders without any remote, which is exactly what the error boundary will
 * protect later.
 */
export function App() {
  return (
    <main style={{ fontFamily: "system-ui, sans-serif", padding: "2rem", maxWidth: 960 }}>
      <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <p style={{ margin: 0, letterSpacing: 2, fontSize: 12, opacity: 0.6 }}>
            RESORT LOYALTY PLATFORM
          </p>
          <h1 style={{ margin: "0.25rem 0" }}>Good evening, guest.</h1>
        </div>
        <Button variant="ghost">Sign in</Button>
      </header>

      <section
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 16,
          marginTop: 24,
        }}
      >
        {[
          ["Loyalty wallet", "Tier, points, ledger, perks"],
          ["Shows & dining", "Book, check in, offline QR pass"],
          ["Play limits", "Spend cap, session timer, self-lock"],
        ].map(([title, body]) => (
          <article key={title} style={{ border: "1px solid #2b2b2b", borderRadius: 12, padding: 16 }}>
            <h2 style={{ fontSize: 16, margin: "0 0 4px" }}>{title}</h2>
            <p style={{ margin: 0, opacity: 0.7 }}>{body}</p>
            <p style={{ margin: "12px 0 0", fontSize: 12, opacity: 0.5 }}>
              remote mounts in P5
            </p>
          </article>
        ))}
      </section>
    </main>
  );
}
