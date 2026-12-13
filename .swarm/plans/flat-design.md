# Plan — flatten the Vice Noir theme (2026-12-13)

User verdict: the GTA VI / Vice Noir re-skin (`packages/ui/src/tokens.ts`, app `index.html`
mirrors, display type Archivo, sunset gradients) looks bad. Bounding boxes and popped-out
surfaces read unprofessional. Direction: **flat, quiet, professional**.

## Flat spec (all lanes)

1. Restore the pre-Vice palette: dark page `#08080A`, surface `#111116`, surface-2 `#17171E`,
   field `#0C0C10`, text `#F5F5F7`, muted `#A8A8B3`, accent `#F97316`; light page `#FAF8F5`,
   surface `#FFFFFF`, surface-2 `#F3EFE9`, text `#17141C`, accent `#EA580C`.
   Display font back to **Sora**, body Manrope. No Archivo, no font-stretch.
2. Solid page background. No radial washes, no ambient drift animation, no sunset gradients
   on surfaces, buttons, heroes or text. Tone is carried by a small label/badge/accent word,
   never a gradient fill or `hd-gold-text`.
3. **No elevation on page content:** cards/panels/tiles have `box-shadow: none`, no glass,
   no backdrop blur, no translate-on-active. Shading separation comes from a flat surface
   fill close to the page plus spacing and hairline dividers between rows — not a bordered
   box around every block, and never a box inside a box.
4. Keep hairlines only where they separate (list rows, table rows, inputs, modal edge,
   dock top edge). Inputs keep a 1px border (affordance) with a plain focus outline.
5. Buttons: flat solid primary, flat secondary/ghost surfaces, radius 8px, no shadow,
   no movement on press.
6. Overlays (Dialog/Sheet/popover/dropdown) are the only raised surfaces: solid bg,
   hairline border, one subtle shadow. Tab bar/dock: opaque, square-edged to the viewport
   bottom, hairline top border; no blur/saturate, no floating pill, no shadow.
7. Radius discipline: cards/panels 10px, controls 8px, pills only for badges/avatars/progress.
8. Preserve all behaviour, copy, layout dimensions, responsive fit and accessibility.
   Visual style only.

## Lanes (one writer each)

| Lane | TOUCH |
| --- | --- |
| U ui-foundation | `packages/ui/src/**`, `apps/web-shell/index.html`, `apps/mfe-loyalty/index.html`, `apps/mfe-shows/index.html`, `apps/mfe-limits/index.html` |
| W web-shell | `apps/web-shell/src/**` |
| L loyalty | `apps/mfe-loyalty/src/**` |
| S shows | `apps/mfe-shows/src/**` |
| T limits | `apps/mfe-limits/src/**` |

Manager owns docs (`docs/20-VICE-NOIR-THEME.md`, ADRs), integration, gates, screenshots, APK.
Token names (`palette`, `color`, `shadow`, `radius`, `glass`, `gradient`) must keep compiling:
redefine values flat rather than deleting exports, unless a grep proves no consumer remains.

## Acceptance

- package typecheck/lint/test per lane; workspace gates after merge.
- `pnpm verify:mobile`, `pnpm smoke:ui`, screenshots at 390px show no gradient washes,
  no shadows on content cards, no floating dock, no box-in-box nesting.
- No agent commits, DB resets or stack restarts.

## Addendum — landing page

| Lane | TOUCH |
| --- | --- |
| P landing | `tools/landing/index.html` |

Same flat spec: solid obsidian page, hairline section dividers, no gradients/shadows/blur/glow,
flat solid primary button, flat nav bar. Copy, links and behaviour unchanged.
