import { BrandMark, Button, border, color, font, glass, radius, shadow } from "@resort/ui";

const centered = {
  minHeight: "100dvh",
  display: "grid" as const,
  placeItems: "center" as const,
  padding: 24,
  background: "transparent",
  color: color.ink900,
};

export function BootScreen() {
  return (
    <div style={centered}>
      <div
        aria-busy="true"
        aria-live="polite"
        style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}
      >
        <BrandMark size={56} />
        <p
          className="hd-gold-text"
          style={{
            margin: 0,
            fontFamily: font.display,
            fontSize: 13,
            fontWeight: 600,
            letterSpacing: "0.18em",
          }}
        >
          HEIMDALL
        </p>
        <p style={{ margin: 0, fontSize: 14, color: color.ink600 }}>Opening your account…</p>
      </div>
    </div>
  );
}

export type BootFailureProps = {
  message: string;
  isRetrying: boolean;
  onRetry: () => void;
};

/** Terminal state for a failed `me` probe: one error card, never a retry loop. */
export function BootFailure({ message, isRetrying, onRetry }: BootFailureProps) {
  return (
    <div style={centered}>
      <section
        role="alert"
        style={{
          width: "100%",
          maxWidth: 440,
          border: border.structural,
          borderRadius: radius.card,
          background: glass.background,
          backdropFilter: glass.backdropFilter,
          WebkitBackdropFilter: glass.WebkitBackdropFilter,
          boxShadow: shadow.raised,
          padding: "26px 22px",
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        <BrandMark size={40} />
        <h1 style={{ margin: 0, fontFamily: font.display, fontSize: 26, letterSpacing: "-0.02em" }}>
          The resort is not answering.
        </h1>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: color.ink600 }}>
          {message}
        </p>
        <p style={{ margin: 0, fontSize: 12, color: color.ink400 }}>
          Start the BFF pair and the web shell, then retry.
        </p>
        <Button onClick={onRetry} disabled={isRetrying} style={{ alignSelf: "flex-start", marginTop: 4 }}>
          {isRetrying ? "Retrying…" : "Retry"}
        </Button>
      </section>
    </div>
  );
}
