# U1 — Obsidian/Orange theme, shadcn/ui kit, GrainientPattern background

**Packet:** U1 (redesign plan — `.swarm/plans/r7-roles-grainient-shadcn.md`)
**Worker:** DeepSeek manager inline (openstack-go/deepseek-v4-pro subagent)
**Date:** 2026-12-12 (IST)

## What changed

- `packages/ui/src/tokens.ts` — Dark Obsidian (`#120F17`) + Crisp White + Vibrant
  Orange (`#F97316`/`#FED7AA`/`#9A3412`) palette. Legacy `yellow`/`gold` tokens now
  resolve to orange so old consumers adopt the new theme automatically. Full
  shadcn/ui CSS variable contract (`--background` … `--radius`) on both themes.
  `.hd-ui-*` component classes added to `themeCss` (no Tailwind loader needed).
  `font-style: normal` still enforced globally.
- `packages/ui/src/lib/utils.ts` — `cn()` = clsx + tailwind-merge extended with
  `hd-ui-btn-variant/size`, `hd-ui-badge-variant`, `hd-ui-card-tone`,
  `hd-ui-progress-tone` conflict groups.
- `packages/ui/src/components/ui/` — button, card, badge, input, label, select,
  tabs, dialog (inline, no portal), progress, separator, alert, table. All cva
  + `.hd-ui-*` classes.
- `packages/ui/src/backgrounds/GrainientPattern.tsx` — fixed/inset-0/pointer-events-none/
  z-index-0. Layer 1: drifting Grainient mesh (`#120f17 #2a0f0a #9a3412 #f97316
  #fed7aa`) + film grain (0.06). Layer 2: flat halftone dot/plus matrix (no wave
  motion) + cursor-reactive glow. `theme?: dark|light` (`#faf8f5` light),
  pauses on `document.hidden`, static frame under `prefers-reduced-motion`.
- Legacy `Button`, `Card`+`Pill`, `ProgressBar`, `Segmented`, `Sheet` now
  delegate 100% to the shadcn primitives; prop signatures unchanged
  (`variant="primary|ghost|danger|quiet"`, `Pill tone`, `BarTone`,
  `Segmented`, `Sheet`) so all three MFEs + web-shell keep compiling pre-Wave 3.
- `Icon.tsx` — added `coins, building, logs, trending, trash, edit, ban,
  sparkles, qr, refresh, filter, gift, alert, card` (24px set).
- `BrandMark.tsx`, `apps/web-shell/public/{icon,logo}.svg`,
  `manifest.webmanifest` (`theme_color`/`background_color` `#120F17`),
  `index.html` (`theme-color` `#120F17`, orange inline tokens) — white + orange
  on obsidian.
- `packages/ui/src/ui.test.ts` — 14 tests: `cn`, `buttonVariants`,
  `badgeVariants`, token/shared-variable contract.

## Gates

- `pnpm --filter @resort/ui typecheck` — exit 0
- `pnpm --filter @resort/ui lint` — exit 0
- `pnpm --filter @resort/ui test` — 14 passed, exit 0
- Repo-wide `pnpm typecheck` — web-shell, mfe-shows, mfe-limits, mfe-loyalty,
  domain all pass. `@resort/core` fails on pre-existing `src/analytics/
  service.test.ts` ObjectId errors from another lane (not touched here).

## Notes for manager

- `packages/ui/package.json` already contained cva/clsx/tailwind-merge from the
  L0 dep install; untouched by this packet.
- No commit made (per protocol).
