import type { ReactNode } from "react";
import { Icon } from "@resort/ui";

import type { PlayLimits } from "../lib/limits.js";
import { hintStyle, palette, sectionLabelStyle, subtitleStyle, titleStyle } from "../theme.js";

export type NoticeTone = "success" | "danger" | "info";

/**
 * Red lock banner. It renders whenever the server flag is set *or* the server
 * spend has reached the cap: the UI must never wait for `locked` alone while
 * the numbers already prove the cap is hit. The reason stays visible.
 */
export function LockBanner({
  limits,
  blockedReason,
}: {
  limits: PlayLimits;
  blockedReason: string;
}) {
  return (
    <section
      role="status"
      aria-labelledby="limits-lock-heading"
      style={{
        border: `2px solid ${palette.red}`,
        borderLeftWidth: 8,
        borderRadius: 2,
        background: palette.paper2,
        padding: 14,
        display: "grid",
        gap: 6,
        boxSizing: "border-box",
      }}
    >
      <p
        style={{
          ...sectionLabelStyle,
          display: "flex",
          alignItems: "center",
          gap: 6,
          color: palette.red,
        }}
      >
        <Icon name="lock" size={14} /> Locked by the server
      </p>
      <h3 id="limits-lock-heading" style={{ ...titleStyle, fontSize: 18 }}>
        Top-ups are blocked
      </h3>
      <p style={{ ...subtitleStyle, color: palette.ink }}>
        {limits.locked
          ? "The server lock stays set until support resets it."
          : "Today's spend has reached your cap, so top-ups are blocked until tomorrow."}
      </p>
      <p style={hintStyle}>Server reason: {blockedReason}</p>
    </section>
  );
}

export function StatusNotice({ tone, children }: { tone: NoticeTone; children: ReactNode }) {
  const accent = tone === "danger" ? palette.red : tone === "success" ? palette.green : palette.blue;
  const word = tone === "danger" ? "Error" : tone === "success" ? "Saved" : "Note";

  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      aria-live="polite"
      style={{
        border: `2px solid ${palette.line}`,
        borderLeft: `8px solid ${accent}`,
        borderRadius: 2,
        background: palette.paper2,
        padding: "10px 12px",
        display: "grid",
        gap: 2,
      }}
    >
      <span style={{ ...sectionLabelStyle, color: accent }}>{word}</span>
      <span style={{ fontSize: 14, lineHeight: 1.5, color: palette.ink }}>{children}</span>
    </div>
  );
}
