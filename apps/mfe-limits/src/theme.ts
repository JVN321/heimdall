import type { CSSProperties } from "react";

import { color, font } from "@resort/ui";

/**
 * Dark Obsidian tokens for the play-limits remote.
 *
 * Every colour resolves through a `@resort/ui` CSS variable, so the shell and
 * this federated remote share one theme without sharing React context. No
 * literal hex lives in this remote.
 */
export const palette = {
  ink: color.ink900,
  inkSoft: color.ink600,
  inkFaint: color.ink400,
  line: color.line,
  lineSoft: color.lineSoft,
  orange: color.yellow,
  orangeSoft: color.goldBright,
  orangeWash: color.yellowWash,
  red: color.red,
  redWash: color.redWash,
  green: color.green,
  greenWash: color.greenWash,
  blue: color.blue,
  blueWash: color.blueWash,
} as const;

export const eyebrowStyle: CSSProperties = {
  margin: 0,
  fontFamily: font.body,
  fontSize: 10,
  fontWeight: 700,
  fontStyle: "normal",
  letterSpacing: "0.16em",
  textTransform: "uppercase",
  color: palette.inkFaint,
};

export const titleStyle: CSSProperties = {
  margin: 0,
  fontFamily: font.display,
  fontSize: "clamp(22px, 6vw, 30px)",
  lineHeight: 1.06,
  letterSpacing: "-0.035em",
  fontWeight: 600,
  fontStyle: "normal",
  color: palette.ink,
  fontVariantNumeric: "tabular-nums",
};

/**
 * Flat section separation: a single hairline above the content, no enclosing
 * surface or elevation. Components spread this first, then add their layout.
 */
export const sectionStyle: CSSProperties = {
  borderTop: `1px solid ${palette.lineSoft}`,
  paddingTop: 20,
  minWidth: 0,
};

export const sectionHeadingStyle: CSSProperties = {
  margin: "4px 0 0",
  fontFamily: font.display,
  fontSize: 18,
  lineHeight: 1.18,
  fontWeight: 600,
  letterSpacing: "-0.02em",
  fontStyle: "normal",
  color: palette.ink,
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
  fontStyle: "normal",
  letterSpacing: "0.16em",
  textTransform: "uppercase",
  color: palette.inkFaint,
};

export const hintStyle: CSSProperties = {
  margin: 0,
  fontFamily: font.body,
  fontSize: 12,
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

/** Screen-reader-only status text for skeleton regions. */
export const srOnlyStyle: CSSProperties = {
  position: "absolute",
  width: 1,
  height: 1,
  margin: -1,
  padding: 0,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
  border: 0,
};

/**
 * Plain CSS for the states inline styles cannot express: the native disclosure
 * marker, its rotation and the shared hover wash. Focus rings come from the
 * global `:focus-visible` rule in `themeCss`, so they cannot drift.
 */
export const LIMITS_CSS = `
.resort-limits-shell summary {
  list-style: none;
  cursor: pointer;
  transition: background 160ms cubic-bezier(0.2, 0, 0, 1);
}
.resort-limits-shell summary::-webkit-details-marker {
  display: none;
}
.resort-limits-shell summary:hover {
  background: var(--hd-hover);
}
.resort-limits-shell .resort-limits-chevron {
  display: inline-flex;
  transition: transform 160ms cubic-bezier(0.2, 0, 0, 1);
}
.resort-limits-shell details[open] .resort-limits-chevron {
  transform: rotate(90deg);
}
.resort-limits-shell input {
  font-variant-numeric: tabular-nums;
}
`;
