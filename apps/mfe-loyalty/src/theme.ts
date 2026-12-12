import type { CSSProperties } from "react";

import {
  border,
  color,
  font,
  palette,
  radius,
  shadow,
  space,
  type as typeScale,
} from "@resort/ui";

/**
 * Wallet theme facade.
 *
 * The palette, type scale and shape tokens live in `@resort/ui` (see
 * docs/12-DESIGN-LANGUAGE.md §4–§6). They are CSS custom properties there, so
 * this remote follows the shell's light/dark switch without sharing React
 * context across the federation boundary — MF2 gives each remote its own module
 * instance. The legacy export names (`theme`, `cardStyle`, …) stay as light-token
 * aliases so every component in this remote keeps reading one source, and no
 * literal hex may be reintroduced here.
 */

export { border, color, font, palette, radius, shadow, space };
export const type = typeScale;

/** Colour roles by meaning, never by mood. */
export const theme = {
  bg: color.paper0,
  surface: color.paper2,
  surfaceAlt: color.paper1,
  text: color.ink900,
  textMuted: color.ink600,
  faint: color.ink400,
  border: color.line,
  hairline: color.lineSoft,
  accent: color.blue,
  positive: color.green,
  negative: color.red,
  danger: color.red,
  boost: color.yellow,
  boostWash: color.yellowWash,
  dangerWash: color.redWash,
  successWash: color.greenWash,
  infoWash: color.blueWash,
} as const;

/** The remote is a screen body: the shell owns the page frame. */
export const rootStyle: CSSProperties = {
  display: "grid",
  gap: space.xl,
  alignContent: "start",
  minWidth: 0,
  color: color.ink900,
  fontFamily: font.body,
  fontSize: 15,
  lineHeight: 1.5,
};

export const cardStyle: CSSProperties = {
  background: color.paper2,
  border: border.structural,
  borderRadius: radius.card,
  boxShadow: shadow.raised,
  padding: space.lg,
  display: "grid",
  gap: space.md,
  alignContent: "start",
  minWidth: 0,
};

export const eyebrowStyle: CSSProperties = { ...type.eyebrow };

export const sectionTitleStyle: CSSProperties = { ...type.sectionTitle };

export const mutedStyle: CSSProperties = { ...type.meta, color: color.ink600 };

export const inputStyle: CSSProperties = {
  background: color.paper2,
  color: color.ink900,
  border: border.structural,
  borderRadius: radius.card,
  padding: "0 10px",
  minHeight: 44,
  fontFamily: font.body,
  fontSize: 16,
  width: "100%",
  maxWidth: 160,
};

export const badgeStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  border: border.hairline,
  borderRadius: radius.pill,
  color: color.ink600,
  fontSize: 10,
  fontWeight: 700,
  letterSpacing: "0.1em",
  textTransform: "uppercase",
  padding: "3px 8px",
  whiteSpace: "nowrap",
};

export const dividerStyle: CSSProperties = {
  border: "none",
  borderTop: border.hairline,
  margin: `${space.xs}px 0`,
};
