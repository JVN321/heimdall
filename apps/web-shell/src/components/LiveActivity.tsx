import type { LiveConnection, LiveMessage } from "../lib/events.js";
import { border, color, font, glass, radius, shadow } from "@resort/ui";

type ConnectionPalette = {
  label: string;
  color: string;
};

const connectionPalette: Readonly<Record<LiveConnection, ConnectionPalette>> = {
  connecting: { label: "Connecting", color: color.ink400 },
  live: { label: "Live", color: color.green },
  reconnecting: { label: "Offline", color: color.red },
};

/** Compact live indicator used inside the app bar. */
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
        gap: 6,
        fontSize: 10,
        fontWeight: 700,
        letterSpacing: "0.1em",
        textTransform: "uppercase",
        color: palette.color,
        whiteSpace: "nowrap",
      }}
    >
      <span
        aria-hidden="true"
        style={{ width: 7, height: 7, borderRadius: 999, background: palette.color }}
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
        right: 12,
        bottom: "calc(78px + env(safe-area-inset-bottom))",
        zIndex: 40,
        display: "flex",
        flexDirection: "column",
        gap: 8,
        width: "min(320px, calc(100vw - 24px))",
        pointerEvents: "none",
      }}
    >
      {messages.map((message) => (
        <article
          key={message.id}
          style={{
            border: border.glass,
            borderRadius: radius.soft,
            background: glass.background,
            backdropFilter: glass.backdropFilter,
            WebkitBackdropFilter: glass.WebkitBackdropFilter,
            boxShadow: shadow.raised,
            padding: "9px 12px",
          }}
        >
          <p
            style={{
              margin: 0,
              fontFamily: font.body,
              fontSize: 9,
              fontWeight: 700,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color: color.ink400,
            }}
          >
            {message.label}
          </p>
          {message.detail ? (
            <p style={{ margin: "3px 0 0", fontSize: 12.5, color: color.ink600 }}>
              {message.detail}
            </p>
          ) : null}
        </article>
      ))}
    </div>
  );
}
