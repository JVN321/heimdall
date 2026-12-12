/**
 * Heimdall design tokens — Dark Obsidian + Crisp White + Vibrant Orange.
 *
 * Colour is exposed as CSS custom properties so federated remotes and the shell
 * share one theme without sharing React context (MF2 gives them separate module
 * copies). The full shadcn/ui variable set (`--background` … `--radius`) is
 * exposed on both themes so the `.hd-ui-*` component classes render identically
 * everywhere without a Tailwind PostCSS loader.
 *
 * Dark ("obsidian") is the default; light ("alabaster") is a genuine
 * alternative. Legacy token names (`paper*`, `ink*`, `yellow*`, `gold*`) are
 * kept so every screen can migrate without a flag day — `yellow`/`gold` now
 * resolve to the vibrant orange accent (`#F97316` / `#FED7AA`).
 */

export type ThemeMode = "light" | "dark";

/** Literal palette. Use CSS variables (`color.*`) in component styles. */
export const palette = {
  // Obsidian surfaces
  noir0: "#120F17",
  noir1: "#1A1526",
  noir2: "#241D33",
  glass: "rgba(18, 15, 24, 0.62)",
  glassStrong: "rgba(28, 22, 38, 0.76)",
  // Crisp white type
  ivory: "#FFFFFF",
  ivoryDim: "#EFEBF5",
  ivoryMuted: "#B6AFC4",
  // Vibrant orange (legacy champagne-gold names map here)
  gold: "#F97316",
  goldBright: "#FED7AA",
  goldDeep: "#9A3412",
  goldWash: "rgba(249, 115, 22, 0.16)",
  // Signals
  red: "#F87171",
  redWash: "rgba(248, 113, 113, 0.14)",
  green: "#4ADE80",
  greenWash: "rgba(74, 222, 128, 0.14)",
  blue: "#60A5FA",
  blueWash: "rgba(96, 165, 250, 0.14)",
  // Hairlines
  line: "rgba(249, 115, 22, 0.35)",
  lineSoft: "rgba(255, 255, 255, 0.13)",
  // Legacy aliases kept for non-DOM surfaces (canvas, slides, favicon)
  paper0: "#120F17",
  paper1: "#1A1526",
  paper2: "#241D33",
  ink900: "#FFFFFF",
  ink600: "#EFEBF5",
  ink400: "#B6AFC4",
  yellow: "#F97316",
  yellowWash: "rgba(249, 115, 22, 0.16)",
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
  gold: "0 18px 46px -24px rgba(249, 115, 22, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.28)",
  none: "none",
} as const;

export const glass = {
  background:
    "linear-gradient(158deg, rgba(255, 255, 255, 0.065), rgba(255, 255, 255, 0.015) 45%, transparent), var(--hd-glass)",
  backdropFilter: "blur(36px) saturate(145%)",
  WebkitBackdropFilter: "blur(36px) saturate(145%)",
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
    fontSize: "clamp(30px, 9.2vw, 54px)",
    lineHeight: 0.98,
    letterSpacing: "-0.045em",
    fontWeight: 500,
    color: color.ink900,
    fontVariantNumeric: "tabular-nums",
  },
} as const;

/**
 * The whole theme as CSS. Injected once by `DesignStyles` or the shell HTML.
 * Includes the shadcn/ui variable contract and the `.hd-ui-*` classes that back
 * every component in `components/ui` — no Tailwind build step required.
 */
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
  --hd-scrim: rgba(8, 6, 12, 0.76);
  --hd-sheet-bg: linear-gradient(165deg, rgba(32, 24, 44, 0.90), rgba(18, 15, 23, 0.96) 48%, rgba(14, 11, 19, 0.99));
  --hd-font-display: ${font.display};
  --hd-font-body: ${font.body};
  /* shadcn/ui variable contract */
  --background: #120F17;
  --foreground: #FAFAFA;
  --card: rgba(18, 15, 24, 0.64);
  --card-foreground: #FAFAFA;
  --popover: #1C1728;
  --popover-foreground: #FAFAFA;
  --primary: #F97316;
  --primary-foreground: #FFFFFF;
  --secondary: rgba(255, 255, 255, 0.09);
  --secondary-foreground: #FAFAFA;
  --muted: rgba(255, 255, 255, 0.08);
  --muted-foreground: #B6AFC4;
  --accent: rgba(249, 115, 22, 0.16);
  --accent-foreground: #FED7AA;
  --destructive: #EF4444;
  --destructive-foreground: #FFFFFF;
  --border: rgba(255, 255, 255, 0.13);
  --input: rgba(255, 255, 255, 0.13);
  --ring: #F97316;
  --radius: 14px;
}
[data-theme="light"] {
  color-scheme: light;
  --hd-paper-0: #FAF8F5;
  --hd-paper-1: #F1ECE4;
  --hd-paper-2: rgba(255, 255, 255, 0.72);
  --hd-ink-900: #1B1521;
  --hd-ink-600: #4B4453;
  --hd-ink-400: #857D90;
  --hd-line: rgba(194, 65, 12, 0.30);
  --hd-line-soft: rgba(27, 21, 33, 0.12);
  --hd-glass: rgba(255, 255, 255, 0.55);
  --hd-glass-strong: rgba(255, 255, 255, 0.82);
  --hd-gold-bright: #F97316;
  --hd-red: #DC2626;
  --hd-red-wash: rgba(220, 38, 38, 0.10);
  --hd-blue: #2563EB;
  --hd-blue-wash: rgba(37, 99, 235, 0.10);
  --hd-yellow: #C2410C;
  --hd-yellow-wash: rgba(234, 88, 12, 0.12);
  --hd-green: #15803D;
  --hd-green-wash: rgba(21, 128, 61, 0.10);
  --hd-scrim: rgba(27, 21, 33, 0.40);
  --hd-sheet-bg: linear-gradient(165deg, rgba(255, 255, 255, 0.98), rgba(250, 248, 245, 0.98) 46%, rgba(244, 238, 230, 0.99));
  --hd-font-display: ${font.display};
  --hd-font-body: ${font.body};
  /* shadcn/ui variable contract */
  --background: #FAF8F5;
  --foreground: #1B1521;
  --card: rgba(255, 255, 255, 0.72);
  --card-foreground: #1B1521;
  --popover: #FFFFFF;
  --popover-foreground: #1B1521;
  --primary: #EA580C;
  --primary-foreground: #FFFFFF;
  --secondary: rgba(27, 21, 33, 0.06);
  --secondary-foreground: #1B1521;
  --muted: rgba(27, 21, 33, 0.05);
  --muted-foreground: #6E6679;
  --accent: rgba(249, 115, 22, 0.14);
  --accent-foreground: #9A3412;
  --destructive: #DC2626;
  --destructive-foreground: #FFFFFF;
  --border: rgba(27, 21, 33, 0.14);
  --input: rgba(27, 21, 33, 0.14);
  --ring: #EA580C;
  --radius: 14px;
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
:focus-visible { outline: 2px solid var(--ring); outline-offset: 3px; }
::selection { background: var(--ring); color: #FFFFFF; }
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
  background:
    linear-gradient(158deg, rgba(255, 255, 255, 0.065), rgba(255, 255, 255, 0.015) 45%, transparent),
    var(--hd-glass);
  backdrop-filter: blur(36px) saturate(145%);
  -webkit-backdrop-filter: blur(36px) saturate(145%);
  box-shadow: ${shadow.raised};
}
.hd-gold-text {
  background: linear-gradient(100deg, var(--hd-gold-bright), var(--hd-yellow) 52%, var(--hd-gold-bright));
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.hd-card { border: 1px solid var(--hd-line-soft); border-radius: ${radius.card}px;
  background:
    linear-gradient(158deg, rgba(255, 255, 255, 0.065), rgba(255, 255, 255, 0.015) 45%, transparent),
    var(--card);
  backdrop-filter: blur(38px) saturate(145%);
  -webkit-backdrop-filter: blur(38px) saturate(145%);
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

/* ────────────────────────────────────────────────────────────────
   shadcn/ui primitives — .hd-ui-* classes, no Tailwind needed
   ──────────────────────────────────────────────────────────────── */

.hd-ui-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  white-space: nowrap;
  border: 1px solid transparent;
  border-radius: calc(var(--radius) - 2px);
  font-family: var(--hd-font-body);
  font-size: 14px;
  font-weight: 650;
  line-height: 1;
  letter-spacing: 0.005em;
  cursor: pointer;
  user-select: none;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.07);
  transition: background 140ms, border-color 140ms, color 140ms, box-shadow 140ms, transform 140ms;
}
.hd-ui-btn:focus-visible { outline: 2px solid var(--ring); outline-offset: 3px; }
.hd-ui-btn:disabled { pointer-events: none; opacity: 0.45; box-shadow: none; }
.hd-ui-btn:active:not(:disabled) { transform: translateY(1px); }

.hd-ui-btn-default,
.hd-ui-btn-primary {
  background: linear-gradient(135deg, #FED7AA, #F97316 54%, #C2410C);
  color: #FFFFFF;
  border-color: rgba(255, 255, 255, 0.26);
  font-weight: 700;
  box-shadow: 0 18px 46px -24px rgba(249, 115, 22, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.28);
}
.hd-ui-btn-secondary {
  background: var(--secondary);
  color: var(--secondary-foreground);
  border-color: var(--border);
}
.hd-ui-btn-secondary:hover:not(:disabled) { background: var(--muted); }
.hd-ui-btn-outline {
  background: transparent;
  color: var(--foreground);
  border-color: var(--input);
}
.hd-ui-btn-outline:hover:not(:disabled) { background: var(--muted); }
.hd-ui-btn-ghost {
  background: var(--hd-glass);
  color: var(--foreground);
  border-color: var(--hd-line-soft);
  backdrop-filter: blur(28px) saturate(140%);
  -webkit-backdrop-filter: blur(28px) saturate(140%);
}
.hd-ui-btn-ghost:hover:not(:disabled) { background: var(--hd-glass-strong); }
.hd-ui-btn-destructive,
.hd-ui-btn-danger {
  background: var(--hd-red-wash);
  color: var(--hd-red);
  border-color: var(--hd-red-wash);
  border-color: color-mix(in srgb, var(--hd-red) 45%, transparent);
}
.hd-ui-btn-quiet {
  background: transparent;
  color: var(--foreground);
  border-color: transparent;
  box-shadow: none;
}
.hd-ui-btn-quiet:hover:not(:disabled) { background: var(--muted); }
.hd-ui-btn-link {
  background: transparent;
  color: var(--primary);
  border-color: transparent;
  box-shadow: none;
  text-decoration: underline;
  text-underline-offset: 4px;
}
.hd-ui-btn-link:hover:not(:disabled) { opacity: 0.85; }

.hd-ui-btn-size-md { min-height: 48px; padding: 0 20px; }
.hd-ui-btn-size-sm { min-height: 44px; padding: 0 14px; font-size: 13px; }
.hd-ui-btn-size-lg { min-height: 52px; padding: 0 26px; font-size: 15px; }
.hd-ui-btn-size-icon { width: 48px; height: 48px; padding: 0; }

.hd-ui-card {
  position: relative;
  min-width: 0;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background:
    linear-gradient(160deg, rgba(255, 255, 255, 0.06), rgba(255, 255, 255, 0.015) 45%, transparent),
    var(--card);
  backdrop-filter: blur(38px) saturate(145%);
  -webkit-backdrop-filter: blur(38px) saturate(145%);
  box-shadow: 0 24px 64px -30px rgba(0, 0, 0, 0.9), 0 2px 14px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  color: var(--card-foreground);
}
.hd-ui-card-flat { box-shadow: none; }
.hd-ui-card-tone-orange,
.hd-ui-card-tone-yellow {
  background:
    linear-gradient(158deg, rgba(249, 115, 22, 0.14), rgba(249, 115, 22, 0.02)),
    var(--card);
}
.hd-ui-card-tone-blue {
  background:
    linear-gradient(158deg, var(--hd-blue-wash), rgba(156, 196, 240, 0.02)),
    var(--card);
}
.hd-ui-card-tone-red {
  background:
    linear-gradient(158deg, var(--hd-red-wash), rgba(224, 113, 107, 0.02)),
    var(--card);
}
.hd-ui-card-tone-green {
  background:
    linear-gradient(158deg, var(--hd-green-wash), rgba(123, 211, 180, 0.02)),
    var(--card);
}
.hd-ui-card-header { display: flex; flex-direction: column; gap: 6px; padding: 18px 18px 0; }
.hd-ui-card-title {
  margin: 0;
  font-family: var(--hd-font-display);
  font-size: 18px;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: -0.01em;
  font-style: normal;
  color: var(--card-foreground);
}
.hd-ui-card-desc { margin: 0; font-size: 13px; line-height: 1.45; color: var(--muted-foreground); }
.hd-ui-card-content { padding: 18px; }
.hd-ui-card-footer { display: flex; align-items: center; gap: 10px; padding: 0 18px 18px; }
.hd-form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.hd-form-span-2 { grid-column: 1 / -1; min-width: 0; }
.hd-form-actions { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 8px; }
.hd-form-actions > * { min-width: 0; }
.hd-break { overflow-wrap: anywhere; word-break: break-word; }

.hd-ui-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 1px solid transparent;
  border-radius: 999px;
  padding: 3px 10px;
  font-family: var(--hd-font-body);
  font-size: 12px;
  font-weight: 700;
  line-height: 1.3;
  letter-spacing: 0.01em;
  white-space: nowrap;
}
.hd-ui-badge-default {
  background: linear-gradient(135deg, #F97316, #C2410C);
  color: #FFFFFF;
  border-color: rgba(255, 255, 255, 0.24);
}
.hd-ui-badge-orange {
  background: linear-gradient(135deg, #FED7AA, #F97316 58%);
  color: #FFFFFF;
  border-color: rgba(255, 255, 255, 0.24);
}
.hd-ui-badge-secondary {
  background: var(--secondary);
  color: var(--secondary-foreground);
  border-color: var(--border);
}
.hd-ui-badge-outline {
  background: transparent;
  color: var(--foreground);
  border-color: var(--border);
}
.hd-ui-badge-destructive,
.hd-ui-badge-red {
  background: var(--hd-red-wash);
  color: var(--hd-red);
  border-color: var(--hd-red-wash);
  border-color: color-mix(in srgb, var(--hd-red) 45%, transparent);
}
.hd-ui-badge-success,
.hd-ui-badge-green {
  background: var(--hd-green-wash);
  color: var(--hd-green);
  border-color: var(--hd-green-wash);
  border-color: color-mix(in srgb, var(--hd-green) 45%, transparent);
}
.hd-ui-badge-blue {
  background: var(--hd-blue-wash);
  color: var(--hd-blue);
  border-color: var(--hd-blue-wash);
  border-color: color-mix(in srgb, var(--hd-blue) 45%, transparent);
}
.hd-ui-badge-yellow {
  background: var(--hd-yellow-wash);
  color: var(--hd-gold-bright);
  border-color: var(--hd-line);
}
.hd-ui-badge-quiet {
  background: var(--hd-glass);
  color: var(--muted-foreground);
  border-color: var(--hd-line-soft);
}
.hd-ui-pill { font-size: 10px; letter-spacing: 0.1em; text-transform: uppercase; padding: 4px 9px; gap: 4px; }

.hd-ui-input {
  display: flex;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  min-height: 48px;
  border: 1px solid var(--input);
  border-radius: calc(var(--radius) - 2px);
  background: var(--hd-glass);
  color: var(--foreground);
  padding: 0 14px;
  font-family: var(--hd-font-body);
  font-size: 14px;
  outline: none;
  transition: border-color 140ms, box-shadow 140ms;
}
.hd-ui-input::placeholder { color: var(--muted-foreground); }
.hd-ui-input:focus-visible {
  border-color: var(--ring);
  box-shadow: 0 0 0 3px var(--hd-yellow-wash);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--ring) 25%, transparent);
}
.hd-ui-input:disabled { opacity: 0.5; cursor: not-allowed; }

.hd-ui-label {
  display: inline-block;
  font-family: var(--hd-font-body);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--foreground);
}

.hd-ui-select {
  appearance: none;
  -webkit-appearance: none;
  display: flex;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  min-height: 48px;
  border: 1px solid var(--input);
  border-radius: calc(var(--radius) - 2px);
  background: var(--hd-glass);
  color: var(--foreground);
  padding: 0 38px 0 14px;
  font-family: var(--hd-font-body);
  font-size: 14px;
  outline: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%239D96AB' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 12px center;
  background-size: 16px;
  transition: border-color 140ms, box-shadow 140ms;
}
.hd-ui-select:focus-visible {
  border-color: var(--ring);
  box-shadow: 0 0 0 3px var(--hd-yellow-wash);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--ring) 25%, transparent);
}
.hd-ui-select:disabled { opacity: 0.5; cursor: not-allowed; }

.hd-ui-tabs-list {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  gap: 4px;
  padding: 4px;
  border: 1px solid var(--hd-line-soft);
  border-radius: var(--radius);
  background: var(--hd-glass);
  backdrop-filter: blur(32px) saturate(145%);
  -webkit-backdrop-filter: blur(32px) saturate(145%);
}
.hd-ui-tabs-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 44px;
  padding: 0 12px;
  border: none;
  border-radius: calc(var(--radius) - 4px);
  background: transparent;
  color: var(--muted-foreground);
  font-family: var(--hd-font-body);
  font-size: 12.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  cursor: pointer;
  transition: background 140ms, color 140ms;
}
.hd-ui-tabs-trigger:hover:not([data-state="active"]) { background: var(--muted); }
.hd-ui-tabs-trigger[data-state="active"] {
  background: linear-gradient(135deg, #FED7AA, #F97316 60%);
  color: #FFFFFF;
}
.hd-ui-tabs-content { outline: none; }
.hd-ui-tabs-content:focus-visible { outline: 2px solid var(--ring); outline-offset: 2px; }

.hd-ui-dialog {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: max(14px, env(safe-area-inset-top)) 12px max(14px, env(safe-area-inset-bottom));
}
.hd-ui-dialog-bottom {
  align-items: flex-end;
  padding: 0;
}
.hd-ui-dialog-scrim {
  position: absolute;
  inset: 0;
  border: none;
  padding: 0;
  background: var(--hd-scrim);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  cursor: pointer;
}
.hd-ui-dialog-content {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 460px;
  max-height: calc(100dvh - 36px - env(safe-area-inset-top) - env(safe-area-inset-bottom));
  overflow-y: auto;
  box-sizing: border-box;
  border: 1px solid var(--border);
  border-radius: 20px;
  background: var(--hd-sheet-bg);
  backdrop-filter: blur(40px) saturate(150%);
  -webkit-backdrop-filter: blur(40px) saturate(150%);
  box-shadow: 0 24px 64px -20px rgba(0, 0, 0, 0.92), 0 4px 20px rgba(0, 0, 0, 0.36);
  padding: 18px;
  color: var(--foreground);
  outline: none;
  animation: hd-ui-dialog-in 200ms cubic-bezier(0.2, 0, 0, 1);
}
.hd-ui-dialog-content:focus-visible { outline: 2px solid var(--ring); outline-offset: 3px; }
.hd-ui-dialog-bottom .hd-ui-dialog-content {
  max-width: 560px;
  border-bottom: none;
  border-radius: 24px 24px 0 0;
  padding: 10px 18px 22px;
}
.hd-ui-dialog-header { display: flex; flex-direction: column; gap: 6px; margin-bottom: 14px; }
.hd-ui-dialog-title {
  margin: 0;
  font-family: var(--hd-font-display);
  font-size: 20px;
  font-weight: 600;
  letter-spacing: -0.01em;
  font-style: normal;
  color: var(--foreground);
}
.hd-ui-dialog-desc { margin: 0; font-size: 13px; line-height: 1.45; color: var(--muted-foreground); }
.hd-ui-dialog-body { display: grid; gap: 16px; }
.hd-ui-dialog-footer { display: flex; align-items: center; gap: 10px; margin-top: 18px; }
@keyframes hd-ui-dialog-in {
  from { transform: translateY(14px) scale(0.98); opacity: 0; }
  to { transform: none; opacity: 1; }
}

.hd-ui-progress {
  position: relative;
  height: 8px;
  overflow: hidden;
  border: 1px solid var(--hd-line-soft);
  border-radius: 999px;
  background: var(--hd-glass);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.35);
}
.hd-ui-progress-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #FED7AA, #F97316);
  box-shadow: 0 0 14px var(--primary);
  transition: width 260ms cubic-bezier(0.2, 0, 0, 1);
}
.hd-ui-progress-tone-blue .hd-ui-progress-fill { background: var(--hd-blue); box-shadow: 0 0 14px var(--hd-blue); }
.hd-ui-progress-tone-red .hd-ui-progress-fill { background: var(--hd-red); box-shadow: 0 0 14px var(--hd-red); }
.hd-ui-progress-tone-green .hd-ui-progress-fill { background: var(--hd-green); box-shadow: 0 0 14px var(--hd-green); }
.hd-ui-progress-tone-ink .hd-ui-progress-fill { background: var(--foreground); box-shadow: 0 0 14px var(--foreground); }

.hd-ui-separator { flex-shrink: 0; border: none; border-top: 1px solid var(--border); margin: 0; }
.hd-ui-separator-vertical { border-top: none; border-left: 1px solid var(--border); width: 1px; height: auto; align-self: stretch; }

.hd-ui-alert {
  display: flex;
  gap: 12px;
  padding: 14px 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--card);
  color: var(--card-foreground);
  backdrop-filter: blur(36px) saturate(145%);
  -webkit-backdrop-filter: blur(36px) saturate(145%);
}
.hd-ui-alert-body { display: grid; gap: 2px; }
.hd-ui-alert-title { margin: 0; font-family: var(--hd-font-body); font-size: 14px; font-weight: 700; color: var(--card-foreground); }
.hd-ui-alert-desc { margin: 0; font-size: 13px; line-height: 1.45; color: var(--muted-foreground); }

.hd-ui-table-wrap { width: 100%; overflow-x: auto; }
.hd-ui-table { width: 100%; border-collapse: collapse; font-family: var(--hd-font-body); font-size: 14px; color: var(--foreground); }
.hd-ui-table th {
  text-align: left;
  padding: 10px 12px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--muted-foreground);
  border-bottom: 1px solid var(--border);
}
.hd-ui-table td { padding: 12px; border-bottom: 1px solid var(--hd-line-soft); }
.hd-ui-table tbody tr:last-child td { border-bottom: none; }
.hd-ui-table tbody tr:hover td { background: var(--muted); }

.hd-ui-sheet-grabber {
  width: 44px;
  height: 4px;
  margin: 0 auto 12px;
  border-radius: 999px;
  background: var(--hd-line-soft);
}
.hd-logs-list { display: none; list-style: none; margin: 0; padding: 0; gap: 0; }
.hd-logs-list li { display: block; padding: 10px 0; border-bottom: 1px solid var(--hd-line-soft); }
.hd-logs-list li:last-child { border-bottom: none; }
@media (max-width: 640px) {
  :root { --radius: 12px; }
  .hd-ui-card-header { padding: 11px 13px 0; gap: 3px; }
  .hd-ui-card-content { padding: 11px 13px; }
  .hd-ui-card-footer { padding: 0 13px 11px; }
  .hd-ui-card-title { font-size: 15.5px; }
  .hd-ui-input, .hd-ui-select { min-height: 40px; padding: 8px 11px; font-size: 13.5px; }
  .hd-ui-btn-size-md { min-height: 40px; padding: 0 14px; font-size: 13.5px; }
  .hd-ui-btn-size-sm { min-height: 36px; padding: 0 11px; font-size: 12.5px; }
  .hd-ui-btn-size-lg { min-height: 44px; padding: 0 16px; font-size: 14px; }
  .hd-ui-tabs-trigger { min-height: 36px; padding: 0 8px; font-size: 12px; }
  .hd-ui-alert { padding: 10px 12px; }
  .hd-ui-table th { padding: 8px 8px; }
  .hd-ui-table td { padding: 9px 8px; font-size: 13px; }
  .hd-logs-table { display: none; }
  .hd-logs-list { display: grid; }
}
@media (max-width: 380px) {
  .hd-grid, .hd-split { gap: 8px; }
  .hd-ui-card-header { padding: 10px 12px 0; }
  .hd-ui-card-content { padding: 10px 12px; }
  .hd-ui-card-footer { padding: 0 12px 10px; }
}
`;

/** Raw noir values for non-DOM surfaces (canvas, slides, favicon generation). */
export const lightPalette = palette;
