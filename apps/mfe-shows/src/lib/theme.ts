import type { CSSProperties } from "react";

import { border, color, font, glass, radius, shadow } from "@resort/ui";

/**
 * Typography roles from docs/16. `packages/ui` publishes the scale as `type`,
 * which `index.ts` cannot re-export (a bare `type` reads as a type modifier),
 * so the two roles this lane needs are pinned here.
 */
const typeTokens = {
  eyebrow: {
    margin: 0,
    fontFamily: font.body,
    fontSize: 10,
    fontWeight: 700,
    letterSpacing: "0.16em",
    textTransform: "uppercase" as const,
    color: color.ink400,
  },
  sectionTitle: {
    margin: 0,
    fontFamily: font.display,
    fontSize: 20,
    lineHeight: 1.15,
    letterSpacing: "-0.02em",
    fontWeight: 600,
    color: color.ink900,
  },
  meta: {
    margin: 0,
    fontFamily: font.body,
    fontSize: 12,
    lineHeight: 1.45,
    fontWeight: 500,
    color: color.ink400,
  },
} as const;

/**
 * Local aliases for the `@resort/ui` tokens.
 *
 * Keys keep their historical names so the pass and desk components stay stable;
 * every value is a semantic token, so the obsidian dark theme and the light
 * alternative both follow the shell's `data-theme`.
 */
export const theme = {
  bg: color.paper0,
  surface: color.paper2,
  surfaceRaised: color.paper2,
  border: color.lineSoft,
  borderStrong: color.line,
  text: color.ink900,
  muted: color.ink600,
  faint: color.ink400,
  /** Orange accent: badges, totals hairlines, focus detail. */
  accent: color.yellow,
  accentBright: color.goldBright,
  accentWash: color.yellowWash,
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
  padding: 14,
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

/** One orange hairline, for emphasis only (totals, active rows). */
export const accentHairline = `1px solid ${color.line}`;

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

