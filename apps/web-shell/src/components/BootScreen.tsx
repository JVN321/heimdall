import { Button } from "@resort/ui";

import { theme } from "../shell/theme.js";
import { BrandMark } from "./BrandMark.js";

const centered = {
  minHeight: "100vh",
  display: "grid",
  placeItems: "center",
  padding: 24,
  background: `radial-gradient(circle at 50% 35%, rgba(184, 134, 11, 0.12), transparent 55%), ${theme.bg}`,
  color: theme.text,
};

export function BootScreen() {
  return (
    <div style={centered}>
      <div
        aria-busy="true"
        aria-live="polite"
        style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}
      >
        <BrandMark size={52} />
        <p style={{ margin: 0, fontSize: 13, letterSpacing: 2, color: theme.muted }}>
          RESORT REWARDS
        </p>
        <p style={{ margin: 0, fontSize: 15, opacity: 0.75 }}>Opening your account…</p>
      </div>
    </div>
  );
}

export type BootFailureProps = {
  message: string;
  isRetrying: boolean;
  onRetry: () => void;
};

/**
 * Terminal state for a failed `me` probe. There is no automatic retry: a down
 * BFF must produce one error card, not a request loop.
 */
export function BootFailure({ message, isRetrying, onRetry }: BootFailureProps) {
  return (
    <div style={centered}>
      <section
        role="alert"
        style={{
          width: "100%",
          maxWidth: 460,
          border: `1px solid ${theme.border}`,
          borderTop: `2px solid ${theme.gold}`,
          borderRadius: 16,
          background: theme.surface,
          padding: "28px 26px",
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        <BrandMark />
        <p style={{ margin: "8px 0 0", fontSize: 11, letterSpacing: 2, color: theme.muted }}>
          CONNECTION PROBLEM
        </p>
        <h1 style={{ margin: 0, fontSize: 24, letterSpacing: -0.3 }}>Resort Rewards is offline.</h1>
        <p style={{ margin: 0, color: theme.muted, lineHeight: 1.55 }}>
          We could not load your session. {message}
        </p>
        <div style={{ marginTop: 8 }}>
          <Button type="button" onClick={onRetry} disabled={isRetrying}>
            {isRetrying ? "Retrying…" : "Try again"}
          </Button>
        </div>
      </section>
    </div>
  );
}
