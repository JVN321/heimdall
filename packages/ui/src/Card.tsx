import type { CSSProperties, HTMLAttributes, ReactNode } from "react";

import { color, glass, radius, shadow } from "./tokens.js";

export type CardTone = "plain" | "blue" | "yellow" | "red" | "green";

/** A tint on top of the shared frosted surface, never a flat opaque fill. */
function glassSurface(tint?: string): string {
  return tint
    ? `${tint}, linear-gradient(158deg, var(--hd-glass-strong), var(--hd-glass) 58%, rgba(255, 255, 255, 0.018))`
    : glass.background;
}

const TONE_BG: Record<CardTone, string> = {
  plain: glassSurface(),
  blue: glassSurface("linear-gradient(158deg, rgba(156, 196, 240, 0.14), rgba(156, 196, 240, 0.02))"),
  yellow: glassSurface("linear-gradient(158deg, rgba(201, 168, 106, 0.18), rgba(201, 168, 106, 0.025))"),
  red: glassSurface("linear-gradient(158deg, rgba(224, 113, 107, 0.16), rgba(224, 113, 107, 0.02))"),
  green: glassSurface("linear-gradient(158deg, rgba(123, 211, 180, 0.15), rgba(123, 211, 180, 0.02))"),
};

export function Card({
  children,
  tone = "plain",
  raised = true,
  padding = 18,
  style,
  ...rest
}: HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
  tone?: CardTone;
  raised?: boolean;
  padding?: number;
}) {
  return (
    <div
      {...rest}
      style={{
        border: `1px solid ${color.lineSoft}`,
        borderRadius: radius.card,
        background: TONE_BG[tone],
        backdropFilter: glass.backdropFilter,
        WebkitBackdropFilter: glass.WebkitBackdropFilter,
        boxShadow: raised ? shadow.raised : shadow.none,
        padding,
        color: color.ink900,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export type PillTone = "ink" | "blue" | "yellow" | "red" | "green" | "quiet";

const PILL: Record<PillTone, CSSProperties> = {
  ink: {
    background: "linear-gradient(135deg, var(--hd-gold-bright), var(--hd-yellow) 58%)",
    color: "#14100A",
    borderColor: "rgba(255, 255, 255, 0.24)",
  },
  blue: { background: "rgba(156, 196, 240, 0.10)", color: color.blue, borderColor: "rgba(156, 196, 240, 0.34)" },
  yellow: { background: "rgba(201, 168, 106, 0.12)", color: color.goldBright, borderColor: "rgba(201, 168, 106, 0.40)" },
  red: { background: "rgba(224, 113, 107, 0.12)", color: color.red, borderColor: "rgba(224, 113, 107, 0.42)" },
  green: { background: "rgba(123, 211, 180, 0.12)", color: color.green, borderColor: "rgba(123, 211, 180, 0.38)" },
  quiet: { background: "var(--hd-glass)", color: color.ink600, borderColor: color.lineSoft },
};

export function Pill({
  children,
  tone = "quiet",
  style,
}: {
  children: ReactNode;
  tone?: PillTone;
  style?: CSSProperties;
}) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "4px 9px",
        border: "1px solid",
        borderRadius: radius.pill,
        fontSize: 10,
        fontWeight: 700,
        letterSpacing: "0.1em",
        textTransform: "uppercase",
        lineHeight: 1.4,
        whiteSpace: "nowrap",
        ...PILL[tone],
        ...style,
      }}
    >
      {children}
    </span>
  );
}
