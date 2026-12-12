# 13 — Heimdall Redesign & Hardening Plan (R-ladder + P7/P8 continuation)

> **⚠️ Visual direction superseded on 2026-12-12** by
> [`15-LUXURY-NOIR-REDESIGN.md`](./15-LUXURY-NOIR-REDESIGN.md) and
> [`16-LUXURY-NOIR-DESIGN.md`](./16-LUXURY-NOIR-DESIGN.md). The R-ladder and P7/P8 work
> remain valid history.

> **Status (historical):** R0–R6 design wave.

> **Supersedes:** the visual direction in `10-PHASED-EXECUTION-PLAN.md` §P5/P6 only.
> The phase numbering P0–P10 and every data/architecture invariant stay as-is.
> **Design source of truth (historical):** [`12-DESIGN-LANGUAGE.md`](./12-DESIGN-LANGUAGE.md),
> superseded by [`16-LUXURY-NOIR-DESIGN.md`](./16-LUXURY-NOIR-DESIGN.md).
> **Planner of record:** Antigravity / Gemini 4 Hydrogen (`antigravity/gemini-4-hydrogen`),
> fallback DeepSeek manager (records `planner=deepseek`).
> **Manager:** DeepSeek (this thread). **Updated:** 2026-12-12 IST.

---

## 0. Why this wave exists

P5 shipped a working dark dashboard. It is honest but **cluttered and scroll-heavy on a
phone**: three federated widgets stacked in one grid, long explanatory paragraphs, gold-on-black,
16 px radii, a fake "pass matrix" instead of a QR code, and no summary screen. That is the
opposite of the product promise (calm, honest, lets you leave).

This wave rebrands the surface, not the domain:

1. **Design language** → light-first Bauhaus, sketch icons, new mark (done: `12-DESIGN-LANGUAGE.md`).
2. **Shell** → app bar + 5-tab mobile navigation, summary Home, theme switcher, no scroll to act.
3. **MFEs** → re-cut into scannable screens with progressive disclosure; no copy walls.
4. **Passes** → real QR, signed one-time pass token, verdict at the door, camera scan on web +
   Android, verified end-to-end for Capacitor.
5. **Next section** → the existing P7 (legacy SOAP) and P8 (observability) packets, so the
   roadmap continues after the redesign.

Nothing in this wave may change: outbox rule, one-wallet-per-member, group-wide limits,
gaming-never-boosted, idempotency, `@resort/*` scope, `com.resort.rewards` app id.

---

## 1. Ladder

| Phase | Goal | Gate | Lanes | Est. |
| --- | --- | --- | --- | --- |
| **R0** | Design language, tokens, logo, plan | `pnpm typecheck` + assets exist | L4-tokens (manager) | 45 m |
| **R1** | Light shell, app bar, tab bar, Home, login, theme switcher | `pnpm --filter @resort/web-shell typecheck && pnpm smoke:ui` | L4-shell | 90 m |
| **R2** | Loyalty screen re-cut | `pnpm --filter @resort/mfe-loyalty test && typecheck` | L4-loyalty | 60 m |
| **R3** | Shows/Book + pass surface + Desk re-cut | `pnpm --filter @resort/mfe-shows test && typecheck` | L4-shows | 75 m |
| **R4** | Limits screen re-cut | `pnpm --filter @resort/mfe-limits test && typecheck` | L4-limits | 60 m |
| **R5** | Real QR + signed one-time pass + scan + Capacitor verification | `pnpm test:pass && pnpm --filter @resort/mobile test` + manual APK flow | L5-pass | 90 m |
| **R6** | Whole-surface verification (a11y, responsive, screenshots, docs) | `pnpm typecheck && pnpm lint && pnpm test && pnpm smoke:ui` | manager | 45 m |
| **P7** | Legacy SOAP + ACL (continuation of the original ladder) | `pnpm test:legacy` | L7 | 2 h |
| **P8** | Observability, alerts, load (continuation) | `pnpm test:otel && pnpm alerts:verify && pnpm k6:smoke` | L8 | 2 h |

Order: R0 → R1 → (R2, R3, R4 parallel) → R5 → R6 → P7/P8.

---

## 2. Lane map for this wave (file-disjoint)

| Lane | Owns | Must not touch |
| --- | --- | --- |
| **L4-tokens** | `packages/ui/src/**`, `apps/web-shell/public/**` | any `apps/mfe-*` |
| **L4-shell** | `apps/web-shell/src/**`, `apps/web-shell/index.html` | `packages/ui/**`, MFEs |
| **L4-loyalty** | `apps/mfe-loyalty/**` | `packages/ui/**`, other MFEs |
| **L4-shows** | `apps/mfe-shows/src/**` except `lib/api.ts`, `lib/pass*.ts`, `lib/qr.ts` | BFF, mobile wrapper |
| **L4-limits** | `apps/mfe-limits/**` | `packages/ui/**`, other MFEs |
| **L5-pass** | `apps/mfe-shows/src/lib/{api,pass,qr,useOfflinePasses}.ts`, `apps/mfe-shows/src/components/{PassMatrix,StaffCheckIn,OfflinePasses}.tsx`, `apps/bff-web/src/graphql/**`, `apps/mobile-capacitor/**`, `scripts/test-pass.mjs` | MFE visual components outside the three listed |
| **L7/P7** | `apps/legacy-soap/**`, `packages/core/src/legacy/**` | everything else |
| **L8/P8** | `packages/observability/**`, `infra/grafana/**`, `docker-compose.yml` (observe profile), `scripts/otel*` | everything else |

`packages/contracts/**` and `drizzle/migrations/**` stay frozen: the pass token is computed in
the BFF and carries no schema change (§3.3). If a worker believes it needs a migration, the
packet is wrong — stop and escalate.

Concurrency ceiling this wave: **3 workers + 1 planner + manager**. R2/R3/R4 run together;
R5 starts only when R3's data files are free.

---

## 3. Task packets

### R0 — Tokens, logo, design system (manager)

```md
TASK: Publish the light-first token layer, theme provider/switcher and the Bauhaus mark so every lane consumes one source.
CONTEXT: docs/12-DESIGN-LANGUAGE.md §3–§9, packages/ui/src/Button.tsx
TOUCH: packages/ui/src/**, apps/web-shell/public/**
CONSTRAINTS: CSS custom properties for colour (light + dark), no gradients, 2px borders,
  0–2px radii, hard shadows; theme persisted at `heimdall.theme`; no new dependency.
DONE WHEN: `pnpm --filter @resort/ui typecheck` exits 0; `logo.svg` and `icon.svg` exist;
  `BrandMark`, `Icon`, `ThemeProvider`, `ThemeToggle`, `useTheme` exported from @resort/ui.
DO NOT: edit any app or MFE source in this packet.
```

### R1 — Shell, navigation, Home, login (L4-shell)

```md
TASK: Rebuild the shell as a light-first app frame: app bar, 5-tab bottom navigation
(HOME/WALLET/BOOK/LIMITS/DESK), summary Home, poster login, theme toggle.
CONTEXT: docs/12-DESIGN-LANGUAGE.md §3, §6, §10; apps/web-shell/src/{App,main}.tsx,
  shell/Shell.tsx, shell/theme.ts, components/{ShellHeader,LoginScreen,LiveActivity}.tsx
TOUCH: apps/web-shell/src/**, apps/web-shell/index.html
CONSTRAINTS: primary number + action above the fold at 390×844; bottom tab bar 64px + safe
  area; one blue fill per screen; no gradients; keep lazy remote imports, error boundaries,
  SSE strip, property switcher, logout and role gating; staff see DESK and no LIMITS tab.
DONE WHEN: `pnpm --filter @resort/web-shell typecheck` exits 0 and `pnpm smoke:ui` passes
  with the existing 15 checks (selectors may be updated in scripts/e2e-ui.mjs only if the
  semantic role remains identical — report any changed selector).
DO NOT: edit packages/ui, MFEs, contracts.
```

### R2 — Loyalty (L4-loyalty)

```md
TASK: Re-cut loyalty into a Wallet screen: hero points + tier bar, 3-visible perk scroller,
  collapsed ledger (5 rows + View all), earn explainer in a sheet, admin behind a pill.
CONTEXT: docs/12-DESIGN-LANGUAGE.md §4, §9, §10.2 Wallet; apps/mfe-loyalty/src/**
TOUCH: apps/mfe-loyalty/**
CONSTRAINTS: consume @resort/ui tokens (no new hex palette), no paragraph >2 lines above the
  fold, preserve all GraphQL queries/mutations and tier math (tests unchanged in behaviour).
DONE WHEN: `pnpm --filter @resort/mfe-loyalty typecheck && pnpm --filter @resort/mfe-loyalty test` exit 0.
DO NOT: change lib/api.ts semantics, packages/ui, other MFEs.
```

### R3 — Book + Desk (L4-shows)

```md
TASK: Re-cut shows into Book (segmented Tonight/Bookings/Passes, filter chips, 2-line venue
  rows, detail sheet with seat stepper + earn preview + one Book button) and Desk (scan-first).
CONTEXT: docs/12-DESIGN-LANGUAGE.md §9, §10.2 Book/Desk; apps/mfe-shows/src/Widget.tsx,
  components/{VenueCard,ReservationsPanel,EarnBreakdown,OfflinePasses}.tsx
TOUCH: apps/mfe-shows/src/Widget.tsx, components/VenueCard.tsx, components/ReservationsPanel.tsx,
  components/EarnBreakdown.tsx, lib/theme.ts
CONSTRAINTS: booking mutation, idempotency ref, offline pass storage and SSE invalidation
  unchanged; PassMatrix/StaffCheckIn/OfflinePasses visual rewrite belongs to L5-pass;
  one primary action per state; no copy walls.
DONE WHEN: `pnpm --filter @resort/mfe-shows typecheck && pnpm --filter @resort/mfe-shows test` exit 0.
DO NOT: edit lib/api.ts, lib/passes.ts, PassMatrix.tsx, StaffCheckIn.tsx, packages/ui.
```

### R4 — Limits (L4-limits)

```md
TASK: Re-cut limits into status sentence + cap bar + timer ring + one "Adjust limit" sheet;
  keep the honest locked top-up state and the demo spend simulator behind a labelled disclosure.
CONTEXT: docs/12-DESIGN-LANGUAGE.md §4, §9, §10.2 Limits; apps/mfe-limits/src/**
TOUCH: apps/mfe-limits/**
CONSTRAINTS: never forward propertyId; server remains source of truth; no local counters;
  all mutations keep Idempotency-Key; gaming-never-boosted copy unchanged.
DONE WHEN: `pnpm --filter @resort/mfe-limits typecheck && pnpm --filter @resort/mfe-limits test` exit 0.
DO NOT: change lib/limits.ts logic, packages/ui, other MFEs.
```

### R5 — QR + one-time pass + scan + Capacitor proof (L5-pass)

```md
TASK: Replace the demo matrix with a standards QR carrying a signed, reservation-bound,
  one-time pass; verify check-in rejects replay and wrong property; prove camera scan on web
  and Android WebView paths.
CONTEXT: docs/12-DESIGN-LANGUAGE.md §9 QRPass; apps/mfe-shows/src/lib/passes.ts,
  components/{PassMatrix,StaffCheckIn,OfflinePasses}.tsx, apps/bff-web/src/graphql/schema.ts,
  packages/core/src/booking/service.ts (read-only), apps/mobile-capacitor/src/native/qr.ts,
  apps/mobile-capacitor/src/native/biometric.ts
TOUCH: apps/mfe-shows/src/lib/{api,passes,qr}.ts, apps/mfe-shows/src/components/{PassMatrix,
  StaffCheckIn,OfflinePasses}.tsx, apps/bff-web/src/graphql/**, apps/mobile-capacitor/**,
  scripts/test-pass.mjs, package.json (script only)
CONSTRAINTS:
- Payload: `hd1:<reservationId>:<expEpoch>:<hmac>`; HMAC-SHA256 over
  `reservationId|accountId|propertyId|expEpoch` with `PASS_TOKEN_SECRET` (dev default, env override).
- Token is verified in the `checkInReservation` resolver before the core call; expiry 24h;
  replay is rejected by the existing atomic `CHECKED_IN` transition and surfaced as
  `alreadyCheckedIn`, never re-credited.
- No schema migration, no new npm dependency beyond `qrcode-generator` (document it).
- Web scan: BarcodeDetector + getUserMedia; native: Capacitor Camera capture + BarcodeDetector
  fallback; manual id always available. Never crash on denied permission.
- Unit-test the encoder (known payload → stable module count, finder patterns) and the token
  (valid / tampered / expired / replay) in `scripts/test-pass.mjs` with `node --test`.
DONE WHEN: `pnpm test:pass` exits 0 and `pnpm --filter @resort/mobile test` exits 0; the
  printed QR for a seeded reservation is decodable by a phone camera (recorded).
DO NOT: change drizzle schema, packages/contracts, other MFEs, core booking logic.
```

### R6 — Whole-surface verification (manager)

```md
TASK: Prove the redesign on a phone viewport and a desktop viewport, both themes, no overflow.
CONTEXT: docs/12-DESIGN-LANGUAGE.md §15
TOUCH: docs/**, scripts/e2e-ui.mjs (selectors only), screenshots/**
CONSTRAINTS: 390×844 and 1440×900; light + dark; every tab; no horizontal scroll; primary
  action above the fold; prefers-reduced-motion snapshot.
DONE WHEN: `pnpm typecheck && pnpm lint && pnpm test && pnpm smoke:ui` exit 0, plus
  `docs/screens/` captures linked in PROGRESS.md.
DO NOT: widen scope to new features.
```

---

## 4. Agent dispatch record

| Packet | Role | Slot | Isolation | Status |
| --- | --- | --- | --- | --- |
| R0 | manager | DeepSeek | shared | ✅ done |
| Plan review | planner | antigravity/gemini-4-hydrogen | shared (read-only) | ✅ `.swarm/plans/r1-r6-redesign.md` |
| R1 | worker | DeepSeek child | shared | ✅ gated |
| R2 | worker | DeepSeek child | shared | ✅ gated |
| R3 | worker | DeepSeek child | shared | ✅ gated |
| R4 | worker | DeepSeek child | shared | ✅ gated |
| R5 | worker | DeepSeek child | shared | ✅ gated |
| R6 | manager | DeepSeek | shared | ✅ 13/13 + 16/16 |
| P7 | worker | DeepSeek child | shared | next |
| P8 | worker | DeepSeek child | shared | next |

Rules: workers never commit; one writer per lane; the manager runs every gate after the lane
reports; a red gate gets a fix packet in the same lane, never a scope expansion.

---

## 5. Verification matrix (R6)

| Surface | 390×844 | 1440×900 | Light | Dark | Reduced motion |
| --- | --- | --- | --- | --- | --- |
| Login | ☐ | ☐ | ☐ | ☐ | ☐ |
| Home | ☐ | ☐ | ☐ | ☐ | ☐ |
| Wallet | ☐ | ☐ | ☐ | ☐ | ☐ |
| Book + sheet | ☐ | ☐ | ☐ | ☐ | ☐ |
| Pass / QR | ☐ | ☐ | ☐ | ☐ | ☐ |
| Limits + sheet | ☐ | ☐ | ☐ | ☐ | ☐ |
| Desk | ☐ | ☐ | ☐ | ☐ | ☐ |
| Admin | ☐ | ☐ | ☐ | ☐ | ☐ |

Evidence: `docs/screens/<surface>-<theme>-<width>.png`, linked from `PROGRESS.md`.

---

## 6. QR / pass / auth test plan (R5 acceptance)

| Case | Expected |
| --- | --- |
| Generate pass for a CONFIRMED reservation | `hd1:` payload, 24 h expiry, HMAC matches |
| Scan with a phone camera / BarcodeDetector | payload parsed, reservation id extracted |
| Check in with a valid token, correct property | `credited > 0`, status `CHECKED_IN` |
| Check in again (replay) | `alreadyCheckedIn = true`, `credited = 0`, no second ledger row |
| Check in with a tampered HMAC | rejected with a validation error, no state change |
| Check in with an expired token | rejected with `pass_expired`, no state change |
| Staff at the wrong property | 403, no state change |
| Camera permission denied | manual-entry fallback, no uncaught exception |
| Capacitor Android WebView | `Capacitor.isNativePlatform()` true, camera plugin available, pass renders offline |
| Session/auth | cookie login → `me` → booking → check-in → logout clears widget caches |

---

## 7. Next section — P7 and P8 (continuation of the original ladder)

These keep the numbering of `10-PHASED-EXECUTION-PLAN.md`; they run **after** R6 is green.

### P7 — Legacy SOAP + ACL (L7)

```md
PHASE: P7   LANE: L7   PLANNER: hydrogen
TASK: Replace the JDK HttpServer stub with a real JAX-WS service and a JSON⇄XML adapter with
  a circuit breaker, bulkhead and cached read; settle simulated floor spend into play limits.
CONTEXT: docs/10-PHASED-EXECUTION-PLAN.md §P7, ARCHITECTURE.md §8 legacy, apps/legacy-soap/**,
  packages/core/src/legacy/**
TOUCH: apps/legacy-soap/**, packages/core/src/legacy/**
CONSTRAINTS: getMemberBalance + postCompSettlement; 120s Valkey cache; breaker opens on 3
  consecutive failures; no gaming boost; adapter never dual-writes; DLQ on settlement failure.
DONE WHEN: `pnpm test:legacy` exits 0, WSDL + XML request/response captured; `docker stop
  legacy-soap` serves the cached read and lands the settlement in DLQ; replay succeeds.
DO NOT: edit the redesign lanes, contracts, drizzle.
```

### P8 — Observability, alerts, load (L8)

```md
PHASE: P8   LANE: L8   PLANNER: hydrogen
TASK: Make every deck claim visible: one trace across HTTP → PG → broker → worker → SSE,
  two Grafana dashboards, four firing alerts, and a k6 smoke with p50/p95.
CONTEXT: docs/10-PHASED-EXECUTION-PLAN.md §P8, ARCHITECTURE.md §8, packages/observability/**,
  infra/**, docker-compose.yml (observe profile)
TOUCH: packages/observability/**, infra/grafana/**, docker-compose.yml (observe only),
  scripts/otel*, scripts/k6/**
CONSTRAINTS: OTel `--import` bootstrap, traceparent in outbox + Kafka headers; pino JSON logs;
  alerts: CDC lag, SSE disconnect, DLQ depth, p95 API latency; webhook receiver; no PII in logs.
DONE WHEN: `pnpm test:otel && pnpm alerts:verify && pnpm k6:smoke` exit 0; trace waterfall has
  ≥6 spans; each of the 4 alerts fires in <60 s; `k6-summary.txt` exists.
DO NOT: edit UI/MFE lanes, contracts, drizzle.
```

---

## 8. Cut list if the clock runs out

1. R4 Limits restyle → ship R1–R3 + R5 only.
2. Desk screen polish → scan button + manual id is enough.
3. Dark theme parity → light-only is still the brand position; keep the switcher functional.
4. P7 live SOAP call → adapter + WSDL capture.
5. P8 k6 matrix → one 60 s smoke with p95.

**Never cut:** real QR + one-time validation, light Home above the fold, group-wide limits
copy, the honest locked top-up state.
