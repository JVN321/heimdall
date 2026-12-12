import type { CSSProperties } from "react";

import { border, color, font, palette, radius, shadow, space, type as typeScale } from "@resort/ui";

/**
 * Wallet theme facade.
 *
 * Colour, type scale and shape live in `@resort/ui` as CSS custom properties, so
 * this remote follows the shell's dark obsidian theme without sharing React
 * context across the federation boundary (MF2 gives each remote its own module
 * instance). Chrome is delegated to the shadcn/ui primitives; this module only
 * carries layout values and the few semantic aliases components still spell out.
 */

export { border, color, font, palette, radius, shadow, space };
export const type = typeScale;

/** Colour roles by meaning, never by mood. Surfaces are flat, never glass. */
export const theme = {
  bg: color.paper0,
  surface: color.surface,
  surfaceAlt: color.surface2,
  text: color.ink900,
  textMuted: color.ink600,
  faint: color.ink400,
  border: color.line,
  hairline: color.lineSoft,
  accent: color.yellow,
  positive: color.green,
  negative: color.red,
  danger: color.red,
  boost: color.yellow,
  boostWash: color.yellowWash,
  dangerWash: color.redWash,
  successWash: color.greenWash,
  infoWash: color.blueWash,
} as const;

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

/** The remote is a screen body: the shell owns the page frame. */
export const rootStyle: CSSProperties = {
  display: "grid",
  gap: space.md,
  alignContent: "start",
  minWidth: 0,
  color: color.ink900,
  fontFamily: font.body,
  fontStyle: "normal",
  fontSize: 15,
  lineHeight: 1.5,
};

export const sectionTitleStyle: CSSProperties = {
  ...type.sectionTitle,
  fontStyle: "normal",
};

export const eyebrowStyle: CSSProperties = { ...type.eyebrow, fontStyle: "normal" };

export const mutedStyle: CSSProperties = { ...type.meta, color: color.ink600 };

/** One labelled field: a stack of label, control and inline error. */
export const fieldStyle: CSSProperties = { display: "grid", gap: 6, minWidth: 0 };

/** Inline error text under a control: colour only, never slanted. */
export const fieldErrorStyle: CSSProperties = {
  margin: 0,
  fontFamily: font.body,
  fontSize: 12,
  lineHeight: 1.4,
  color: color.red,
};
