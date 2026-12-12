/**
 * Heimdall design tokens — Luxury Noir with glassmorphism.
 *
 * The source of truth is `docs/16-LUXURY-NOIR-DESIGN.md`. Colour is exposed as
 * CSS custom properties so federated remotes and the shell share one theme
 * without sharing React context (MF2 gives them separate module copies).
 *
 * Dark ("noir") is the default; light ("ivory") is a genuine alternative.
 * Legacy token names (`paper*`, `ink*`, `yellow*`) are kept so every screen can
 * migrate without a flag day — `yellow` is the champagne-gold accent.
 */

export type ThemeMode = "light" | "dark";

/** Literal palette. Use CSS variables (`color.*`) in component styles. */
export const palette = {
  // Noir surfaces
  noir0: "#08080B",
  noir1: "#0D0D12",
  noir2: "#12121A",
  glass: "rgba(255, 255, 255, 0.055)",
  glassStrong: "rgba(255, 255, 255, 0.09)",
  // Ivory type
  ivory: "#F4EFE6",
  ivoryDim: "#C9C2B6",
  ivoryMuted: "#8E887D",
  // Champagne gold
  gold: "#C9A86A",
  goldBright: "#EAD6A8",
  goldDeep: "#A98545",
  goldWash: "rgba(201, 168, 106, 0.14)",
  // Signals
  red: "#E0716B",
  redWash: "rgba(224, 113, 107, 0.14)",
  green: "#7BD3B4",
  greenWash: "rgba(123, 211, 180, 0.14)",
  blue: "#9CC4F0",
  blueWash: "rgba(156, 196, 240, 0.14)",
  // Hairlines
  line: "rgba(201, 168, 106, 0.38)",
  lineSoft: "rgba(255, 255, 255, 0.10)",
  // Legacy aliases kept for non-DOM surfaces (canvas, slides, favicon)
  paper0: "#08080B",
  paper1: "#0D0D12",
  paper2: "#12121A",
  ink900: "#F4EFE6",
  ink600: "#C9C2B6",
  ink400: "#8E887D",
  yellow: "#C9A86A",
  yellowWash: "rgba(201, 168, 106, 0.14)",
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
  gold: "var(--hd-yellow)",
  goldBright: "var(--hd-gold-bright)",
  glass: "var(--hd-glass)",
  glassStrong: "var(--hd-glass-strong)",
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

export const radius = { square: 0, soft: 12, card: 18, xl: 24, pill: 999 } as const;

export const border = {
  structural: `1px solid ${color.line}`,
  glass: `1px solid ${color.lineSoft}`,
  hairline: `1px solid ${color.lineSoft}`,
} as const;

export const shadow = {
  raised:
    "0 24px 64px -30px rgba(0, 0, 0, 0.9), 0 2px 14px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.07)",
  pressed:
    "0 10px 30px -20px rgba(0, 0, 0, 0.85), inset 0 1px 0 rgba(255, 255, 255, 0.09)",
  gold: "0 18px 46px -24px rgba(201, 168, 106, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.28)",
  none: "none",
} as const;

export const glass = {
  background:
    "linear-gradient(158deg, var(--hd-glass-strong), var(--hd-glass) 58%, rgba(255,255,255,0.018))",
  backdropFilter: "blur(20px) saturate(150%)",
  WebkitBackdropFilter: "blur(20px) saturate(150%)",
} as const;

export const font = {
  display: '"Sora", "Manrope", "Helvetica Neue", Arial, sans-serif',
  body: '"Manrope", "Inter", "Helvetica Neue", Arial, system-ui, sans-serif',
  mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
} as const;

export const typeScale = {
  eyebrow: {
    margin: 0,
    fontFamily: font.body,
    fontSize: 10,
    fontWeight: 700,
    letterSpacing: "0.16em",
    textTransform: "uppercase" as const,
    color: color.ink400,
  },
  screenTitle: {
    margin: 0,
    fontFamily: font.display,
    fontSize: 30,
    lineHeight: 1.08,
    letterSpacing: "-0.035em",
    fontWeight: 600,
    color: color.ink900,
  },
  sectionTitle: {
    margin: 0,
    fontFamily: font.display,
    fontSize: 20,
    lineHeight: 1.2,
    letterSpacing: "-0.02em",
    fontWeight: 600,
    color: color.ink900,
  },
  body: {
    margin: 0,
    fontFamily: font.body,
    fontSize: 15,
    lineHeight: 1.55,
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
  heroNumber: {
    margin: 0,
    fontFamily: font.display,
    fontSize: "clamp(42px, 13vw, 58px)",
    lineHeight: 0.98,
    letterSpacing: "-0.045em",
    fontWeight: 500,
    color: color.ink900,
    fontVariantNumeric: "tabular-nums",
  },
} as const;

/** The whole theme as CSS. Injected once by `DesignStyles` or the shell HTML. */
export const themeCss = `
:root, [data-theme="dark"] {
  color-scheme: dark;
  --hd-paper-0: ${palette.noir0};
  --hd-paper-1: ${palette.noir1};
  --hd-paper-2: ${palette.glass};
  --hd-ink-900: ${palette.ivory};
  --hd-ink-600: ${palette.ivoryDim};
  --hd-ink-400: ${palette.ivoryMuted};
  --hd-line: ${palette.line};
  --hd-line-soft: ${palette.lineSoft};
  --hd-glass: ${palette.glass};
  --hd-glass-strong: ${palette.glassStrong};
  --hd-gold-bright: ${palette.goldBright};
  --hd-red: ${palette.red};
  --hd-red-wash: ${palette.redWash};
  --hd-blue: ${palette.blue};
  --hd-blue-wash: ${palette.blueWash};
  --hd-yellow: ${palette.gold};
  --hd-yellow-wash: ${palette.goldWash};
  --hd-green: ${palette.green};
  --hd-green-wash: ${palette.greenWash};
  --hd-scrim: rgba(4, 4, 7, 0.62);
  --hd-sheet-bg: linear-gradient(165deg, rgba(255, 255, 255, 0.10), rgba(13, 13, 18, 0.96) 46%, rgba(8, 8, 11, 0.99));
}
[data-theme="light"] {
  color-scheme: light;
  --hd-paper-0: #F5F0E8;
  --hd-paper-1: #EDE6DA;
  --hd-paper-2: rgba(255, 255, 255, 0.66);
  --hd-ink-900: #17151A;
  --hd-ink-600: #4E4A52;
  --hd-ink-400: #857F8A;
  --hd-line: rgba(23, 21, 26, 0.20);
  --hd-line-soft: rgba(23, 21, 26, 0.10);
  --hd-glass: rgba(255, 255, 255, 0.46);
  --hd-glass-strong: rgba(255, 255, 255, 0.74);
  --hd-gold-bright: #8A6A2B;
  --hd-red: #B84A45;
  --hd-red-wash: rgba(184, 74, 69, 0.10);
  --hd-blue: #3D6B9E;
  --hd-blue-wash: rgba(61, 107, 158, 0.10);
  --hd-yellow: #9A7A35;
  --hd-yellow-wash: rgba(154, 122, 53, 0.12);
  --hd-green: #2F7A63;
  --hd-green-wash: rgba(47, 122, 99, 0.10);
  --hd-scrim: rgba(23, 21, 26, 0.40);
  --hd-sheet-bg: linear-gradient(165deg, rgba(255, 255, 255, 0.97), rgba(247, 243, 236, 0.98) 46%, rgba(240, 233, 222, 0.99));
}
html, body {
  background: var(--hd-paper-0);
  color: var(--hd-ink-900);
}
body {
  margin: 0;
  font-family: ${font.body};
  background-image:
    radial-gradient(1200px 720px at 88% -12%, rgba(201, 168, 106, 0.16), transparent 62%),
    radial-gradient(950px 640px at -10% 18%, rgba(120, 118, 190, 0.10), transparent 58%),
    radial-gradient(900px 900px at 50% 115%, rgba(201, 168, 106, 0.06), transparent 60%);
  background-attachment: fixed;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}
[data-theme="light"] body {
  background-image:
    radial-gradient(1200px 720px at 88% -12%, rgba(201, 168, 106, 0.22), transparent 62%),
    radial-gradient(950px 640px at -10% 18%, rgba(120, 118, 190, 0.08), transparent 58%);
}
*, *::before, *::after { box-sizing: border-box; }
:focus-visible { outline: 2px solid var(--hd-yellow); outline-offset: 3px; }
::selection { background: var(--hd-yellow); color: #14100A; }
button, input, select, textarea { font: inherit; }
h1, h2, h3, h4, p { font-family: ${font.body}; }
h1, h2, h3, h4 { font-family: ${font.display}; font-style: normal; }
em, i { font-style: normal; }
::-webkit-scrollbar { width: 10px; height: 10px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb { background: var(--hd-line-soft); border-radius: 999px; }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.001ms !important;
    scroll-behavior: auto !important;
  }
}
.hd-eyebrow { margin: 0; font-size: 10px; font-weight: 700; letter-spacing: 0.16em;
  text-transform: uppercase; color: var(--hd-ink-400); font-family: ${font.body}; }
.hd-display { font-family: ${font.display}; letter-spacing: -0.035em; font-style: normal; }
.hd-glass {
  border: 1px solid var(--hd-line-soft);
  border-radius: ${radius.card}px;
  background: linear-gradient(158deg, var(--hd-glass-strong), var(--hd-glass) 58%, rgba(255,255,255,0.018));
  backdrop-filter: blur(20px) saturate(150%);
  -webkit-backdrop-filter: blur(20px) saturate(150%);
  box-shadow: ${shadow.raised};
}
.hd-gold-text {
  background: linear-gradient(100deg, var(--hd-gold-bright), var(--hd-yellow) 52%, var(--hd-gold-bright));
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.hd-card { border: 1px solid var(--hd-line-soft); border-radius: ${radius.card}px;
  background: linear-gradient(158deg, var(--hd-glass-strong), var(--hd-glass) 58%, rgba(255,255,255,0.018));
  backdrop-filter: blur(20px) saturate(150%);
  -webkit-backdrop-filter: blur(20px) saturate(150%);
  box-shadow: ${shadow.raised}; }
.hd-hairline { border: 1px solid var(--hd-line-soft); }
.hd-tabular { font-variant-numeric: tabular-nums; }
.hd-no-scrollbar { scrollbar-width: none; }
.hd-no-scrollbar::-webkit-scrollbar { display: none; }
.hd-sheet-enter { animation: hd-sheet-in 220ms cubic-bezier(0.2, 0, 0, 1); }
@keyframes hd-sheet-in {
  from { transform: translateY(18px); opacity: 0; }
  to { transform: translateY(0); opacity: 1; }
}
`;

/** Raw noir values for non-DOM surfaces (canvas, slides, favicon generation). */
export const lightPalette = palette;
