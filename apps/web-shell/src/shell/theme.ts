import type { CSSProperties } from "react";

import { color, font, glass, palette, radius, shadow, themeCss } from "@resort/ui";

/**
 * Shell theme bridge.
 *
 * The real palette lives in `@resort/ui` (obsidian `#120f17`, crisp white,
 * vibrant orange `#f97316`). This file keeps the legacy names the shell grew up
 * with so a lane can migrate one component at a time; every value points at a
 * semantic token.
 */
export const theme = {
  bg: color.paper0,
  surface: color.paper2,
  surfaceRaised: color.paper1,
  border: color.lineSoft,
  borderStrong: color.line,
  text: color.ink900,
  muted: color.ink600,
  faint: color.ink400,
  gold: color.yellow,
  goldBright: color.goldBright,
  goldWash: color.yellowWash,
  orange: color.yellow,
  orangeBright: color.goldBright,
  orangeWash: color.yellowWash,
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
  letterSpacing: "0.16em",
  textTransform: "uppercase",
  color: color.ink400,
};

export const fieldLabelStyle: CSSProperties = {
  display: "block",
  marginBottom: 6,
  fontSize: 10,
  fontWeight: 700,
  letterSpacing: "0.14em",
  textTransform: "uppercase",
  color: color.ink400,
};

export const inputStyle: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  minHeight: 48,
  padding: "11px 14px",
  borderRadius: radius.soft,
  border: "1px solid var(--input)",
  background: "var(--hd-glass)",
  color: color.ink900,
  fontSize: 14,
  fontFamily: font.body,
};

export const selectStyle: CSSProperties = {
  ...inputStyle,
  cursor: "pointer",
};

export const cardStyle: CSSProperties = {
  border: `1px solid ${color.lineSoft}`,
  borderRadius: radius.card,
  background: glass.background,
  backdropFilter: glass.backdropFilter,
  WebkitBackdropFilter: glass.WebkitBackdropFilter,
  boxShadow: shadow.raised,
  padding: 18,
};

export const mutedStyle: CSSProperties = {
  margin: 0,
  color: color.ink600,
  fontSize: 14,
  lineHeight: 1.55,
};

export const paletteValues = palette;

/**
 * Layout rules that cannot be expressed with inline styles: the ambient
 * background layer, the floating mobile dock, the desktop rail, safe-area
 * insets, glass app bar and the frame.
 */
export const shellCss = `
.hd-app-root {
  position: relative;
  min-height: 100dvh;
  isolation: isolate;
}
.hd-app-layer {
  position: relative;
  z-index: 1;
  min-height: 100dvh;
}
.hd-shell {
  min-height: 100dvh;
  background: transparent;
  color: var(--hd-ink-900);
  display: flex;
  flex-direction: column;
}
.hd-shell-main {
  flex: 1;
  width: 100%;
  max-width: 1180px;
  margin: 0 auto;
  padding: 14px 16px calc(104px + env(safe-area-inset-bottom));
  box-sizing: border-box;
}
.hd-appbar {
  position: sticky;
  top: 0;
  z-index: 20;
  padding-top: env(safe-area-inset-top);
  border-bottom: 1px solid var(--hd-line-soft);
  background: rgba(15, 12, 20, 0.78);
  backdrop-filter: blur(36px) saturate(150%);
  -webkit-backdrop-filter: blur(36px) saturate(150%);
}
[data-theme="light"] .hd-appbar { background: rgba(250, 248, 245, 0.72); }
.hd-appbar-inner {
  max-width: 1180px;
  margin: 0 auto;
  padding: 9px 16px;
  min-height: 60px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  box-sizing: border-box;
}
.hd-tabbar {
  position: fixed;
  left: 12px;
  right: 12px;
  bottom: calc(10px + env(safe-area-inset-bottom));
  z-index: 30;
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  border: 1px solid var(--hd-line-soft);
  border-radius: 22px;
  background: rgba(15, 12, 20, 0.86);
  backdrop-filter: blur(40px) saturate(160%);
  -webkit-backdrop-filter: blur(40px) saturate(160%);
  box-shadow: 0 24px 60px -24px rgba(0, 0, 0, 0.9), inset 0 1px 0 rgba(255, 255, 255, 0.07);
  overflow: hidden;
}
[data-theme="light"] .hd-tabbar { background: rgba(255, 255, 255, 0.78); }
.hd-tab {
  min-height: 58px;
  border: none;
  background: transparent;
  color: var(--hd-ink-400);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  cursor: pointer;
  padding: 7px 2px;
  transition: color 140ms;
}
.hd-tab[aria-current="page"] { color: var(--hd-ink-900); }
.hd-tab[aria-current="page"] .hd-tab-mark {
  background: linear-gradient(135deg, #FED7AA, #F97316 58%, #C2410C);
  color: #FFFFFF;
  box-shadow: 0 10px 26px -12px rgba(249, 115, 22, 0.75);
}
.hd-tab-mark {
  display: grid;
  place-items: center;
  width: 40px;
  height: 26px;
  border-radius: 10px;
  color: inherit;
  transition: background 140ms, box-shadow 140ms;
}
.hd-rail { display: none; }
.hd-grid { display: grid; gap: 16px; }
.hd-split { display: grid; gap: 16px; }
.hd-grid > *, .hd-split > *, .hd-home-pair > *, .hd-kpi-grid > *, .hd-form-grid > * { min-width: 0; }
.hd-row { display: flex; align-items: center; gap: 10px; }
.hd-actions { display: flex; flex-wrap: wrap; gap: 10px; }
.hd-kpi-grid {
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(auto-fit, minmax(158px, 1fr));
}
.hd-form-grid {
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(auto-fit, minmax(168px, 1fr));
  align-items: end;
}
.hd-hide-mobile { display: none; }
.hd-login-wrap {
  min-height: 100dvh;
  display: grid;
  place-items: center;
  padding: clamp(14px, 3.2dvh, 28px) clamp(14px, 3.2vw, 26px);
  background: transparent;
  color: var(--hd-ink-900);
}
.hd-login-grid {
  display: grid;
  gap: 16px;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr));
  align-items: stretch;
}
.hd-login-full { display: none; }
.hd-login-compact { display: none; }
.hd-login-form-brand { display: none; align-items: center; gap: 8px; padding-bottom: 8px; margin-bottom: 2px; border-bottom: 1px solid var(--hd-line-soft); }
@media (max-width: 799px) {
  .hd-login-wrap {
    padding: max(12px, env(safe-area-inset-top)) 12px max(12px, env(safe-area-inset-bottom));
  }
  .hd-login-grid { gap: 8px; grid-template-columns: minmax(0, 1fr); }
  .hd-login-form-brand { display: flex; }
}
@media (min-width: 800px) {
  .hd-login-full { display: block; }
  .hd-login-compact { display: none; }
}
@media (min-width: 360px) and (max-width: 899px) {
  .hd-home-pair { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; align-items: stretch; }
}
@media (max-width: 640px) {
  .hd-shell-main { padding: 8px 12px calc(70px + env(safe-area-inset-bottom)); }
  .hd-appbar-inner { padding: 6px 12px; min-height: 48px; gap: 8px; }
  .hd-tabbar { left: 10px; right: 10px; bottom: calc(8px + env(safe-area-inset-bottom)); border-radius: 18px; }
  .hd-tab { min-height: 48px; padding: 5px 2px; gap: 2px; font-size: 9.5px; }
  .hd-tab-mark { width: 34px; height: 22px; }
  .hd-grid { gap: 10px; }
  .hd-split { gap: 10px; }
  .hd-actions { gap: 8px; }
  .hd-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .hd-form-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
}
@media (max-width: 380px) {
  .hd-shell-main { padding: 6px 10px calc(62px + env(safe-area-inset-bottom)); }
  .hd-home-pair { gap: 8px; }
}
@media (max-width: 899px) {
  /* App-shell layout: the dock is a layout row, not a fixed overlay, so no
     button or text can ever sit underneath it. Only the content scrolls. */
  .hd-shell {
    height: 100dvh;
    min-height: 100dvh;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    overflow: hidden;
  }
  .hd-appbar { position: static; grid-row: 1; }
  .hd-shell-main {
    grid-row: 2;
    overflow-y: auto;
    overscroll-behavior: contain;
    -webkit-overflow-scrolling: touch;
    padding: 12px 16px 16px;
  }
  .hd-tabbar {
    position: static;
    grid-row: 3;
    left: auto;
    right: auto;
    bottom: auto;
    margin: 0 10px calc(8px + env(safe-area-inset-bottom));
  }
}
@media (min-width: 900px) {
  .hd-shell {
    display: grid;
    grid-template-columns: 244px minmax(0, 1fr);
    grid-template-rows: auto 1fr;
  }
  .hd-shell-main { padding: 30px 34px 56px; }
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
    border-right: 1px solid var(--hd-line-soft);
    background: rgba(15, 12, 20, 0.76);
    backdrop-filter: blur(36px) saturate(150%);
    -webkit-backdrop-filter: blur(36px) saturate(150%);
    padding: 22px 14px;
    grid-row: 1 / span 2;
  }
  [data-theme="light"] .hd-rail { background: rgba(255, 255, 255, 0.52); }
  .hd-hide-mobile { display: block; }
  .hd-hide-desktop { display: none; }
  .hd-split { grid-template-columns: minmax(0, 1.35fr) minmax(300px, 1fr); align-items: start; }
}
@media (prefers-reduced-motion: reduce) {
  .hd-tab, .hd-card, .hd-ui-card, * { transition: none !important; animation: none !important; }
}
`;

export const globalCss = `${themeCss}\n${shellCss}`;
