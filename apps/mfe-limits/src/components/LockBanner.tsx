import type { ReactNode } from "react";
import { border, Icon, radius } from "@resort/ui";

import type { PlayLimits } from "../lib/limits.js";
import { hintStyle, palette, sectionLabelStyle, subtitleStyle, titleStyle } from "../theme.js";

export type NoticeTone = "success" | "danger" | "info";

/**
 * Red lock banner. It renders whenever the server flag is set *or* the server
 * spend has reached the cap: the UI must never wait for `locked` alone while
 * the numbers already prove the cap is hit. The reason stays visible.
 *
 * Over glass the lock stays unmistakably red: translucent red wash, a solid
 * red left rule and a red rim — never a decorative gold accent (docs/16 §6.5).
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
        border: "1px solid rgba(224, 113, 107, 0.45)",
        borderLeft: `6px solid ${palette.red}`,
        borderRadius: radius.soft,
        background:
          "linear-gradient(158deg, rgba(224, 113, 107, 0.18), rgba(224, 113, 107, 0.04) 62%, rgba(255, 255, 255, 0.018))",
        boxShadow:
          "0 18px 44px -26px rgba(224, 113, 107, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.06)",
        padding: 16,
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
      <h3 id="limits-lock-heading" style={{ ...titleStyle, fontSize: 20 }}>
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
  const tint =
    tone === "danger" ? palette.redWash : tone === "success" ? palette.greenWash : palette.blueWash;
  const word = tone === "danger" ? "Error" : tone === "success" ? "Saved" : "Note";

  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      aria-live="polite"
      style={{
        border: border.glass,
        borderLeft: `4px solid ${accent}`,
        borderRadius: radius.soft,
        background: `linear-gradient(158deg, ${tint}, rgba(255, 255, 255, 0.035) 72%)`,
        padding: "12px 14px",
        display: "grid",
        gap: 2,
      }}
    >
      <span style={{ ...sectionLabelStyle, color: accent }}>{word}</span>
      <span style={{ fontSize: 14, lineHeight: 1.5, color: palette.ink }}>{children}</span>
    </div>
  );
}
