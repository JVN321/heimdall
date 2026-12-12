import type { CSSProperties } from "react";

import { border, color, font, glass, radius, shadow } from "@resort/ui";

/**
 * Typography roles from docs/16. `packages/ui` publishes the scale as `type`,
 * which `index.ts` cannot re-export (a bare `type` reads as a type modifier),
 * so the two roles this lane needs are pinned here until that export exists.
 */
const typeTokens = {
  eyebrow: {
    margin: 0,
    fontFamily: font.body,
    fontSize: 10,
    fontWeight: 700,
    letterSpacing: "0.14em",
    textTransform: "uppercase" as const,
    color: color.ink400,
  },
  sectionTitle: {
    margin: 0,
    fontFamily: font.display,
    fontSize: 20,
    lineHeight: 1.15,
    letterSpacing: "-0.01em",
    fontWeight: 600,
    color: color.ink900,
  },
  meta: {
    margin: 0,
    fontFamily: font.body,
    fontSize: 12,
    lineHeight: 1.4,
    fontWeight: 500,
    color: color.ink400,
  },
} as const;

/**
 * Local aliases for the `@resort/ui` tokens.
 *
 * The keys are historical (the first dark build) and are kept so the pass and
 * desk components owned by the pass lane keep compiling. Every value is a
 * semantic token, so light/dark follow the shell's `data-theme`.
 */
export const theme = {
  bg: color.paper0,
  surface: color.paper2,
  surfaceRaised: color.paper2,
  border: color.line,
  borderStrong: color.line,
  text: color.ink900,
  muted: color.ink600,
  faint: color.ink400,
  gold: color.yellow,
  /**
   * Legacy name for "attention text". Yellow fails contrast as text on paper,
   * so the yellow wash/block carries the signal and the text stays ink.
   */
  goldBright: color.ink900,
  goldWash: color.yellowWash,
  danger: color.red,
  dangerWash: color.redWash,
  success: color.green,
  successWash: color.greenWash,
  blue: color.blue,
  blueWash: color.blueWash,
} as const;

export const cardStyle: CSSProperties = {
  border: border.glass,
  borderRadius: radius.card,
  background: glass.background,
  backdropFilter: glass.backdropFilter,
  WebkitBackdropFilter: glass.WebkitBackdropFilter,
  padding: 18,
  color: color.ink900,
  boxShadow: shadow.raised,
};

export const insetCardStyle: CSSProperties = {
  border: border.glass,
  borderRadius: radius.soft,
  background: "rgba(255, 255, 255, 0.035)",
  padding: 12,
  color: color.ink900,
};

/** One champagne hairline, for emphasis only (totals, active rows). */
export const goldHairline = `1px solid ${color.line}`;

/** Frosted glass without padding: the surround for a white QR card, chips. */
export const glassSurface: CSSProperties = {
  background: glass.background,
  backdropFilter: glass.backdropFilter,
  WebkitBackdropFilter: glass.WebkitBackdropFilter,
};

export const eyebrowStyle: CSSProperties = {
  ...typeTokens.eyebrow,
};

export const sectionHeadingStyle: CSSProperties = {
  ...typeTokens.sectionTitle,
  margin: "6px 0 0",
};

export const mutedTextStyle: CSSProperties = {
  ...typeTokens.meta,
  color: color.ink600,
  fontSize: 13,
  lineHeight: 1.5,
};

export const inputStyle: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  minHeight: 46,
  padding: "10px 13px",
  borderRadius: 14,
  border: border.glass,
  background: "rgba(255, 255, 255, 0.04)",
  color: color.ink900,
  fontSize: 15,
  fontFamily: font.body,
};

export const selectStyle: CSSProperties = {
  ...inputStyle,
  padding: "8px 10px",
  cursor: "pointer",
};

/** Champagne-gold fill: the boost signal, noir text for contrast. */
export const badgeStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  padding: "2px 8px",
  borderRadius: radius.pill,
  border: `1px solid rgba(255, 255, 255, 0.22)`,
  background: "linear-gradient(135deg, var(--hd-gold-bright), var(--hd-yellow) 60%)",
  color: "#14100A",
  fontWeight: 700,
  fontSize: 11,
  letterSpacing: "0.02em",
  whiteSpace: "nowrap",
};

export const pillStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  padding: "2px 8px",
  borderRadius: radius.pill,
  border: `1px solid ${color.lineSoft}`,
  color: color.ink600,
  fontSize: 10,
  fontWeight: 700,
  letterSpacing: "0.1em",
  textTransform: "uppercase",
  whiteSpace: "nowrap",
};
