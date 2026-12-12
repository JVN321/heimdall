# 15 — Luxury Noir redesign + native wiring (L0–L8)

> **Status:** in progress. **Owner:** manager (DeepSeek). **Planner fallback:** this file.
> **Supersedes visually:** `12-DESIGN-LANGUAGE.md` (Bauhaus) and `13-REDESIGN-PLAN.md` R0–R6
> only. Data rules, ports, schema and the P0–P10 ladder are unchanged.
> **Updated:** 2026-12-12 IST.

---

## 0. Objective

1. Re-skin the **whole surface** — shell, four MFEs, login, sheets, Android shell — to
   **Luxury Noir + glassmorphism**: deep charcoal, champagne gold, frosted glass, Sora +
   Manrope, no italics, no Bauhaus primaries, no hard offset shadows.
2. Keep every **demo account** (`guest@`, `staff@`, `padmin@`, `admin@`, password `demo1234`).
3. Make the **mobile app's federated remotes work against the real backends** without a live
   dev server: runtime API base, bearer session for cross-origin, CORS, SSE base.
4. Leave the repo **green**: typecheck, lint, unit tests, API/UI smoke, pass smoke.
5. Publish **honest docs**: design language, architecture as-built, runbook, progress,
   logbook, and a simplified Excalidraw diagram.

## 1. Non-negotiables (from `ARCHITECTURE.md` / `AGENTS.md`)

- One Postgres transaction per state change + outbox row. No dual writes.
- `play_limits` is group-wide; gaming is never boosted.
- Idempotent consumers; idempotency keys on mutations.
- No `any`, no `as unknown as`; Zod at boundaries.
- `packages/contracts/generated/**` and `drizzle/migrations/**` stay frozen.
- Demo data and credentials only change in `README.md`.
- Every lane gate is a command; the manager runs it, not the worker.

## 2. Lanes (file-disjoint)

| Lane | Owns | Must not touch |
| --- | --- | --- |
| **L0 tokens** | `packages/ui/src/{tokens,theme,BrandMark,Button,Card,Sheet,Segmented,ProgressBar}.ts(x)`, `apps/*/index.html`, `apps/web-shell/public/{manifest,icon,logo}` | `apps/mfe-*/src/**` except `theme.ts` facades |
| **L1 shell** | `apps/web-shell/src/**`, `apps/web-shell/rspack.config.mjs` | `packages/ui/**`, other apps |
| **L2 loyalty** | `apps/mfe-loyalty/src/**` | `packages/ui/**`, other MFEs |
| **L3 shows** | `apps/mfe-shows/src/**` | `packages/ui/**`, other MFEs |
| **L4 limits** | `apps/mfe-limits/src/**` | `packages/ui/**`, other MFEs |
| **L5 transport** | `apps/bff-web/src/{app.ts,graphql/context.ts,graphql/schema.ts}`, `apps/workers/src/consumers/sse-fanout.ts`, `apps/web-shell/src/lib/{graphql,events,auth}.ts`, `apps/mfe-*/src/lib/graphql.ts`, `apps/mobile-capacitor/**` | visual components |
| **L6 docs** | `docs/**`, `ARCHITECTURE.md`, `PROGRESS.md`, `README.md`, `RUNBOOK.md`, `docs/state/**` | code |
| **L7 verify** | read-only; may add `scripts/verify-wiring.mjs` only | every other lane |

Concurrency: L2/L3/L4 in parallel after L0; L5 after L1's transport files are merged; L6
after code settles; L7 last, read-only.

## 3. Checklist

### L0 — Tokens & primitives

- [x] `palette` + `color` map: noir surfaces, champagne gold, ivory ink, signal red/green/blue.
- [x] CSS variables — dark is `:root`, light is `[data-theme="light"]` ("Ivory").
- [x] Radii 18/24, glass shadows, `backdrop-filter`, gold gradient text/buttons.
- [x] Fonts: **Sora** display, **Manrope** body, JetBrains Mono; no italic anywhere.
- [x] `Button` (gold primary, glass ghost, translucent danger).
- [x] `Card` / `Pill` glass surfaces and gold accents.
- [x] `Sheet` glass panel + blurred scrim.
- [x] `Segmented` glass track with gold active pill.
- [x] `ProgressBar` glass track, gold/signal fills.
- [x] `BrandMark` / `Wordmark` gold gate, ivory lintel.
- [x] `index.html` ×4: dark default, fonts, noir variables, no flash.
- [x] manifest + icon + logo colours.

### L1 — Web shell

- [x] App bar: glass blur, gold brand, pill property switcher, avatar chip.
- [x] Tab bar: floating glass dock, gold active state, safe-area.
- [x] Rail (desktop): glass sidebar, gold active row.
- [x] Login: noir hero with gold glow, glass form, demo accounts preserved.
- [x] Home: hero balance card, glass split cards, gold progress.
- [x] Account sheet: glass, property picker, theme, connection, profile/security.
- [x] Live activity + error boundary + boot screen re-skinned.
- [x] No italic text, no hard offset shadows left in the shell.

### L2 — Loyalty MFE

- [x] Wallet hero, tier, ledger rows, perks, manage sheet, team/venues re-skinned.
- [x] Empty/loading/error states read on noir.
- [x] Tests + typecheck green.

### L3 — Shows MFE

- [x] Venue cards, booking quote, pass QR, desk scan, offline passes re-skinned.
- [x] QR contrast stays scannable (white quiet zone on ivory card).
- [x] Tests + typecheck green.

### L4 — Limits MFE

- [x] Spend meter, session timer, lock banner, limit form, top-up, simulator re-skinned.
- [x] Locked state still unmistakable (red signal, not decoration).
- [x] Tests + typecheck green.

### L5 — Native transport

- [x] `runtime.ts` in `@resort/ui`: API base (stored → native bridge → 10.0.2.2:4001),
      events base (stored → derive 4001→4010), bearer token storage.
- [x] Shell/MFE GraphQL transports use the resolved URL + `Authorization: Bearer`.
- [x] SSE uses the resolved events base.
- [x] BFF: `Authorization: Bearer` accepted alongside the session cookie.
- [x] BFF: `loginWithToken` / `signUpWithToken` mutations returning `{ token, account }`.
- [x] BFF: CORS for native origins, `Idempotency-Key`, `Authorization` allowed.
- [x] Workers SSE: CORS + `Access-Control-Allow-Origin`.
- [x] Account sheet connection panel applies the base at runtime (no reload required) and
      tests `/graphql` with a real query.
- [x] Android: cleartext/mixed-content allowed for the emulator host only; `usesCleartextTraffic`.
- [x] Demo accounts unchanged and working through the native path.

### L6 — Docs & diagrams

- [x] `docs/16-LUXURY-NOIR-DESIGN.md` (new source of truth).
- [x] `docs/12-DESIGN-LANGUAGE.md` marked superseded.
- [x] `ARCHITECTURE.md` §8 as-built + runtime transport + design system note.
- [x] `README.md` brand/demo/ports/native instructions.
- [x] `RUNBOOK.md` native + CORS troubleshooting.
- [x] `PROGRESS.md` snapshot + `docs/state/LOGBOOK.md` entry.
- [x] `docs/diagrams/heimdall-architecture.excalidraw` — simplified, icon-labelled.

### L7 — Verification (read-only lane)

- [x] `pnpm typecheck`
- [x] `pnpm lint`
- [x] `pnpm test`
- [x] `pnpm smoke:api`
- [x] `pnpm smoke:ui`
- [x] `pnpm test:pass`
- [x] `scripts/verify-wiring.mjs` — every transport URL resolves, demo login works on both
      cookie and bearer paths, CORS preflight passes.
- [x] Independent L7 re-run (read-only subagent) — typecheck/lint/163 tests, 19/19 wiring,
      11/11 API, 27/27 UI, 18/18 pass crypto, diagram parses, design sweep clean.

## 4. Gates

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm --filter @resort/web-shell build && pnpm --filter "./apps/mfe-*" build
pnpm smoke:api && pnpm smoke:ui && pnpm test:pass
node scripts/verify-wiring.mjs
```

## 5. Rollback

Every lane is one commit. Revert the lane commit; tokens are additive (old key names kept),
so a partial revert never breaks a component that has not been re-skinned yet.
