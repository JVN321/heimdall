# 16 — Heimdall design language: Luxury Noir + Glass

> **⚠️ Superseded on 2026-12-13** by
> [`adr/0002-shadcn-and-reactbits-ui.md`](./adr/0002-shadcn-and-reactbits-ui.md) and
> [`17-ROLE-AND-SHADCN-REDESIGN.md`](./17-ROLE-AND-SHADCN-REDESIGN.md): the shipped surface is
> obsidian `#120f17` + orange `#f97316` with the React Bits Grainient shader and shadcn/ui
> primitives. This file is retained as the history of the Noir/glass wave.

> **Status (historical):** normative for the Luxury Noir wave.
> **Theme:** dark-first "Noir"; light "Ivory" is a supported alternative.
> **Updated:** 2026-12-12 IST.

---

## 1. The idea

Heimdall is the watchman of the resort. The previous language (light Bauhaus) said
"printed poster". This one says **members' lounge at midnight**: near-black surfaces, warm
champagne light, frosted glass, one honest number per screen.

It is still the same product argument — calm, truthful, lets you leave — but the room is
dimmer and more expensive. Luxury is used to lower the temperature, not to sell a thrill.

**North star:** *a quiet members' lounge after hours — brass, smoked glass, and a watchman who
shows you the truth, then lets you go.*

---

## 2. Palette

| Token | Value | Use |
| --- | --- | --- |
| `paper0` | `#08080B` | page base |
| `paper1` | `#0D0D12` | raised base / rail |
| `paper2` | `rgba(255,255,255,.055)` | glass surface |
| `ink900` | `#F4EFE6` | primary text (warm ivory) |
| `ink600` | `#C9C2B6` | secondary text |
| `ink400` | `#8E887D` | labels / faint |
| `yellow` (gold) | `#C9A86A` | brand accent, progress, tier |
| `goldBright` | `#EAD6A8` | gradient highlight |
| `line` | `rgba(201,168,106,.38)` | emphasis hairline |
| `lineSoft` | `rgba(255,255,255,.10)` | glass border |
| `red` | `#E0716B` | blocked / destructive |
| `green` | `#7BD3B4` | healthy / live |
| `blue` | `#9CC4F0` | informational |

Ivory theme keeps the same roles on a warm paper base; the gold deepens to `#9A7A35` for
contrast. **Colour is a signal, not decoration.** Never use gold for a body paragraph.

## 3. Surfaces (glass)

Every card is one shared recipe:

```css
border: 1px solid var(--hd-line-soft);
border-radius: 18px;
background: linear-gradient(158deg, var(--hd-glass-strong), var(--hd-glass) 58%, rgba(255,255,255,.018));
backdrop-filter: blur(20px) saturate(150%);
box-shadow: 0 24px 64px -30px rgba(0,0,0,.9), 0 2px 14px rgba(0,0,0,.28),
            inset 0 1px 0 rgba(255,255,255,.07);
```

- Radii: **18** cards, **24** sheets, **12** inner controls, **999** pills. No 0 except
  deliberately square data marks.
- No `2px solid` borders. No `4px 4px 0` hard shadows. Those are Bauhaus and are removed.
- Tinted tones (`blue`, `yellow`, `red`, `green`) are a gradient wash over the glass, never a
  flat opaque fill.
- Blur is expensive: one glass layer per card, never nested blur on every row.

## 4. Type

- Display: **Sora** (300–700), tight tracking `-0.035em`, no italics anywhere.
- Body: **Manrope** (400–800).
- Mono: **JetBrains Mono** for tokens/codes only.
- Numbers are tabular. Hero numbers are 42–58 px, weight 500.
- Labels are 10 px, uppercase, `0.16em`, `ink400`.

## 5. Components

- **Button**: gold gradient + noir text for primary; frosted glass + ivory text for ghost;
  translucent red for danger; transparent for quiet. 14 px radius, 48 px height.
- **Pill**: gold gradient (`ink`) for tier, translucent washes for states, glass for quiet.
- **Progress**: 999 px track on glass, gold gradient fill with a soft glow.
- **Sheet**: scrim `--hd-scrim` + 10 px blur, 24 px top radius, elevated glass panel.
- **App bar**: sticky, 62 % noir + 22 px blur, 1 px hairline.
- **Tab bar**: floating dock, 12 px inset, 22 px radius, glass, gold active icon chip.
- **Rail**: glass sidebar, gold active row.

## 6. Rules

1. One primary action per screen; gold is reserved for it.
2. No italics. `em`/`i` are forced upright in the token CSS.
3. No decorative Bauhaus circle/square/triangle compositions; use light, not shapes.
4. QR codes always sit on a **white** card so the quiet zone stays scannable.
5. Destructive/locked states keep the red signal; never "luxury" a lock into ambiguity.
6. All body copy must clear WCAG AA on noir. Gold small text is for labels only.
7. Motion: 140–260 ms, ease-out. No looping animation.
8. Every screen still works at 390 × 844 with the dock visible and no horizontal scroll.

## 7. Where it lives

- Tokens and the global stylesheet: `packages/ui/src/tokens.ts`.
- Primitives: `packages/ui/src/{Button,Card,Sheet,Segmented,ProgressBar,BrandMark}.tsx`.
- Shell layout: `apps/web-shell/src/shell/theme.ts` (`shellCss`).
- Remote facades: `apps/mfe-*/src/theme.ts` (loyalty uses `src/theme.ts`, shows uses
  `src/lib/theme.ts`).
- Brand assets: `apps/web-shell/public/{icon,logo}.svg`, `manifest.webmanifest`.
