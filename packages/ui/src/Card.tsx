import type { CSSProperties, HTMLAttributes, ReactNode } from "react";

import { color, radius, shadow } from "./tokens.js";

export type CardTone = "plain" | "blue" | "yellow" | "red" | "green";

const TONE_BG: Record<CardTone, string> = {
  plain: color.paper2,
  blue: color.blueWash,
  yellow: color.yellowWash,
  red: color.redWash,
  green: color.greenWash,
};

export function Card({
  children,
  tone = "plain",
  raised = true,
  padding = 16,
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
        border: `2px solid ${color.line}`,
        borderRadius: radius.card,
        background: TONE_BG[tone],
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
  ink: { background: color.ink900, color: color.paper0, borderColor: color.line },
  blue: { background: color.blueWash, color: color.blue, borderColor: color.blue },
  yellow: { background: color.yellowWash, color: color.ink900, borderColor: color.yellow },
  red: { background: color.redWash, color: color.red, borderColor: color.red },
  green: { background: color.greenWash, color: color.green, borderColor: color.green },
  quiet: { background: "transparent", color: color.ink600, borderColor: color.lineSoft },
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
        padding: "3px 8px",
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
