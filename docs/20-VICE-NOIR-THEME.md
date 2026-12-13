# 20 — Vice Noir: the GTA VI-derived theme

> **Status:** normative (reinstated 2026-12-13). The Vice Noir palette/type/gradients are the
> shipped theme; the structural flat rules (no card borders/shadows on content, hairline
> dividers, overlays-only elevation) are kept so the look stays clean and professional.
> See the flat-design + Vice-restore entries in `docs/state/LOGBOOK.md`.
> **Supersedes:** the palette and typeface sections of `17-ROLE-AND-SHADCN-REDESIGN.md`
> (obsidian `#08080A` + orange `#F97316` + Sora) and, historically, `16-LUXURY-NOIR-DESIGN.md`.
> **Does not touch:** information architecture, layout, spacing, radii, motion, copy, roles,
> data rules, or the shadcn/ui primitive contracts in `ADR-0002`. This is a re-skin, not a
> redesign: same components, same screens, new light and new colours.
> **ADR:** `docs/adr/0003-vice-noir-palette.md`

---

## 1. Why this direction

Heimdall is the watchman of a resort group: late nights, bright lobbies, high-roller neon,
and one honest number per screen. The previous shell (obsidian + ember orange) read as "dark
SaaS dashboard". The current cultural shorthand for **a sunlit, expensive, faintly dangerous
coastal city at dusk** is Grand Theft Auto VI's branding — and it maps onto a casino resort
better than a generic dark dashboard does.

So we take the *system* the VI art direction runs on, not its assets:

| We take | We leave |
| --- | --- |
| Night-abyss surfaces with a single warm ink (cream, not white) | The `VI` numeral, the Rockstar/Take-Two wordmark, any game artwork |
| One saturated accent used sparingly | In-game iconography (stars, weapons, radio logos) |
| A six-stop sunset ramp reserved for "moments" | Sunset ramps used as button fills or body backgrounds |
| Flat, near-opaque panels | The cover's slanted panel grid and 2–3° cut edges everywhere |
| A poster-weight display grotesque with tall condensed headlines | Pricedown (or a clone) as UI type — see §4 |

**North star:** *the lobby bar at 7pm — cream light, night glass, one flame-coloured accent,
and a sunset you only see when it means something.*

---

## 2. Research: what the GTA VI identity actually is

Measured facts, with sources, so later waves do not re-litigate them.

### 2.1 The typeface

- The official site (`rockstargames.com/VI`) serves font files whose internal family name is
  **`GTAArtDeco`**, credited to **Colophon Foundry**, copyright Rockstar Games (Nov 2023),
  in five cuts: Regular, Medium, Bold, **Condensed Bold**, **Condensed Heavy**.
- The licence inside the files restricts it to Rockstar's own brand material. It is not for
  sale and not licensed for our use.
- The stacked `grand theft auto` wordmark is a separate layer set in the shapes of
  **Pricedown** (Ray Larabie / Typodermic, 1997-98, derived from *The Price Is Right*
  lettering) — the same lettering used since GTA III. The huge `VI` is drawn artwork, not a
  font. Pricedown is free for desktop artwork but **not licensed for web embedding**.
- Design read: tall, condensed, high-contrast-weight headlines with flat-sided geometry,
  paired with a neutral grotesque for running text. Hierarchy comes from **width and weight**,
  not from a second display personality.

### 2.2 The colours (sampled, not invented)

The six stops of the `VI` numeral, sampled at their height positions:

| Stop | Hex | Position |
| --- | --- | --- |
| Dusk | `#4C5FCA` | 0% |
| Orchid | `#813DBB` | 22% |
| Flamingo | `#CC46A0` | 44% |
| Coral | `#F76685` | 62% |
| Tangerine | `#FF885F` | 80% |
| Amber | `#FFA948` | 100% |

The night behind the official site (a 189° gradient, four stops):

`#1F1F38` → `#18182D` → `#111222` → `#0C0D1B`

Cover and logo keylines: board/outline `#1D002E` / `#1E0031`, violet bands `#300355` →
`#710682`, keyline/wordmark cream `#FFF1DC`, page ink `#111222`. Secondary official accents:
peach-to-pink `#FEC497 → #E9639B`, and a pastel haze `#F1B7BB / #B586C3 / #766CAC`.

### 2.3 The rules their own art direction follows

Worth copying verbatim because they are the reason the look stays legible:

1. **Cream on ink** for all text (`#FFF1DC` on `#111222` ≈ 17:1).
2. **One accent** (flamingo) and it is used as an edge/shadow, not as a flood fill.
3. **Controls are flat**, cut on a slant, not glassy.
4. **The full sunset is kept for moments.** It never fills a button.

Sources: `gtavi-designs.com` (measured from Rockstar's own files and stylesheet, checked
2026-11-18), `findfont.co/color-palettes/gta-6`, Wikipedia/Ray Larabie, Fonts In Use
(Pricedown). The palette is public brand *fact*; the assets and fonts are not ours to ship.

---

## 3. Palette

### 3.1 Vice Noir (dark — default)

| Role | Hex / value | Old value | Notes |
| --- | --- | --- | --- |
| `page` | `#0C0D1B` | `#08080A` | abyss stop of the official night gradient |
| `surface` | `#171830` | `#111116` | cards, rail, app bar |
| `surface2` | `#1F1F38` | `#17171E` | raised rows, sheets, popovers |
| `field` | `#0A0B16` | `#0C0C10` | inputs sit *below* the page |
| `text` | `#FFF1DC` | `#F5F5F7` | cream, never pure white |
| `ivoryDim` (`ink600`) | `#F3E3CC` | `#E4E4E9` | secondary |
| `muted` (`ink400`) | `#A9A3C2` | `#A8A8B3` | labels, meta (violet-grey) |
| **`accent`** | **`#F76685`** | `#F97316` | coral stop — the one accent |
| `accentHover` | `#FF8FA3` | `#FB923C` | |
| `goldBright` (legacy name) | `#FFC98A` | `#FED7AA` | warm highlight inside ramps |
| `goldDeep` (legacy name) | `#813DBB` | `#9A3412` | orchid shadow |
| `ember` | `#24074A` | `#2A0F0A` | deepest violet wash |
| `emberDeep` | `#813DBB` | `#9A3412` | ambient violet |
| `red` | `#FF5A6E` | `#F87171` | blocked / destructive |
| `green` | `#45E3B8` | `#4ADE80` | healthy / live (mint, not lime) |
| `blue` | `#4CC9F0` | `#60A5FA` | informational (aqua) |
| `line` | `rgba(247,102,133,.30)` | orange .30 | emphasis hairline |
| `lineSoft` / `hairline` | `rgba(255,241,220,.10)` | white .08 | warm hairline |
| `glass` / `glassStrong` | `rgba(23,24,48,.88)` / `rgba(31,31,56,.96)` | obsidian .88/.96 | dock + scrim only |

Legacy token names stay: `yellow`, `gold`, `paper*`, `ink*`, `noir*` all resolve to the roles
above, so no screen needs a flag day. `yellow`/`gold` now mean **coral**.

### 3.2 Vice Daylight (light — supported alternative)

| Role | Value |
| --- | --- |
| `page` | `#FFF7EE` (cream paper, not grey) |
| `surface` / `field` | `#FFFFFF` |
| `surface2` | `#F8E9DB` |
| `text` (`ink900`) | `#1D002E` (night purple ink) |
| `ink600` / `ink400` | `#4A2F5C` / `#6B5A78` |
| `accent` | `#A81E72` (deep magenta — coral fails contrast on cream) |
| `accentHover` | `#CC46A0` |
| `red` / `green` / `blue` | `#C81E3C` / `#0B7D63` / `#0B6E99` |
| `line` | `rgba(168,30,114,.26)` |

The light theme is the same *idea* at noon: cream paper, aubergine ink, one magenta accent.

### 3.3 Gradients (new tokens)

| Token | Value | Use |
| --- | --- | --- |
| `--hd-sunset` / `gradient.sunset` | `linear-gradient(180deg, #4C5FCA, #813DBB 22%, #CC46A0 44%, #F76685 62%, #FF885F 80%, #FFA948)` | the brand signature |
| `--hd-sunset-rule` | the same stops read at 100° | gradient text, 2px rules |
| `--hd-night` | `linear-gradient(189deg, #1F1F38 .55%, #18182D 30.38%, #111222 65.19%, #0C0D1B)` | page/backdrop |
| `--hd-panel` | `linear-gradient(180deg, #38365D, #2F2E52 30%, #252644 65%, #1F1F38)` | one raised hero panel |
| `--hd-haze` | `radial-gradient(circle, #F1B7BB, #B586C3 50%, #766CAC)` | soft glow |
| `--hd-peach-pink` | `linear-gradient(0deg, #FEC497 10%, #E9639B)` | warm highlight |

**Gradient budget (hard rule).** A screen may use **one** sunset moment: the wordmark/`hd-gold-text`
one-liner, a hero card's top edge, a single stat underline, or a progress fill on the one number
that matters. Never a primary button fill, never a card body, never body copy.

### 3.4 Contrast (WCAG 2.1, measured)

| Pair | Ratio | Verdict |
| --- | --- | --- |
| cream on `page` | **17.3** | AAA |
| cream on `surface` | **15.6** | AAA |
| cream on `surface2` | **14.4** | AAA |
| muted on `page` / `surface` | **8.0** / **7.2** | AAA |
| coral on `page` / `surface` | **6.6** / **6.0** | AA (text-safe) |
| ink `#1D002E` on coral (primary button) | **6.6** | AA |
| amber on `page` | **10.1** | AAA |
| aqua on `page` | **10.0** | AAA |
| mint on `page` | **11.9** | AAA |
| red on `page` | **6.4** | AA |
| **cream on coral** | **3.8** | **large text / decoration only — never body** |
| ink on cream paper (light) | **18.1** | AAA |
| muted on cream paper | **5.9** | AA |
| deep magenta on cream paper | **6.4** | AA |

Rules that follow: primary buttons are **coral fill + night ink label**; coral text is fine at
any size on dark; never place cream copy on coral or on amber; QR quiet zones stay on white.

---

## 4. Typography

| Role | Family | Why |
| --- | --- | --- |
| Display | **Archivo** (variable, `wdth` 62–125, `wght` 100–900) | closest free stand-in for `GTAArtDeco`'s poster weight: flat-sided grotesque you can widen for headlines and tighten for labels. Loaded from Google Fonts. |
| Body | **Manrope** (400–800) | unchanged — already loaded everywhere, neutral grotesque, excellent numerals. |
| Mono | **JetBrains Mono** | unchanged — codes, tokens, QR payloads. |

`font.display` is now `"Archivo", "Manrope", …`. Headings use `font-stretch: 106–108%` and
`font-weight: 700`; tracking stays `-0.035em`/`-0.02em`. Hierarchy is width + weight, exactly
like the source: condensed heavy vs regular, no second display personality. Uppercase eyebrows
keep `0.16em` tracking; numbers stay tabular.

**Do not:** ship Pricedown, `GTAArtDeco`, or any clone of either — licensing, and it would
read as parody. Do not add a fourth family. Do not italicise (the token CSS still forces
`em, i` upright). Do not set body copy in the display face.

---

## 5. Token map (what to change, once)

`packages/ui/src/tokens.ts` already carries the whole theme. Components should not change.

```css
:root, [data-theme="dark"] {
  --hd-page: #0C0D1B;      --hd-surface: #171830;   --hd-surface-2: #1F1F38;
  --hd-text: #FFF1DC;      --hd-muted: #A9A3C2;
  --hd-accent: #F76685;    --hd-accent-hover: #FF8FA3;
  --hd-yellow: #F76685;    --hd-gold-bright: #FFC98A;
  --hd-red: #FF5A6E;       --hd-green: #45E3B8;      --hd-blue: #4CC9F0;
  --hd-line: rgba(247,102,133,.30);  --hd-hairline: rgba(255,241,220,.10);
  --hd-cream: #FFF1DC;     --hd-dusk: #4C5FCA;       --hd-orchid: #813DBB;
  --hd-amber: #FFA948;     --hd-sunset: …;  --hd-night: …;  --hd-panel: …;
  --hd-haze: …;            --hd-peach-pink: …;
  /* shadcn contract */
  --background: #0C0D1B; --foreground: #FFF1DC; --card: #171830;
  --primary: #F76685;    --primary-foreground: #1D002E; --ring: #F76685;
  --border: rgba(255,241,220,.10); --input: rgba(255,241,220,.14);
}
```

Every federated remote already reads `color.*` from `@resort/ui` (`apps/mfe-*/src/theme.ts`,
`apps/web-shell/src/shell/theme.ts`), so one token edit re-skins shell + three remotes. Only
literal hex outside `tokens.ts` needs chasing:

| File | What |
| --- | --- |
| `apps/{web-shell,mfe-loyalty,mfe-shows,mfe-limits}/index.html` | first-paint mirror vars, `theme-color`, font `<link>` (`Archivo` replaces `Sora`) |
| `packages/ui/src/backgrounds/AmbientBackground.tsx` | fallback page colour, `GRAINIENT_PALETTE` |
| `apps/web-shell/src/components/LoginScreen.tsx` | two `EmberGlow` radial gradients |
| `apps/web-shell/public/{icon.svg,logo.svg,manifest.webmanifest}` | icon tint + `theme-color` (optional wave) |
| `tools/landing/index.html`, `tools/legacy-cage/index.html` | throwaway demo surfaces (optional wave) |
| `apps/mobile-capacitor/www/**`, `apps/*/dist/**` | **generated** — rebuild, never hand-edit (`pnpm --filter @resort/mobile-capacitor prepare:www`) |

---

## 6. What changes on screen (and what must not)

| Surface | Change |
| --- | --- |
| Login | night hero with a coral + orchid glow; cream type; coral primary button with ink label |
| Home / shell | cream greeting, coral balance figure, sunset under-line on the hero stat only |
| Wallet | coral progress fill, cream ledger rows, mint "live" dot, coral tier pill |
| Book / shows | cream venue titles, coral price, white QR quiet zone untouched |
| Limits | coral spend meter, red still unmistakable for locked, mint for headroom |
| Staff desk / dashboards | cream KPI numerals, coral deltas, aqua info chips |
| Modals | `surface2` panel + cream border; the scrim is the only blur |
| Ambient | abyss base with violet + coral haze; 28s drift, grain off, reduced-motion honoured |

Must not change: layout, spacing, radii (14 / 24 / 999), one-primary-action-per-screen, tab
structure, 390×844 above-the-fold fit, overlay-as-centred-modal, copy, and every data rule in
`ARCHITECTURE.md`.

---

## 7. Implementation checklist

- [x] `packages/ui/src/tokens.ts` — palette, gradient tokens, dark + light CSS vars, ambient ramps,
      `.hd-gold-text` → sunset, display face → Archivo, `font-stretch` on headings.
- [x] `packages/ui/src/ui.test.ts` — assertions moved to the new palette + gradient/font locks.
- [x] `packages/ui/src/backgrounds/AmbientBackground.tsx` — night base, sunset `GRAINIENT_PALETTE`.
- [x] Four `index.html` first-paint mirrors + font `<link>` + `theme-color`.
- [x] `LoginScreen.tsx` glows (colour only).
- [ ] Brand assets: icon/logo gradient + `manifest.webmanifest` theme colour.
- [ ] `tools/landing` and `tools/legacy-cage` palettes.
- [ ] Deck slides under `docs/deck/` if they carry the old obsidian image.
- [ ] Rebuild bundled `www` for Android/iOS after the above.

Gates for any wave that touches this theme:

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm --filter @resort/web-shell build && pnpm --filter "./apps/mfe-*" build
pnpm smoke:ui && pnpm verify:mobile
```

---

## 8. Working safely during parallel waves

This theme is a **tokens-only** change by design. While other lanes are editing screens:

- One writer per file. `packages/ui/src/tokens.ts` is a single-writer file — announce it in
  `.swarm/logs/<date>-run.md` before editing.
- Never re-skin by replacing hex literals inside a component someone else is editing. If a
  literal is wrong, add a token and let the owner swap it.
- Do not add a new font family or a gradient helper without an entry here and in `ARCHITECTURE.md` §3.
- Re-run `pnpm --filter @resort/ui test` after touching tokens; the palette assertions are the
  tripwire for accidental drift.

---

## 9. Legal / brand hygiene

This is an **original** theme *inspired by* a measured palette. We ship no Rockstar or Take-Two
art, logos, wordmarks, or fonts, and no user-facing copy references the game. Internal docs may
name the source of the palette; the product may not.
