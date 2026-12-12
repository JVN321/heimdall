/**
 * Heimdall design tokens — light-first Bauhaus.
 *
 * The source of truth is `docs/12-DESIGN-LANGUAGE.md`. Colour is exposed as CSS
 * custom properties so federated remotes and the shell share one theme without
 * sharing React context (MF2 gives them separate module copies).
 */

export type ThemeMode = "light" | "dark";

/** Literal palette. Use CSS variables (`color.*`) in component styles. */
export const palette = {
  paper0: "#FBF8F2",
  paper1: "#F3EDE1",
  paper2: "#FFFFFF",
  ink900: "#14110D",
  ink600: "#5A5247",
  ink400: "#8C8377",
  lineSoft: "#DFD7C8",
  red: "#D02020",
  redWash: "#FBE7E4",
  blue: "#1040C0",
  blueWash: "#E7EDFB",
  yellow: "#F0C020",
  yellowWash: "#FCF2D4",
  green: "#1C7A5A",
  greenWash: "#E3F2EC",
} as const;

/** Semantic colour tokens as `var(--hd-*)` for use in inline styles. */
export const color = {
  paper0: "var(--hd-paper-0)",
  paper1: "var(--hd-paper-1)",
  paper2: "var(--hd-paper-2)",
  ink900: "var(--hd-ink-900)",
  ink600: "var(--hd-ink-600)",
  ink400: "var(--hd-ink-400)",
  line: "var(--hd-line)",
  lineSoft: "var(--hd-line-soft)",
  red: "var(--hd-red)",
  redWash: "var(--hd-red-wash)",
  blue: "var(--hd-blue)",
  blueWash: "var(--hd-blue-wash)",
  yellow: "var(--hd-yellow)",
  yellowWash: "var(--hd-yellow-wash)",
  green: "var(--hd-green)",
  greenWash: "var(--hd-green-wash)",
} as const;

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 48,
} as const;

export const radius = { square: 0, card: 2, pill: 999 } as const;

export const border = {
  structural: `2px solid ${color.line}`,
  hairline: `1px solid ${color.lineSoft}`,
} as const;

export const shadow = {
  raised: `4px 4px 0 ${color.line}`,
  pressed: `2px 2px 0 ${color.line}`,
  none: "none",
} as const;

export const font = {
  display: '"Space Grotesk", "Inter", "Helvetica Neue", Arial, sans-serif',
  body: '"Inter", "Helvetica Neue", Arial, system-ui, sans-serif',
  mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
} as const;

export const typeScale = {
  eyebrow: {
    margin: 0,
    fontFamily: font.body,
    fontSize: 10,
    fontWeight: 700,
    letterSpacing: "0.14em",
    textTransform: "uppercase" as const,
    color: color.ink400,
  },
  screenTitle: {
    margin: 0,
    fontFamily: font.display,
    fontSize: 28,
    lineHeight: 1.05,
    letterSpacing: "-0.02em",
    fontWeight: 700,
    color: color.ink900,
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
  body: {
    margin: 0,
    fontFamily: font.body,
    fontSize: 15,
    lineHeight: 1.5,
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
  heroNumber: {
    margin: 0,
    fontFamily: font.display,
    fontSize: "clamp(40px, 13vw, 56px)",
    lineHeight: 0.95,
    letterSpacing: "-0.03em",
    fontWeight: 700,
    color: color.ink900,
    fontVariantNumeric: "tabular-nums",
  },
} as const;

/** The whole theme as CSS. Injected once by `DesignStyles` or the shell HTML. */
export const themeCss = `
:root, [data-theme="light"] {
  color-scheme: light;
  --hd-paper-0: ${palette.paper0};
  --hd-paper-1: ${palette.paper1};
  --hd-paper-2: ${palette.paper2};
  --hd-ink-900: ${palette.ink900};
  --hd-ink-600: ${palette.ink600};
  --hd-ink-400: ${palette.ink400};
  --hd-line: ${palette.ink900};
  --hd-line-soft: ${palette.lineSoft};
  --hd-red: ${palette.red};
  --hd-red-wash: ${palette.redWash};
  --hd-blue: ${palette.blue};
  --hd-blue-wash: ${palette.blueWash};
  --hd-yellow: ${palette.yellow};
  --hd-yellow-wash: ${palette.yellowWash};
  --hd-green: ${palette.green};
  --hd-green-wash: ${palette.greenWash};
}
[data-theme="dark"] {
  color-scheme: dark;
  --hd-paper-0: #14110D;
  --hd-paper-1: #1C1813;
  --hd-paper-2: #221D17;
  --hd-ink-900: #FBF8F2;
  --hd-ink-600: #C9C0B1;
  --hd-ink-400: #948A7C;
  --hd-line: #FBF8F2;
  --hd-line-soft: #3A332A;
  --hd-red: #F06A5A;
  --hd-red-wash: #3A1D19;
  --hd-blue: #7A9BFF;
  --hd-blue-wash: #1B2440;
  --hd-yellow: #F5D45C;
  --hd-yellow-wash: #3A3018;
  --hd-green: #5BE0B0;
  --hd-green-wash: #14302A;
}
html, body {
  background: var(--hd-paper-0);
  color: var(--hd-ink-900);
}
body {
  margin: 0;
  font-family: ${font.body};
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}
*, *::before, *::after { box-sizing: border-box; }
:focus-visible { outline: 2px solid var(--hd-blue); outline-offset: 2px; }
::selection { background: var(--hd-yellow); color: var(--hd-ink-900); }
button, input, select, textarea { font: inherit; }
h1, h2, h3, h4, p { font-family: ${font.body}; }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.001ms !important;
    scroll-behavior: auto !important;
  }
}
.hd-eyebrow { margin: 0; font-size: 10px; font-weight: 700; letter-spacing: 0.14em;
  text-transform: uppercase; color: var(--hd-ink-400); font-family: ${font.body}; }
.hd-display { font-family: ${font.display}; letter-spacing: -0.02em; }
.hd-card { border: 2px solid var(--hd-line); border-radius: 2px;
  background: var(--hd-paper-2); box-shadow: 4px 4px 0 var(--hd-line); }
.hd-hairline { border: 1px solid var(--hd-line-soft); }
.hd-tabular { font-variant-numeric: tabular-nums; }
.hd-no-scrollbar { scrollbar-width: none; }
.hd-no-scrollbar::-webkit-scrollbar { display: none; }
.hd-sheet-enter { animation: hd-sheet-in 180ms cubic-bezier(0.2, 0, 0, 1); }
@keyframes hd-sheet-in {
  from { transform: translateY(16px); opacity: 0; }
  to { transform: translateY(0); opacity: 1; }
}
`;

/** Raw light values for non-DOM surfaces (canvas, slides, favicon generation). */
export const lightPalette = palette;
