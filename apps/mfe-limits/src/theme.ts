import type { CSSProperties } from "react";

import { border, color, font, radius, shadow, space } from "@resort/ui";

/**
 * Light-first Bauhaus tokens for the limits remote.
 *
 * Every value comes from `@resort/ui` (docs/12-DESIGN-LANGUAGE.md §4, §6), so
 * the shell and this federated remote share one theme. The named exports are
 * kept because the widget and its components import them directly; no literal
 * dark hex lives in this remote.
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
  yellowWash: color.yellowWash,
  red: color.red,
  redWash: color.redWash,
  green: color.green,
  greenWash: color.greenWash,
} as const;

export const cardStyle: CSSProperties = {
  border: border.structural,
  borderRadius: radius.card,
  background: palette.paper2,
  color: palette.ink,
  padding: space.xl,
  boxSizing: "border-box",
  boxShadow: shadow.raised,
};

export const innerCardStyle: CSSProperties = {
  border: border.structural,
  borderRadius: radius.card,
  background: palette.paper1,
  color: palette.ink,
  padding: space.lg,
  boxSizing: "border-box",
  minWidth: 0,
};

export const eyebrowStyle: CSSProperties = {
  margin: 0,
  fontFamily: font.body,
  fontSize: 10,
  fontWeight: 700,
  letterSpacing: "0.14em",
  textTransform: "uppercase",
  color: palette.inkFaint,
};

export const titleStyle: CSSProperties = {
  margin: 0,
  fontFamily: font.display,
  fontSize: 28,
  lineHeight: 1.05,
  letterSpacing: "-0.02em",
  fontWeight: 700,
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
  letterSpacing: "0.14em",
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
  minHeight: 48,
  boxSizing: "border-box",
  padding: "11px 13px",
  borderRadius: radius.card,
  border: border.structural,
  background: palette.paper0,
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
 * native disclosure marker. No looping animation — a lock is a state, not a
 * heartbeat (docs/12 §8).
 */
export const LIMITS_CSS = `
.resort-limits-shell input:focus-visible,
.resort-limits-shell button:focus-visible,
.resort-limits-shell summary:focus-visible {
  outline: 2px solid var(--hd-blue);
  outline-offset: 2px;
}
.resort-limits-shell summary {
  list-style: none;
  cursor: pointer;
}
.resort-limits-shell summary::-webkit-details-marker {
  display: none;
}
.resort-limits-shell .resort-limits-chevron {
  transition: transform 120ms cubic-bezier(0.2, 0, 0, 1);
}
.resort-limits-shell details[open] .resort-limits-chevron {
  transform: rotate(90deg);
}
`;
