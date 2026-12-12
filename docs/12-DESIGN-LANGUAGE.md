# Heimdall — Design Language ("The Watchman")

> **⚠️ Superseded on 2026-12-12** by [`16-LUXURY-NOIR-DESIGN.md`](./16-LUXURY-NOIR-DESIGN.md).
> Kept as history: the Bauhaus direction explains the R-ladder, but the shipped surface is
> now Luxury Noir + glassmorphism. Do not add new Bauhaus styling.

> **Status (historical):** normative for the R0–R6 wave.

---

## 1. Why Bauhaus, and why now

Heimdall is the watchman of the resort: it watches your points, your bookings and — most
importantly — your limits. Every other casino app is designed to keep you inside. Heimdall is
designed to let you leave with something.

That product position has a visual consequence. Casino UI is dark, gilded, glossy, noisy and
addictive by construction: gradients, neon, confetti, endless carousels, "just one more".
We reject all of it.

Bauhaus gives us the opposite argument, made by a design school rather than a marketing team:

| Bauhaus principle | Product meaning for Heimdall |
| --- | --- |
| Form follows function | Every pixel earns its place. If a block does not help a decision, it is removed. |
| The grid is the architecture | Predictable alignment. The same card in the same place on every screen. |
| Primary colour is information | Red means **stop / locked**, yellow means **boost / attention**, blue means **balance / go**. Colour is never decoration. |
| Truth to materials | Flat fills, visible borders, hard offset shadows. No fake gloss, no fake urgency. |
| Asymmetric balance | A big number next to a small label, not a symmetric dashboard of equal boxes. |
| Universal clarity | Plain words, big type, one action per screen. |

The result should feel like a **printed poster that happens to be interactive** — warm paper,
black ink, three primaries, sharp geometry, and a hand that clearly drew the icons.

**North star sentence:** *A calm, printed-feeling resort companion that shows you the truth
in one screen and then gets out of the way.*

---

## 2. Principles (non-negotiable)

1. **One screen, one job.** Each tab answers one question. If a screen needs two primary
   buttons, it is two screens.
2. **No scroll to act.** On a 390 × 844 phone the primary action and the primary number are
   visible without scrolling. Scrolling is only for history, lists and optional detail.
3. **Progressive disclosure.** Detail lives in a bottom sheet, an accordion or a second tab —
   never in a wall of body copy on the landing view.
4. **Numbers are the hero.** Points, caps, times and multipliers get display type. Labels stay
   small, uppercase and tracked.
5. **Colour is a signal, not a mood.** Three primaries, four neutrals, no gradients.
6. **Honest by default.** The limits screen never shames, never hides the cap, never nudges a
   top-up. The booking screen always shows the quote before the commit.
7. **Thumb-first.** Primary actions in the bottom third, 48 px minimum targets, 8 px minimum gaps.
8. **Light first.** Daylight is the default because the product is about clarity, not nightlife.
   Dark mode is a genuine alternative, not the brand.

---

## 3. Logo & wordmark

**Concept — "The Gate".** Heimdall is the watcher at the gate. The mark is a constructed
capital **H** whose two uprights are the gateposts and whose crossbar is the lintel. A single
red circle sits in the upper negative space: the watchman's eye, the sun over the resort, and
the one red signal that means *stop*.

```
┌──────────────┐
│  █        ●  │   █  cobalt upright (left gatepost)
│  █        █  │   █  ink upright (right gatepost)
│  ██████████  │   ██ ink lintel
│  █        █  │   ●  signal red eye (upper right)
│  █        █  │
└──────────────┘
```

**Rules**

- Ink `#14110D` on paper `#FBF8F2` by default; inverted in dark mode.
- The eye is always signal red `#D02020`; never recolour it.
- Clear space = the width of one upright on all sides.
- Minimum digital size 20 px; below that use the eye + one upright only (app icon).
- Square corners, 2 px ink keyline when the mark sits on a photo. No gradients, no shadows.
- Wordmark: `HEIMDALL`, uppercase, display face, tracking `-0.02em`, never letter-spaced wide.

Files: `apps/web-shell/public/logo.svg`, `apps/web-shell/public/icon.svg`,
`packages/ui/src/BrandMark.tsx` (React, theme-aware).

---

## 4. Colour

### 4.1 Palette — "Paper & Primaries"

| Token | Hex | Role |
| --- | --- | --- |
| `paper-0` | `#FBF8F2` | page canvas (warm paper) |
| `paper-1` | `#F3EDE1` | sunken wells, tab bar, disabled fields |
| `paper-2` | `#FFFFFF` | raised card |
| `ink-900` | `#14110D` | text, borders, logo |
| `ink-600` | `#5A5247` | secondary text |
| `ink-400` | `#8C8377` | metadata, captions |
| `line` | `#14110D` | structural border (2 px) |
| `line-soft` | `#DFD7C8` | hairlines inside cards (1 px) |
| `red` | `#D02020` | lock, error, destructive, "stop" |
| `red-wash` | `#FBE7E4` | error surface |
| `blue` | `#1040C0` | primary action, balance, links |
| `blue-wash` | `#E7EDFB` | informational surface |
| `yellow` | `#F0C020` | boost, occupancy, attention |
| `yellow-wash` | `#FCF2D4` | boost surface |
| `green` | `#1C7A5A` | success, credited, active |
| `green-wash` | `#E3F2EC` | success surface |

Five steps of neutral are enough. If a new colour is needed, it is a bug in the taxonomy.

### 4.2 Dark theme

| Light token | Dark value |
| --- | --- |
| `paper-0` | `#14110D` |
| `paper-1` | `#1C1813` |
| `paper-2` | `#221D17` |
| `ink-900` | `#FBF8F2` |
| `ink-600` | `#C9C0B1` |
| `ink-400` | `#948A7C` |
| `line` | `#FBF8F2` |
| `line-soft` | `#3A332A` |

Primaries keep their hue but lighten for AA on dark: `red #F06A5A`, `blue #7A9BFF`,
`yellow #F5D45C`, `green #5BE0B0`. Washes become 12 % tints of the primary over `paper-2`.

### 4.3 Rules

- **Blue** = the one primary action on a screen. Never two blue fills on one screen.
- **Yellow** = boost / occupancy / "worth noticing". Yellow is never a button background for a
  destructive action.
- **Red** = stop. Only locks, errors and cancel. Never a marketing accent.
- **Green** = confirmed / credited / active. Never used for money owed.
- Text on colour: ink on yellow, white on blue/red/green.
- Contrast: body text ≥ 4.5:1, large display ≥ 3:1. Verify in both themes.

### 4.4 Theme switcher

`data-theme="light|dark"` on `<html>`. Default `light`; a stored preference wins; otherwise
`prefers-color-scheme` is respected. The toggle is a 44 px icon button in the app bar
(sun/moon sketch icon). It flips instantly with a 120 ms colour transition and persists in
`localStorage` under `heimdall.theme`.

---

## 5. Typography

One family, two roles. Load **Space Grotesk** (display) and **Inter** (UI/body) from Google
Fonts for the web; the Android WebView falls back to the system sans, which keeps the layout
identical because the scale is fixed.

| Role | Face | Size / line | Weight | Tracking |
| --- | --- | --- | --- | --- |
| Poster H1 (login, hero number) | Space Grotesk | 40–56 / 0.95 | 700 | −0.03em |
| Screen title | Space Grotesk | 28 / 1.05 | 700 | −0.02em |
| Section title | Space Grotesk | 20 / 1.15 | 600 | −0.01em |
| Card title | Inter | 16 / 1.3 | 600 | 0 |
| Body | Inter | 15 / 1.5 | 400 | 0 |
| Meta / caption | Inter | 12 / 1.4 | 500 | 0.02em |
| Eyebrow / label | Inter | 10–11 / 1.2 | 700 | 0.14em, uppercase |
| Numerals (points, money) | Space Grotesk | tabular, display size | 700 | −0.02em |

- Maximum two faces. Never a third.
- Never centre body text. Headlines may be centred only in the login poster.
- Numerals use `font-variant-numeric: tabular-nums` so balances do not jitter.
- No italic. Emphasis = weight or colour, never slant.

---

## 6. Grid, spacing, shape

- **Base unit 4 px.** Spacing scale `4, 8, 12, 16, 20, 24, 32, 40, 48, 64`.
- **Mobile grid:** 4 columns, 16 px outer margin, 12 px gutter. Phone content width 358 px at 390.
- **Tablet:** 8 columns, 24 px margin. **Desktop:** 12 columns, max 1200 px content.
- **Radius:** `0` for squares, `2px` for cards/inputs/buttons, `999px` for pills and the eye.
  Never 8–16 px "friendly" radii — that is the generic SaaS look we are leaving behind.
- **Borders:** 2 px `line` on cards and primary buttons; 1 px `line-soft` inside cards.
- **Shadow:** hard offset only — `4px 4px 0 var(--line)` for raised cards, `2px 2px 0` for
  pressed/resting chips. No blur, ever.
- **Focus:** 2 px blue outline, 2 px offset, on every interactive element.

```
Card            Button (primary)      Pill
┌────────────┐  ┌──────────────┐      ( ● 3× boost )
│ title      │  │  Book seats  │
│ 12,400 pts │  └──────────────┘
└────────────┘   ▓▓▓▓▓▓▓▓▓▓▓▓▓▓  ← hard shadow
```

---

## 7. Iconography — "sketch line"

Hand-drawn, single-weight line icons on a 24 px grid, 1.75 px stroke, round caps, slight
irregularity (a path point nudged 0.5 px). Ink stroke, one optional primary fill block. They
must look drawn with a pen, not exported from a set.

| Name | Use | Gesture |
| --- | --- | --- |
| `home` | Home tab | roof + door, one stroke overshoot |
| `wallet` | Wallet tab | rounded rectangle + coin circle |
| `ticket` | Book tab | ticket with a torn notch |
| `shield` | Limits tab | shield with a single tick |
| `scan` | Staff desk | four corner brackets + centre line |
| `sun` / `moon` | Theme toggle | half-filled circle / crescent |
| `spark` | Boost | four-point star, uneven |
| `clock` | Session timer | circle + one hand |
| `check` | Confirmed | tick that overshoots the box |
| `lock` | Locked | padlock with a keyhole dot |
| `arrow` | Affordance | short shaft + two strokes |
| `plus` | Add seats | two uneven strokes |
| `minus` | Remove seats | one stroke |
| `eye` | Brand / watch | almond + dot |

Implementation: `packages/ui/src/Icon.tsx`, one component, `name` prop, `size`, `strokeWidth`.
Icons are decorative by default (`aria-hidden`); pair with text or an `aria-label`.

---

## 8. Motion

- Duration `120 ms` for state change, `180 ms` for sheets, `240 ms` for tab transitions.
- Easing `cubic-bezier(0.2, 0, 0, 1)` — mechanical, not bouncy.
- Sheets slide up 16 px and fade; tab content cross-fades 120 ms.
- Respect `prefers-reduced-motion`: all transforms become opacity-only or instant.
- No looping animation, no pulsing dot, no confetti. The live connection dot is a static
  colour change, not a heartbeat.

---

## 9. Components

| Component | Anatomy | Rules |
| --- | --- | --- |
| `AppBar` | logo, screen title, property chip, theme toggle, avatar | 56 px tall, 2 px bottom border, 16 px padding |
| `TabBar` | 4–5 items, sketch icon + 10 px label | 64 px + safe area, 2 px top border, active = ink fill block behind icon |
| `Screen` | `AppBar` + scroll body + optional sticky action | body padding 16 px; sticky action above tab bar |
| `Card` | 2 px border, 2 px radius, hard shadow | title + content; never nested more than one level |
| `HeroStat` | eyebrow, huge tabular number, unit, delta pill | one per screen |
| `PrimaryButton` | blue fill, white text, 2 px ink border, 2 px hard shadow | 52 px tall, full-width on phone |
| `SecondaryButton` | paper fill, ink text, 2 px ink border | 48 px tall |
| `GhostButton` | text + sketch arrow | 44 px target |
| `Pill` | 999 px, 1 px border, 11 px uppercase | one meaning per colour |
| `ProgressBar` | 8 px track (paper-1, 1 px ink border), fill by state | value always printed beside it |
| `Segmented` | 2 px container, active segment = ink fill + paper text | max 3 segments |
| `Sheet` | bottom sheet, 2 px top border, drag handle, 240 ms | detail + forms only |
| `StatStrip` | 3 equal cells divided by 1 px hairlines | no nested cards |
| `ListRow` | 44 px+ height, icon, title, meta, right value | hairline separators only |
| `QRPass` | white card, 4 px quiet zone, ink modules, title + short id + "valid once" | must scan at 30 cm |
| `Notice` | 2 px left bar in semantic colour + text | no full-colour fill for errors |
| `EmptyState` | one sketch icon + one sentence + one action | never a wall of text |

---

## 10. Mobile information architecture

Five destinations, four for guests (the fifth is role-gated):

| Tab | Question it answers | Primary action |
| --- | --- | --- |
| **Home** | "What matters right now?" | Open next pass / follow the boost |
| **Wallet** | "What do I have, and what changed?" | Redeem a perk |
| **Book** | "What can I do tonight, and what will it earn?" | Book seats |
| **Limits** | "Am I still inside my own rules?" | Set / adjust cap |
| **Desk** (staff) | "Who is at the door?" | Scan a pass |

Desktop: the same five become a fixed left rail (200 px) with the content in a 12-column body.
No hamburger menu, no hidden navigation.

### 10.1 Screen budgets (390 × 844, above the fold)

| Screen | Blocks above the fold | Scrolls only for |
| --- | --- | --- |
| Login | brand poster + 3 demo chips + form | nothing |
| Home | hero points, tier bar, next pass card, boost/limits strip | history teaser |
| Wallet | hero balance + tier bar + perk carousel (3) | full ledger, admin |
| Book | filter chips + 2 venue cards + sticky "match my points" | remaining venues |
| Limits | status strip + cap bar + timer + one action | settings form, history |
| Desk | scan button + camera frame + manual fallback | last 10 check-ins |

If a block does not fit, it moves to a sheet — not onto the page.

### 10.2 Per-screen reasoning (what changed and why)

**Login.** The old screen was a two-column marketing panel with four benefit bullets and a
full form: on a phone it scrolled before you could sign in. New: a single Bauhaus poster
(circle, square, triangle composition with the logo), then three tapped demo-account chips
(guest / staff / admin), then one email field, one password field and one blue button. The
demo chips remove typing on stage. The poster is the only place we allow a centred, poster-like
composition.

**Home.** New screen; previously the shell dropped three widgets into one grid, so the wallet,
venues and limits all fought for attention and the page was four phone-screens long. New Home
is a summary: points as the hero number, tier progress as a thin bar, the next reservation as
a horizontal pass card with a QR shortcut, and a compact status strip (boost active, limits
status, live dot). Each block links into a tab; nothing expands in place.

**Wallet.** Old: wallet card + perks grid + full ledger, all stacked. New: hero balance and tier
bar, a horizontal perk scroller with three visible, then a *collapsed* ledger that shows the
last five rows and a "View all" row. The earn explanation ("how points work") moves into a
sheet. Admin controls move behind a role pill in the app bar, not into the member view.

**Book.** Old: a long intro paragraph, then venue cards each with copy, then reservations, then
staff check-in, then offline passes, then a footnote. New: segmented control (Tonight ·
Bookings · Passes), filter chips, two-line venue rows, tap opens a detail sheet with the seat
stepper, the earn preview and the one blue Book button. Confirmation replaces the sheet with
the QR pass. Offline passes are their own segment, not a footnote.

**Limits.** Old: paragraph, notice, banner, meter, timer, form, simulator, top-up panel, two
footnotes. New: one status sentence ("You have 42,000 of 60,000 left today"), a colour-coded
cap bar, a timer ring, then one primary action (adjust limit) that opens a sheet. The spend
simulator becomes a small labelled "demo" disclosure for the judges, not a main control. The
top-up panel stays disabled with the lock reason — honest, not hidden.

**Desk.** New staff-first screen: one big Scan button, live camera frame, manual id as a
disclosure, and the last check-ins as rows. No marketing copy.

---

## 11. Content voice

- Short declarative sentences. Subject first. No exclamation marks.
- Say the number and the unit: "12,400 pts", "60,000 of 60,000", "×3 boost · 32 % occupancy".
- Never imply urgency that does not exist. No "hurry", no "only 2 left" unless it is true.
- For limits, state the fact and the next action: "Top-ups are locked until midnight. Your cap
  is 60,000 pts." Never "You've been locked out!".
- Buttons are verbs: "Book seats", "Set limit", "Scan pass", "Show QR".
- Errors: what happened, what to do, one link. No apology paragraphs.

---

## 12. Accessibility

- 48 × 48 px minimum targets; 8 px minimum spacing.
- Visible focus ring on every control, never removed.
- Body text 15–16 px; system text scaling must not clip (no fixed heights on text blocks).
- Colour never the only carrier of meaning — pair every semantic colour with a label or icon.
- Every icon-only button has `aria-label`; every sheet has a title and focus trap.
- `prefers-reduced-motion` honoured; `prefers-color-scheme` honoured when no explicit choice.
- Contrast checked in both themes before merge.

---

## 13. Anti-patterns (reject on sight)

- Gradients, glassmorphism, neon glows, gold foil, sparkles.
- Rounded-16 "friendly SaaS" cards or pill buttons with soft shadows.
- More than one blue filled button on a screen.
- Carousels that auto-advance, badges that pulse, numbers that count up.
- Long explanatory paragraphs on a landing view.
- Hiding the cap, the lock reason or the earn quote.
- Two colour systems (one per MFE) — all lanes read the tokens from `@resort/ui`.

---

## 14. Implementation map

| Concern | File |
| --- | --- |
| Tokens, CSS variables, theme provider, toggle | `packages/ui/src/tokens.ts`, `theme.tsx` |
| Logo / brand mark | `packages/ui/src/BrandMark.tsx`, `apps/web-shell/public/logo.svg`, `icon.svg` |
| Sketch icons | `packages/ui/src/Icon.tsx` |
| Primitives (Card, Button, Pill, Bar, Sheet…) | `packages/ui/src/*.tsx` |
| Shell chrome, tab bar, app bar | `apps/web-shell/src/**` |
| Wallet | `apps/mfe-loyalty/src/**` |
| Book + pass + desk | `apps/mfe-shows/src/**` |
| Limits | `apps/mfe-limits/src/**` |
| QR / pass token / camera | `apps/mfe-shows/src/lib/pass*.ts`, `apps/mobile-capacitor/src/native/**` |
| Manifest, icons, theme colour | `apps/web-shell/index.html`, `public/manifest.webmanifest` |

---

## 15. Acceptance checklist (per screen)

- [ ] Primary number and primary action visible at 390 × 844 without scrolling.
- [ ] One blue fill maximum; colour has a meaning.
- [ ] 2 px ink borders, 0–2 px radius, hard shadow only.
- [ ] Light theme first; dark theme fully usable and persisted.
- [ ] Type scale and spacing from the tokens, no ad-hoc hex or 16 px radii.
- [ ] Icons are sketch line icons, 24 px grid.
- [ ] Copy follows §11; no paragraph longer than two lines on a landing view.
- [ ] Keyboard focus visible; 48 px targets; contrast passes in both themes.
- [ ] Reduced motion honoured.
