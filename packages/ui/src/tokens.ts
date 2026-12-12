/**
 * Heimdall design tokens — flat obsidian + ember orange.
 *
 * Colour is exposed as CSS custom properties so federated remotes and the shell
 * share one theme without sharing React context (MF2 gives them separate module
 * copies). The full shadcn/ui variable set (`--background` … `--radius`) is
 * exposed on both themes so the `.hd-ui-*` component classes render identically
 * everywhere without a Tailwind PostCSS loader.
 *
 * Dark ("obsidian") is the default; light ("alabaster") is a genuine
 * alternative. Surfaces are flat and near-opaque — no broad `backdrop-filter`
 * on cards. Blur is reserved for the modal scrim and the nav dock. Legacy token
 * names (`paper*`, `ink*`, `yellow*`, `gold*`, `glass*`) are kept so every
 * screen can migrate without a flag day — `yellow`/`gold` now resolve to the
 * vibrant orange accent (`#F97316` / `#FED7AA`).
 */

export type ThemeMode = "light" | "dark";

/** Literal palette. Use CSS variables (`color.*`) in component styles. */
export const palette = {
  // Obsidian surfaces (flat, near-opaque)
  page: "#08080A",
  surface: "#111116",
  surface2: "#17171E",
  field: "#0C0C10",
  noir0: "#08080A",
  noir1: "#111116",
  noir2: "#17171E",
  glass: "rgba(17, 17, 22, 0.88)",
  glassStrong: "rgba(23, 23, 30, 0.96)",
  // Crisp type
  text: "#F5F5F7",
  muted: "#A8A8B3",
  ivory: "#F5F5F7",
  ivoryDim: "#E4E4E9",
  ivoryMuted: "#A8A8B3",
  // Vibrant orange (legacy champagne-gold names map here)
  accent: "#F97316",
  accentHover: "#FB923C",
  accentSoft: "rgba(249, 115, 22, 0.14)",
  gold: "#F97316",
  goldBright: "#FED7AA",
  goldDeep: "#9A3412",
  goldWash: "rgba(249, 115, 22, 0.14)",
  // Deep ember background washes
  ember: "#2A0F0A",
  emberDeep: "#9A3412",
  // Signals
  red: "#F87171",
  redWash: "rgba(248, 113, 113, 0.13)",
  green: "#4ADE80",
  greenWash: "rgba(74, 222, 128, 0.12)",
  blue: "#60A5FA",
  blueWash: "rgba(96, 165, 250, 0.12)",
  // Hairlines
  line: "rgba(249, 115, 22, 0.30)",
  lineSoft: "rgba(255, 255, 255, 0.08)",
  hairline: "rgba(255, 255, 255, 0.08)",
  // Legacy aliases kept for non-DOM surfaces (slides, favicon)
  paper0: "#08080A",
  paper1: "#111116",
  paper2: "#17171E",
  ink900: "#F5F5F7",
  ink600: "#E4E4E9",
  ink400: "#A8A8B3",
  yellow: "#F97316",
  yellowWash: "rgba(249, 115, 22, 0.14)",
} as const;

/** Semantic colour tokens as `var(--hd-*)` for use in inline styles. */
export const color = {
  page: "var(--hd-page)",
  surface: "var(--hd-surface)",
  surface2: "var(--hd-surface-2)",
  field: "var(--hd-field)",
  text: "var(--hd-text)",
  muted: "var(--hd-muted)",
  accent: "var(--hd-accent)",
  accentSoft: "var(--hd-accent-soft)",
  hairline: "var(--hd-hairline)",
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

export const radius = { square: 0, soft: 10, card: 14, xl: 20, pill: 999 } as const;

export const border = {
  structural: `1px solid ${color.line}`,
  glass: `1px solid ${color.lineSoft}`,
  hairline: `1px solid ${color.lineSoft}`,
} as const;

export const shadow = {
  raised: "0 10px 30px -18px rgba(0, 0, 0, 0.8)",
  pressed: "0 4px 14px -10px rgba(0, 0, 0, 0.7)",
  gold: "0 10px 30px -18px rgba(0, 0, 0, 0.8), 0 0 24px -18px rgba(249, 115, 22, 0.6)",
  none: "none",
} as const;

/**
 * Flat surface preset for inline styles. The `backdropFilter` keys are kept so
 * legacy spreads compile, but they are `none`: glass is now scrim/dock only.
 */
export const glass = {
  background: "var(--hd-surface)",
  backdropFilter: "none",
  WebkitBackdropFilter: "none",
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
  --hd-page: ${palette.page};
  --hd-surface: ${palette.surface};
  --hd-surface-2: ${palette.surface2};
  --hd-field: ${palette.field};
  --hd-text: ${palette.text};
  --hd-muted: ${palette.muted};
  --hd-accent: ${palette.accent};
  --hd-accent-hover: ${palette.accentHover};
  --hd-accent-soft: ${palette.accentSoft};
  --hd-hairline: ${palette.hairline};
  --hd-ember: ${palette.ember};
  --hd-ember-deep: ${palette.emberDeep};
  --hd-paper-0: ${palette.page};
  --hd-paper-1: ${palette.surface};
  --hd-paper-2: ${palette.surface2};
  --hd-ink-900: ${palette.text};
  --hd-ink-600: ${palette.ivoryDim};
  --hd-ink-400: ${palette.muted};
  --hd-line: ${palette.line};
  --hd-line-soft: ${palette.lineSoft};
  --hd-glass: ${palette.glass};
  --hd-glass-strong: ${palette.glassStrong};
  --hd-gold-bright: ${palette.goldBright};
  --hd-red: ${palette.red};
  --hd-red-wash: ${palette.redWash};
  --hd-blue: ${palette.blue};
  --hd-blue-wash: ${palette.blueWash};
  --hd-yellow: ${palette.accent};
  --hd-yellow-wash: ${palette.goldWash};
  --hd-green: ${palette.green};
  --hd-green-wash: ${palette.greenWash};
  --hd-scrim: rgba(4, 4, 6, 0.72);
  --hd-sheet-bg: linear-gradient(180deg, #17171E 0%, #111116 100%);
  --hd-sheet-border: rgba(255, 255, 255, 0.10);
  --hd-hover: rgba(255, 255, 255, 0.06);
  --hd-track: rgba(255, 255, 255, 0.06);
  --hd-skeleton: rgba(255, 255, 255, 0.06);
  --hd-skeleton-shine: rgba(255, 255, 255, 0.07);
  --hd-input-hover: rgba(255, 255, 255, 0.18);
  --hd-font-display: ${font.display};
  --hd-font-body: ${font.body};
  /* shadcn/ui variable contract */
  --background: #08080A;
  --foreground: #F5F5F7;
  --card: #111116;
  --card-foreground: #F5F5F7;
  --popover: #17171E;
  --popover-foreground: #F5F5F7;
  --primary: #F97316;
  --primary-foreground: #0B0B0D;
  --secondary: rgba(255, 255, 255, 0.06);
  --secondary-foreground: #F5F5F7;
  --muted: rgba(255, 255, 255, 0.05);
  --muted-foreground: #A8A8B3;
  --accent: rgba(249, 115, 22, 0.14);
  --accent-foreground: #FED7AA;
  --destructive: #EF4444;
  --destructive-foreground: #FFFFFF;
  --border: rgba(255, 255, 255, 0.08);
  --input: rgba(255, 255, 255, 0.10);
  --ring: #F97316;
  --radius: 14px;
}
[data-theme="light"] {
  color-scheme: light;
  --hd-page: #FAF8F5;
  --hd-surface: #FFFFFF;
  --hd-surface-2: #F3EFE9;
  --hd-field: #FFFFFF;
  --hd-text: #17141C;
  --hd-muted: #615A6B;
  --hd-accent: #C2410C;
  --hd-accent-hover: #F97316;
  --hd-accent-soft: rgba(249, 115, 22, 0.12);
  --hd-hairline: rgba(27, 21, 33, 0.10);
  --hd-ember: #FED7AA;
  --hd-ember-deep: #FDBA74;
  --hd-paper-0: #FAF8F5;
  --hd-paper-1: #FFFFFF;
  --hd-paper-2: #F3EFE9;
  --hd-ink-900: #17141C;
  --hd-ink-600: #453E50;
  --hd-ink-400: #615A6B;
  --hd-line: rgba(194, 65, 12, 0.28);
  --hd-line-soft: rgba(27, 21, 33, 0.10);
  --hd-glass: rgba(255, 255, 255, 0.92);
  --hd-glass-strong: #FFFFFF;
  --hd-gold-bright: #C2410C;
  --hd-red: #DC2626;
  --hd-red-wash: rgba(220, 38, 38, 0.10);
  --hd-blue: #2563EB;
  --hd-blue-wash: rgba(37, 99, 235, 0.10);
  --hd-yellow: #C2410C;
  --hd-yellow-wash: rgba(234, 88, 12, 0.12);
  --hd-green: #15803D;
  --hd-green-wash: rgba(21, 128, 61, 0.10);
  --hd-scrim: rgba(23, 20, 28, 0.32);
  --hd-sheet-bg: linear-gradient(180deg, #FFFFFF 0%, #FAF8F5 100%);
  --hd-sheet-border: rgba(27, 21, 33, 0.10);
  --hd-hover: rgba(27, 21, 33, 0.05);
  --hd-track: rgba(27, 21, 33, 0.08);
  --hd-skeleton: rgba(27, 21, 33, 0.07);
  --hd-skeleton-shine: rgba(255, 255, 255, 0.6);
  --hd-input-hover: rgba(27, 21, 33, 0.22);
  --hd-font-display: ${font.display};
  --hd-font-body: ${font.body};
  /* shadcn/ui variable contract */
  --background: #FAF8F5;
  --foreground: #17141C;
  --card: #FFFFFF;
  --card-foreground: #17141C;
  --popover: #FFFFFF;
  --popover-foreground: #17141C;
  --primary: #C2410C;
  --primary-foreground: #FFFFFF;
  --secondary: rgba(27, 21, 33, 0.05);
  --secondary-foreground: #17141C;
  --muted: rgba(27, 21, 33, 0.04);
  --muted-foreground: #615A6B;
  --accent: rgba(249, 115, 22, 0.12);
  --accent-foreground: #9A3412;
  --destructive: #DC2626;
  --destructive-foreground: #FFFFFF;
  --border: rgba(27, 21, 33, 0.10);
  --input: rgba(27, 21, 33, 0.14);
  --ring: #C2410C;
  --radius: 14px;
}
html, body {
  background: var(--hd-page);
  color: var(--hd-text);
}
html { -webkit-text-size-adjust: 100%; }
body {
  margin: 0;
  font-family: ${font.body};
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}
*, *::before, *::after { box-sizing: border-box; }
:focus-visible { outline: 2px solid var(--ring); outline-offset: 2px; }
::selection { background: var(--primary); color: var(--primary-foreground); }
button, input, select, textarea { font: inherit; }
h1, h2, h3, h4, p { font-family: ${font.body}; }
h1, h2, h3, h4 { font-family: ${font.display}; font-style: normal; }
em, i { font-style: normal; }
::-webkit-scrollbar { width: 10px; height: 10px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb { background: var(--hd-line-soft); border-radius: 999px; }
@keyframes hd-ui-shimmer {
  from { transform: translateX(-100%); }
  to { transform: translateX(100%); }
}
@keyframes hd-ambient-drift {
  from { transform: translate3d(-1.6%, -1.2%, 0) scale(1); opacity: 0.8; }
  to { transform: translate3d(1.6%, 1.4%, 0) scale(1.05); opacity: 1; }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.001ms !important;
    scroll-behavior: auto !important;
  }
  .hd-ambient::before { animation: none; }
  .hd-ui-skeleton::after { animation: none; display: none; }
}
.hd-eyebrow { margin: 0; font-size: 10px; font-weight: 700; letter-spacing: 0.16em;
  text-transform: uppercase; color: var(--hd-ink-400); font-family: ${font.body}; }
.hd-display { font-family: ${font.display}; letter-spacing: -0.035em; font-style: normal; }
.hd-glass {
  border: 1px solid var(--hd-hairline);
  border-radius: ${radius.card}px;
  background: var(--hd-surface);
  box-shadow: ${shadow.raised};
}
.hd-gold-text {
  background: linear-gradient(100deg, var(--hd-gold-bright), var(--hd-yellow) 52%, var(--hd-gold-bright));
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.hd-card { border: 1px solid var(--border); border-radius: ${radius.card}px;
  background: var(--card);
  box-shadow: ${shadow.raised}; }
.hd-hairline { border: 1px solid var(--hd-hairline); }
.hd-tabular { font-variant-numeric: tabular-nums; }
.hd-no-scrollbar { scrollbar-width: none; }
.hd-no-scrollbar::-webkit-scrollbar { display: none; }
.hd-sheet-enter { animation: hd-sheet-in 220ms cubic-bezier(0.2, 0, 0, 1); }
@keyframes hd-sheet-in {
  from { transform: translateY(18px); opacity: 0; }
  to { transform: translateY(0); opacity: 1; }
}

/* Ambient background — layered CSS gradients, one slow compositor-only drift.
   No canvas, no rAF, no per-frame JavaScript. */
.hd-ambient {
  position: fixed;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
  background-color: var(--hd-page);
  background-image:
    radial-gradient(52% 44% at 82% -8%, rgba(249, 115, 22, 0.16), rgba(249, 115, 22, 0) 70%),
    radial-gradient(44% 36% at 10% 4%, rgba(154, 52, 18, 0.22), rgba(154, 52, 18, 0) 72%),
    radial-gradient(120% 60% at 50% 108%, rgba(42, 15, 10, 0.9), rgba(8, 8, 10, 0) 74%),
    linear-gradient(180deg, #0B0B10 0%, #08080A 46%, #0A0809 100%);
}
.hd-ambient::before {
  content: "";
  position: absolute;
  inset: -14%;
  background:
    radial-gradient(36% 30% at 66% 60%, rgba(249, 115, 22, 0.09), rgba(249, 115, 22, 0) 72%),
    radial-gradient(30% 26% at 28% 72%, rgba(154, 52, 18, 0.12), rgba(154, 52, 18, 0) 74%);
  animation: hd-ambient-drift 28s ease-in-out infinite alternate;
}
.hd-ambient--light {
  background-color: #FAF8F5;
  background-image:
    radial-gradient(54% 44% at 82% -8%, rgba(249, 115, 22, 0.12), rgba(249, 115, 22, 0) 70%),
    radial-gradient(44% 36% at 8% 0%, rgba(254, 215, 170, 0.55), rgba(254, 215, 170, 0) 72%),
    linear-gradient(180deg, #FFFDFA 0%, #FAF8F5 52%, #F6F0E8 100%);
}
.hd-ambient--light::before {
  background:
    radial-gradient(40% 34% at 70% 62%, rgba(249, 115, 22, 0.06), rgba(249, 115, 22, 0) 72%);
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
  border-radius: calc(var(--radius) - 4px);
  font-family: var(--hd-font-body);
  font-size: 14px;
  font-weight: 650;
  line-height: 1;
  letter-spacing: 0.005em;
  cursor: pointer;
  user-select: none;
  transition: background-color 140ms, border-color 140ms, color 140ms, transform 140ms;
}
.hd-ui-btn:focus-visible { outline: 2px solid var(--ring); outline-offset: 3px; }
.hd-ui-btn:disabled { pointer-events: none; opacity: 0.42; }
.hd-ui-btn:active:not(:disabled) { transform: translateY(1px); }

.hd-ui-btn-default,
.hd-ui-btn-primary {
  background: var(--primary);
  color: var(--primary-foreground);
  border-color: transparent;
  font-weight: 700;
}
.hd-ui-btn-default:hover:not(:disabled),
.hd-ui-btn-primary:hover:not(:disabled) { background: var(--hd-accent-hover); }
.hd-ui-btn-secondary {
  background: var(--secondary);
  color: var(--secondary-foreground);
  border-color: var(--border);
}
.hd-ui-btn-secondary:hover:not(:disabled) { background: var(--hd-hover); }
.hd-ui-btn-outline {
  background: transparent;
  color: var(--foreground);
  border-color: var(--input);
}
.hd-ui-btn-outline:hover:not(:disabled) { background: var(--muted); }
.hd-ui-btn-ghost {
  background: transparent;
  color: var(--foreground);
  border-color: transparent;
}
.hd-ui-btn-ghost:hover:not(:disabled) {
  background: var(--muted);
  border-color: var(--border);
}
.hd-ui-btn-destructive,
.hd-ui-btn-danger {
  background: var(--hd-red-wash);
  color: var(--hd-red);
  border-color: rgba(248, 113, 113, 0.35);
}
.hd-ui-btn-quiet {
  background: transparent;
  color: var(--foreground);
  border-color: transparent;
}
.hd-ui-btn-quiet:hover:not(:disabled) { background: var(--muted); }
.hd-ui-btn-link {
  background: transparent;
  color: var(--primary);
  border-color: transparent;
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
  background: var(--card);
  box-shadow: 0 10px 30px -18px rgba(0, 0, 0, 0.8);
  color: var(--card-foreground);
}
.hd-ui-card-flat { box-shadow: none; }
.hd-ui-card-tone-plain { background: var(--card); }
.hd-ui-card-tone-orange,
.hd-ui-card-tone-yellow {
  background: linear-gradient(160deg, rgba(249, 115, 22, 0.1), rgba(249, 115, 22, 0) 58%), var(--card);
  border-color: rgba(249, 115, 22, 0.22);
}
.hd-ui-card-tone-blue {
  background: linear-gradient(160deg, var(--hd-blue-wash), rgba(96, 165, 250, 0) 58%), var(--card);
}
.hd-ui-card-tone-red {
  background: linear-gradient(160deg, var(--hd-red-wash), rgba(248, 113, 113, 0) 58%), var(--card);
}
.hd-ui-card-tone-green {
  background: linear-gradient(160deg, var(--hd-green-wash), rgba(74, 222, 128, 0) 58%), var(--card);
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
  background: var(--primary);
  color: var(--primary-foreground);
  border-color: transparent;
}
.hd-ui-badge-orange {
  background: var(--hd-accent-soft);
  color: var(--hd-gold-bright);
  border-color: rgba(249, 115, 22, 0.32);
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
  border-color: rgba(248, 113, 113, 0.35);
}
.hd-ui-badge-success,
.hd-ui-badge-green {
  background: var(--hd-green-wash);
  color: var(--hd-green);
  border-color: rgba(74, 222, 128, 0.32);
}
.hd-ui-badge-blue {
  background: var(--hd-blue-wash);
  color: var(--hd-blue);
  border-color: rgba(96, 165, 250, 0.32);
}
.hd-ui-badge-yellow {
  background: var(--hd-yellow-wash);
  color: var(--hd-gold-bright);
  border-color: var(--hd-line);
}
.hd-ui-badge-quiet {
  background: var(--muted);
  color: var(--muted-foreground);
  border-color: var(--border);
}
.hd-ui-pill { font-size: 10px; letter-spacing: 0.1em; text-transform: uppercase; padding: 4px 9px; gap: 4px; }

.hd-ui-input {
  display: flex;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  min-height: 48px;
  border: 1px solid var(--input);
  border-radius: calc(var(--radius) - 4px);
  background: var(--hd-field);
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
  box-shadow: 0 0 0 3px rgba(249, 115, 22, 0.22);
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
  border-radius: calc(var(--radius) - 4px);
  background-color: var(--hd-field);
  color: var(--foreground);
  padding: 0 38px 0 14px;
  font-family: var(--hd-font-body);
  font-size: 14px;
  outline: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23A8A8B3' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 12px center;
  background-size: 16px;
  transition: border-color 140ms, box-shadow 140ms;
}
.hd-ui-select:focus-visible {
  border-color: var(--ring);
  box-shadow: 0 0 0 3px rgba(249, 115, 22, 0.22);
}
.hd-ui-select:disabled { opacity: 0.5; cursor: not-allowed; }

.hd-ui-dropdown-trigger {
  display: flex;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  align-items: center;
  gap: 10px;
  min-height: 48px;
  padding: 8px 12px;
  border: 1px solid var(--input);
  border-radius: calc(var(--radius) - 4px);
  background: var(--hd-field);
  color: var(--foreground);
  font-family: var(--hd-font-body);
  text-align: left;
  cursor: pointer;
  transition: border-color 140ms, background-color 140ms;
}
.hd-ui-dropdown-trigger:hover:not(:disabled) { border-color: var(--hd-input-hover); }
.hd-ui-dropdown-trigger:focus-visible {
  outline: 2px solid var(--ring);
  outline-offset: 2px;
  border-color: var(--ring);
}
.hd-ui-dropdown-trigger:disabled { opacity: 0.5; cursor: not-allowed; }
.hd-ui-dropdown-body { display: grid; gap: 2px; min-width: 0; flex: 1; }
.hd-ui-dropdown-value {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
  font-weight: 600;
  color: var(--foreground);
}
.hd-ui-dropdown-trigger-desc {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  color: var(--muted-foreground);
}
.hd-ui-dropdown-placeholder { color: var(--muted-foreground); font-weight: 500; }
.hd-ui-dropdown-chevron {
  display: inline-flex;
  color: var(--muted-foreground);
  transform: rotate(90deg);
  transition: transform 160ms;
}
.hd-ui-dropdown-trigger[data-open="true"] .hd-ui-dropdown-chevron { transform: rotate(-90deg); }

.hd-ui-dropdown-panel {
  position: fixed;
  z-index: 90;
  min-width: 220px;
  box-sizing: border-box;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  max-height: min(320px, 55dvh);
  padding: 6px;
  border: 1px solid var(--hd-sheet-border);
  border-radius: 12px;
  background: var(--popover);
  color: var(--popover-foreground);
  box-shadow: 0 24px 60px -24px rgba(0, 0, 0, 0.92), 0 2px 10px rgba(0, 0, 0, 0.4);
  outline: none;
  animation: hd-ui-dropdown-in 140ms cubic-bezier(0.2, 0, 0, 1);
}
.hd-ui-dropdown-group + .hd-ui-dropdown-group {
  margin-top: 4px;
  padding-top: 4px;
  border-top: 1px solid var(--hd-hairline);
}
.hd-ui-dropdown-label {
  padding: 8px 10px 4px;
  font-family: var(--hd-font-body);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--muted-foreground);
}
.hd-ui-dropdown-item {
  display: flex;
  width: 100%;
  box-sizing: border-box;
  align-items: center;
  gap: 10px;
  min-height: 42px;
  padding: 8px 10px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--foreground);
  font-family: var(--hd-font-body);
  font-size: 14px;
  text-align: left;
  cursor: pointer;
}
.hd-ui-dropdown-item:hover:not(:disabled),
.hd-ui-dropdown-item[data-active="true"] { background: var(--hd-hover); }
.hd-ui-dropdown-item[aria-selected="true"] {
  background: var(--hd-accent-soft);
  color: var(--hd-gold-bright);
}
.hd-ui-dropdown-item[aria-selected="true"][data-active="true"] { background: rgba(249, 115, 22, 0.2); }
.hd-ui-dropdown-item:disabled { opacity: 0.4; cursor: not-allowed; }
.hd-ui-dropdown-item-text { display: grid; gap: 1px; min-width: 0; flex: 1; }
.hd-ui-dropdown-item-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}
.hd-ui-dropdown-item-desc {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  color: var(--muted-foreground);
}
.hd-ui-dropdown-check { display: inline-flex; flex-shrink: 0; color: var(--primary); }
@keyframes hd-ui-dropdown-in {
  from { opacity: 0; transform: translateY(-4px) scale(0.99); }
  to { opacity: 1; transform: none; }
}

.hd-ui-skeleton {
  display: block;
  position: relative;
  overflow: hidden;
  width: 100%;
  height: 12px;
  border-radius: 8px;
  background: var(--hd-skeleton);
}
.hd-ui-skeleton::after {
  content: "";
  position: absolute;
  inset: 0;
  transform: translateX(-100%);
  background: linear-gradient(90deg, transparent, var(--hd-skeleton-shine), transparent);
  animation: hd-ui-shimmer 1.8s ease-in-out infinite;
}
.hd-ui-skeleton-text { display: grid; gap: 8px; width: 100%; }
.hd-ui-skeleton-line { height: 12px; border-radius: 6px; }
.hd-ui-skeleton-card {
  display: grid;
  gap: 12px;
  padding: 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--card);
  box-shadow: 0 10px 30px -18px rgba(0, 0, 0, 0.8);
}
.hd-ui-skeleton-media { height: 120px; border-radius: calc(var(--radius) - 4px); }

.hd-ui-tabs-list {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  gap: 4px;
  padding: 4px;
  border: 1px solid var(--border);
  border-radius: calc(var(--radius) - 2px);
  background: var(--hd-surface-2);
}
.hd-ui-tabs-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 44px;
  padding: 0 12px;
  border: none;
  border-radius: calc(var(--radius) - 6px);
  background: transparent;
  color: var(--muted-foreground);
  font-family: var(--hd-font-body);
  font-size: 12.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  cursor: pointer;
  transition: background-color 140ms, color 140ms;
}
.hd-ui-tabs-trigger:hover:not([data-state="active"]) { background: var(--muted); }
.hd-ui-tabs-trigger[data-state="active"] {
  background: var(--primary);
  color: var(--primary-foreground);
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
  backdrop-filter: blur(14px) saturate(120%);
  -webkit-backdrop-filter: blur(14px) saturate(120%);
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
  border: 1px solid var(--hd-sheet-border);
  border-radius: 18px;
  background: var(--hd-sheet-bg);
  box-shadow: 0 32px 80px -32px rgba(0, 0, 0, 0.92), 0 4px 18px rgba(0, 0, 0, 0.4);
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
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--hd-track);
}
.hd-ui-progress-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--primary);
  transition: width 260ms cubic-bezier(0.2, 0, 0, 1);
}
.hd-ui-progress-tone-orange .hd-ui-progress-fill { background: var(--primary); }
.hd-ui-progress-tone-blue .hd-ui-progress-fill { background: var(--hd-blue); }
.hd-ui-progress-tone-red .hd-ui-progress-fill { background: var(--hd-red); }
.hd-ui-progress-tone-green .hd-ui-progress-fill { background: var(--hd-green); }
.hd-ui-progress-tone-ink .hd-ui-progress-fill { background: var(--foreground); }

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
  .hd-ui-input, .hd-ui-select, .hd-ui-dropdown-trigger { min-height: 40px; padding: 8px 11px; font-size: 13.5px; }
  .hd-ui-btn-size-md { min-height: 40px; padding: 0 14px; font-size: 13.5px; }
  .hd-ui-btn-size-sm { min-height: 36px; padding: 0 11px; font-size: 12.5px; }
  .hd-ui-btn-size-lg { min-height: 44px; padding: 0 16px; font-size: 14px; }
  .hd-ui-tabs-trigger { min-height: 36px; padding: 0 8px; font-size: 12px; }
  .hd-ui-dropdown-item { min-height: 40px; padding: 7px 9px; font-size: 13.5px; }
  .hd-ui-dropdown-label { padding: 7px 9px 3px; }
  .hd-ui-skeleton-card { padding: 13px; gap: 10px; }
  .hd-ui-skeleton-media { height: 96px; }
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

/** Raw noir values for non-DOM surfaces (slides, favicon generation). */
export const lightPalette = palette;
