import type { CSSProperties } from "react";

import { border, color, font, glass, radius, shadow, space } from "@resort/ui";

/**
 * Luxury Noir tokens for the limits remote.
 *
 * Every value comes from `@resort/ui` (docs/16-LUXURY-NOIR-DESIGN.md), so the
 * shell and this federated remote share one theme. The named exports are kept
 * because the widget and its components import them directly; no literal dark
 * hex lives in this remote.
 */
export const palette = {
  paper0: color.paper0,
  paper1: color.paper1,
  paper2: color.paper2,
  ink: color.ink900,
  inkSoft: color.ink600,
  inkFaint: color.ink400,
  line: color.line,
  lineSoft: color.lineSoft,
  blue: color.blue,
  blueWash: color.blueWash,
  yellow: color.yellow,
  goldBright: color.goldBright,
  yellowWash: color.yellowWash,
  red: color.red,
  redWash: color.redWash,
  green: color.green,
  greenWash: color.greenWash,
} as const;

export const cardStyle: CSSProperties = {
  border: border.glass,
  borderRadius: radius.card,
  background: glass.background,
  backdropFilter: glass.backdropFilter,
  WebkitBackdropFilter: glass.WebkitBackdropFilter,
  color: palette.ink,
  padding: space.xl,
  boxSizing: "border-box",
  boxShadow: shadow.raised,
};

/**
 * Inner rows sit inside the card's single glass layer, so they use a
 * translucent wash instead of nesting another blur (docs/16 §3).
 */
export const innerCardStyle: CSSProperties = {
  border: border.glass,
  borderRadius: radius.soft,
  background: "rgba(255, 255, 255, 0.035)",
  color: palette.ink,
  padding: space.lg,
  boxSizing: "border-box",
  minWidth: 0,
};

/** Gold hairline for emphasis; the champagne accent is a signal, not a fill. */
export const goldHairline = `1px solid ${palette.line}`;

export const eyebrowStyle: CSSProperties = {
  margin: 0,
  fontFamily: font.body,
  fontSize: 10,
  fontWeight: 700,
  letterSpacing: "0.16em",
  textTransform: "uppercase",
  color: palette.inkFaint,
};

export const titleStyle: CSSProperties = {
  margin: 0,
  fontFamily: font.display,
  fontSize: 30,
  lineHeight: 1.06,
  letterSpacing: "-0.035em",
  fontWeight: 600,
  fontStyle: "normal",
  color: palette.ink,
  fontVariantNumeric: "tabular-nums",
};

export const subtitleStyle: CSSProperties = {
  margin: 0,
  fontFamily: font.body,
  fontSize: 14,
  lineHeight: 1.5,
  color: palette.inkSoft,
};

export const sectionLabelStyle: CSSProperties = {
  margin: 0,
  fontFamily: font.body,
  fontSize: 10,
  fontWeight: 700,
  letterSpacing: "0.16em",
  textTransform: "uppercase",
  color: palette.inkFaint,
};

export const labelStyle: CSSProperties = {
  display: "block",
  marginBottom: 6,
  fontFamily: font.body,
  fontSize: 12,
  fontWeight: 600,
  letterSpacing: "0.02em",
  color: palette.inkSoft,
};

export const inputStyle: CSSProperties = {
  width: "100%",
  minHeight: 50,
  boxSizing: "border-box",
  padding: "11px 14px",
  borderRadius: 14,
  border: border.glass,
  background: "rgba(255, 255, 255, 0.04)",
  color: palette.ink,
  fontSize: 16,
  fontFamily: font.body,
  fontVariantNumeric: "tabular-nums",
};

export const hintStyle: CSSProperties = {
  margin: 0,
  fontFamily: font.body,
  fontSize: 11.5,
  lineHeight: 1.45,
  color: palette.inkFaint,
};

export const errorTextStyle: CSSProperties = {
  margin: "6px 0 0",
  fontFamily: font.body,
  fontSize: 12,
  lineHeight: 1.4,
  fontWeight: 600,
  color: palette.red,
};

export const monoStyle: CSSProperties = {
  margin: 0,
  fontFamily: font.mono,
  fontSize: 11.5,
  lineHeight: 1.5,
  color: palette.inkFaint,
};

/**
 * Plain CSS for states inline styles cannot express: focus rings and the
 * native disclosure marker. The focus ring uses longhand outline properties
 * because the design language bans thick solid card borders.
 * No looping animation — a lock is a state, not a heartbeat (docs/16 §6).
 */
export const LIMITS_CSS = `
.resort-limits-shell input:focus-visible,
.resort-limits-shell button:focus-visible {
  outline-width: 2px;
  outline-style: solid;
  outline-color: var(--hd-yellow);
  outline-offset: 3px;
}
.resort-limits-shell summary:focus-visible {
  outline-width: 2px;
  outline-style: solid;
  outline-color: var(--hd-yellow);
  outline-offset: -4px;
}
.resort-limits-shell input::placeholder {
  color: var(--hd-ink-400);
  opacity: 1;
}
.resort-limits-shell input {
  transition: border-color 160ms cubic-bezier(0.2, 0, 0, 1),
    background 160ms cubic-bezier(0.2, 0, 0, 1);
}
.resort-limits-shell summary {
  list-style: none;
  cursor: pointer;
  transition: background 160ms cubic-bezier(0.2, 0, 0, 1);
}
.resort-limits-shell summary:hover {
  background: rgba(255, 255, 255, 0.03);
}
.resort-limits-shell summary::-webkit-details-marker {
  display: none;
}
.resort-limits-shell .resort-limits-chevron {
  transition: transform 160ms cubic-bezier(0.2, 0, 0, 1);
}
.resort-limits-shell details[open] .resort-limits-chevron {
  transform: rotate(90deg);
}
`;
