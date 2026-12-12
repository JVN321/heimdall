import type { LiveConnection, LiveMessage } from "../lib/events.js";
import { cardStyle, eyebrowStyle, theme } from "../shell/theme.js";

type ConnectionPalette = {
  label: string;
  color: string;
  border: string;
  background: string;
  glow: string;
};

const connectionPalette: Readonly<Record<LiveConnection, ConnectionPalette>> = {
  connecting: {
    label: "Connecting",
    color: theme.faint,
    border: theme.borderStrong,
    background: "transparent",
    glow: "none",
  },
  live: {
    label: "Live",
    color: "#4caf7d",
    border: "rgba(76, 175, 125, 0.45)",
    background: "rgba(76, 175, 125, 0.12)",
    glow: "0 0 8px #4caf7d",
  },
  reconnecting: {
    label: "Live updates offline",
    color: theme.goldBright,
    border: "rgba(184, 134, 11, 0.5)",
    background: theme.goldWash,
    glow: "none",
  },
};

/**
 * Connection state for the SSE feed. `reconnecting` keeps the exact wording
 * the UI spec asks for; EventSource retries in the background so the rest of
 * the shell stays usable.
 */
export function LiveConnectionDot({ connection }: { connection: LiveConnection }) {
  const palette = connectionPalette[connection];
  return (
    <span
      role="status"
      aria-live="polite"
      title={
        connection === "live"
          ? "Receiving live resort updates"
          : connection === "reconnecting"
            ? "Lost the live feed; reconnecting automatically"
            : "Opening the live feed"
      }
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 7,
        padding: "3px 9px",
        borderRadius: 999,
        border: `1px solid ${palette.border}`,
        background: palette.background,
        color: palette.color,
        fontSize: 10,
        fontWeight: 700,
        letterSpacing: 1.1,
        textTransform: "uppercase",
        whiteSpace: "nowrap",
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: 7,
          height: 7,
          borderRadius: "50%",
          background: palette.color,
          boxShadow: palette.glow,
        }}
      />
      {palette.label}
    </span>
  );
}

/** Last five SSE frames as transient toasts; expiring is owned by the hook. */
export function LiveActivityStrip({ messages }: { messages: readonly LiveMessage[] }) {
  if (messages.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      style={{
        position: "fixed",
        right: 20,
        bottom: 20,
        zIndex: 40,
        display: "flex",
        flexDirection: "column",
        gap: 8,
        width: "min(340px, calc(100vw - 40px))",
        pointerEvents: "none",
      }}
    >
      {messages.map((message) => (
        <article
          key={message.id}
          style={{
            ...cardStyle,
            padding: "10px 14px",
            borderColor: "rgba(184, 134, 11, 0.38)",
            background: "#171614",
            boxShadow: "0 14px 40px rgba(0, 0, 0, 0.45)",
          }}
        >
          <p
            style={{
              ...eyebrowStyle,
              margin: 0,
              fontSize: 9,
              letterSpacing: 1.4,
              color: theme.goldBright,
            }}
          >
            {message.type}
          </p>
          <p style={{ margin: "4px 0 0", fontSize: 13, fontWeight: 600, color: theme.text }}>
            {message.label}
          </p>
          {message.detail ? (
            <p style={{ margin: "2px 0 0", fontSize: 12, color: theme.muted }}>{message.detail}</p>
          ) : null}
        </article>
      ))}
    </div>
  );
}
