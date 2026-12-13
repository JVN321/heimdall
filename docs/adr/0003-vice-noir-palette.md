# ADR-0003 — Vice Noir palette (GTA VI-derived) replacing obsidian + ember

## Status
Accepted (2026-12-13) — reinstated as the shipped theme (2026-12-13). Vice Noir is normative; the
flat structure (no card borders/shadows on content, hairline dividers, overlays-only elevation)
is kept alongside it.

## Context
ADR-0002 fixed a dark-first system of obsidian `#08080A` surfaces, white type and a single
orange accent (`#F97316`) on shadcn/ui primitives. That shell reads as a generic dark SaaS
dashboard; for a resort group with nightlife, high-roller lounges and a "members' city at
dusk" fiction, the neutral obsidian is the wrong temperature and the orange accent is the
only thing carrying the brand.

The full research is in `docs/20-VICE-NOIR-THEME.md` §2: the GTA VI identity is a six-stop
sunset ramp (`#4C5FCA → #813DBB → #CC46A0 → #F76685 → #FF885F → #FFA948`) over a four-stop
night gradient (`#1F1F38 → #18182D → #111222 → #0C0D1B`), cream type (`#FFF1DC`), a single
flamingo accent used as an edge rather than a fill, flat controls, and an Art Deco poster
grotesque (`GTAArtDeco`, Colophon Foundry — proprietary) with a Pricedown wordmark (not
licensed for web).

## Options
1. **Keep obsidian + orange; document the GTA direction only.** Zero risk, but the product
   stays visually generic and the document would be shelfware.
2. **Full Vice City pastel re-skin** (hot pink + cyan + teal everywhere, gradients as fills).
   Reads as parody and destroys legibility; would also require component rewrites across four
   bundles while three other lanes are editing those files.
3. **VIP palette swap only: night-abyss surfaces, cream ink, one coral accent, sunset ramp
   reserved for brand moments, Archivo display face.** Same components, same layout, same
   radii; all change flows through `packages/ui` CSS variables.

## Decision
Option 3. `packages/ui/src/tokens.ts` becomes "Vice Noir":
`page #0C0D1B`, `surface #171830`, `surface2 #1F1F38`, `text #FFF1DC`, `muted #A9A3C2`,
`accent #F76685` (coral), signals mint `#45E3B8` / aqua `#4CC9F0` / red `#FF5A6E`.
The six measured sunset stops ship as gradient tokens (`--hd-sunset`, `--hd-sunset-rule`,
`--hd-night`, `--hd-panel`) with a hard budget: one sunset moment per screen, never a button
fill. Display type moves from Sora to **Archivo** (variable width); body stays Manrope and
mono stays JetBrains Mono. Legacy token names (`yellow`, `gold`, `paper*`, `ink*`) are kept
and remapped so no screen needs a flag day. The light theme becomes "Vice Daylight": cream
paper `#FFF7EE`, night-purple ink `#1D002E`, deep magenta `#A81E72`.

No Rockstar/Take-Two asset, font, wordmark or user-facing reference is shipped.

## Consequences
- **Positive:** instantly warmer, more specific brand at the cost of one token file plus four
  first-paint mirrors; every MFE already reads `color.*`, so shell and remotes re-skin together;
  contrast improves (cream-on-abyss 17.3:1); the accent stays one thing, so "one primary action
  per screen" survives unchanged.
- **Negative:** coral and red now sit close in hue, so destructive states must keep their icon
  and copy, not rely on colour alone. Coral on cream fails AA, hence the separate light accent.
  Team memory of "orange means brand" is invalidated; docs and decks need the same pass.
- **Revisit when:** we commission a licensed display face, or the product needs a
  non-nightlife property theme (per-property theming would mean scoping `--hd-*` per surface).
