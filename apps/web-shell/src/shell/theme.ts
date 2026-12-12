import type { CSSProperties } from "react";

import { color, font, palette, radius, shadow, themeCss } from "@resort/ui";

/**
 * Shell theme bridge.
 *
 * The real palette lives in `@resort/ui` (docs/12 §4). This file keeps the
 * legacy names the shell grew up with so a lane can migrate one component at a
 * time without a flag day; every value now points at a semantic token.
 */
export const theme = {
  bg: color.paper0,
  surface: color.paper2,
  surfaceRaised: color.paper1,
  border: color.line,
  borderStrong: color.line,
  text: color.ink900,
  muted: color.ink600,
  faint: color.ink400,
  gold: color.yellow,
  goldBright: color.yellow,
  goldWash: color.yellowWash,
  danger: color.red,
  dangerWash: color.redWash,
  success: color.green,
  successWash: color.greenWash,
} as const;

export const eyebrowStyle: CSSProperties = {
  margin: 0,
  fontFamily: font.body,
  fontSize: 10,
  fontWeight: 700,
  letterSpacing: 3,
  textTransform: "uppercase",
  color: color.ink400,
};

export const fieldLabelStyle: CSSProperties = {
  display: "block",
  marginBottom: 6,
  fontSize: 10,
  fontWeight: 700,
  letterSpacing: 1.4,
  textTransform: "uppercase",
  color: color.ink400,
};

export const inputStyle: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  minHeight: 48,
  padding: "10px 13px",
  borderRadius: radius.card,
  border: `2px solid ${color.line}`,
  background: color.paper2,
  color: color.ink900,
  fontSize: 15,
  fontFamily: font.body,
};

export const selectStyle: CSSProperties = {
  ...inputStyle,
  padding: "8px 12px",
  fontSize: 14,
  cursor: "pointer",
};

export const cardStyle: CSSProperties = {
  border: `2px solid ${color.line}`,
  borderRadius: radius.card,
  background: color.paper2,
  boxShadow: shadow.raised,
  padding: 16,
};

export const mutedStyle: CSSProperties = {
  margin: 0,
  color: color.ink600,
  fontSize: 14,
  lineHeight: 1.5,
};

export const paletteValues = palette;

/**
 * Layout rules that cannot be expressed with inline styles: the mobile tab bar,
 * the desktop rail, safe-area insets and the responsive frame.
 */
export const shellCss = `
.hd-shell {
  min-height: 100dvh;
  background: var(--hd-paper-0);
  color: var(--hd-ink-900);
  display: flex;
  flex-direction: column;
}
.hd-shell-main {
  flex: 1;
  width: 100%;
  max-width: 1200px;
  margin: 0 auto;
  padding: 16px 16px calc(84px + env(safe-area-inset-bottom));
  box-sizing: border-box;
}
.hd-appbar {
  position: sticky;
  top: 0;
  z-index: 20;
  border-bottom: 2px solid var(--hd-line);
  background: var(--hd-paper-0);
}
.hd-appbar-inner {
  max-width: 1200px;
  margin: 0 auto;
  padding: 8px 16px;
  min-height: 56px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  box-sizing: border-box;
}
.hd-tabbar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 30;
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  border-top: 2px solid var(--hd-line);
  background: var(--hd-paper-2);
  padding-bottom: env(safe-area-inset-bottom);
}
.hd-tab {
  min-height: 60px;
  border: none;
  background: transparent;
  color: var(--hd-ink-600);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  cursor: pointer;
  padding: 6px 2px;
}
.hd-tab[aria-current="page"] { color: var(--hd-ink-900); }
.hd-tab[aria-current="page"] .hd-tab-mark {
  background: var(--hd-ink-900);
  color: var(--hd-paper-0);
}
.hd-tab-mark {
  display: grid;
  place-items: center;
  width: 36px;
  height: 26px;
  border-radius: 2px;
  color: inherit;
}
.hd-rail { display: none; }
.hd-grid { display: grid; gap: 16px; }
.hd-split { display: grid; gap: 16px; }
.hd-row { display: flex; align-items: center; gap: 10px; }
.hd-actions { display: flex; flex-wrap: wrap; gap: 10px; }
.hd-hide-mobile { display: none; }
@media (min-width: 900px) {
  .hd-shell { display: grid; grid-template-columns: 232px minmax(0, 1fr); grid-template-rows: auto 1fr; }
  .hd-shell-main { padding: 28px 32px 48px; }
  .hd-appbar { grid-column: 2; }
  .hd-tabbar { display: none; }
  .hd-rail {
    display: flex;
    flex-direction: column;
    gap: 6px;
    position: sticky;
    top: 0;
    height: 100dvh;
    box-sizing: border-box;
    border-right: 2px solid var(--hd-line);
    background: var(--hd-paper-1);
    padding: 20px 14px;
    grid-row: 1 / span 2;
  }
  .hd-hide-mobile { display: block; }
  .hd-hide-desktop { display: none; }
  .hd-split { grid-template-columns: minmax(0, 1.35fr) minmax(280px, 1fr); align-items: start; }
}
@media (prefers-reduced-motion: reduce) {
  .hd-tab, .hd-card, * { transition: none !important; animation: none !important; }
}
`;

export const globalCss = `${themeCss}\n${shellCss}`;
