# Run log — 2026-12-13 tiers, cash, staff locks

- **Goal:** configurable group tiers, cash debits for spend/bookings, staff scan
  upload/camera split, staff unlock support.
- **Plan:** `.swarm/plans/tiers-cash-staff.md` (manager-authored; planner=deepseek).
- **Dispatch (5 lanes):**
  - foundation → session ses_d920244e8ffePEs9RoTHMhX4qU
  - limits-ui → ses_d920244e2ffeqkix9aM7xEXRzX
  - staff-ui → ses_d920244dcffeU7ctZiFJ929woF
  - tiers-ui → ses_d920244d3ffeOWxS59ryp3mUrt
  - loyalty-ui → ses_d9202444fffeQUBlhS2a1Ic4Ax
- **Manager pre-work:** `.swarm/plans/tiers-cash-staff.md`, extended
  `scripts/smoke-features.mjs` with tier CRUD, cash spend idempotency, insufficient
  funds, lock visibility/unlock, booking debit and cancellation refund.
- **Not yet run:** migration, seed, stack restart, gates, APK rebuild.
- **Merge rule:** one writer per lane; foundation merges first, UI lanes rebase on it.

## Integration outcome (12:00 IST)

- Foundation merged first; review fixes applied: refund guarded by an existing cash DEBIT,
  `updateTier` keeps a 0-credit base, explicit `USING "tier"::text`, unused enum removed.
- UI lanes green: limits cash/insufficient-funds, staff camera-vs-upload + member locks,
  admin Tiers tab, loyalty progress from the configured ladder.
- Manager integration: `domain.tier.v1` added to all four worker consumers + invalidator pattern;
  SSE labels for `wallet.spent` / `wallet.refunded` / `limit.unlocked` / `tier.config_updated`;
  booking error copy for `insufficient_funds`; verify-mobile/UI fixtures updated for Tiers and
  cash-aware spend; smoke-features extended to 50 checks.
- Migration replay: `db:reset` applied `0000`→`0003` from scratch; seed 4 tiers + cash.
- Gates: typecheck 13/13, lint 13/13, test 13/13 (396), build 13/13, smoke:features 50/50,
  smoke:ui 38/38, smoke:admin 14/14, smoke:api --cdc 12/12, smoke:pass 16/16, wiring 19/19,
  verify:mobile 64/64 ×2, test:cache PASS.
- APK v1.2 (code 3, 14,349,161 B) built and installed; launch blocked by another T3 session.

## Forecast + pass-viewer wave (12:30 IST)

- Plan `.swarm/plans/forecast-pass-view.md`; three lanes: forecast server (ses_d91de9deeffd…),
  forecast UI (ses_d91de9dedffe…), passes UI (ses_d91de9decffe…).
- Server: `getPlayForecast` + `playForecast` GraphQL; 6 core tests, 1 BFF test. UI: forecast card,
  18 tests. Passes: `PassDetails`, `passView`, dialog wiring, 16 tests.
- Manager integration: smoke:features forecast assertions (52), smoke:ui forecast checks (40),
  docs, APK v1.3.
- Gates: typecheck 13/13, lint 13/13, test 13/13 (437), build 13/13, feature 52/52, UI 40/40,
  mobile 64/64 ×2, APK v1.3 (code 4, 13,564,530 B) installed.

## Perk-voucher wave (13:40 IST)

- Plan `.swarm/plans/perk-vouchers.md`; three lanes: server (ses_d91abadc9ffe…), guest UI
  (ses_d91abadc5ffe…), staff UI (ses_d91abadc5ffd…).
- Server: `perk_redemptions` + `0004_perk-vouchers.sql`, core voucher transaction, `hp1:` signer,
  GraphQL `perkVouchers` / `redeemPerkVoucher`, `domain.perk.v1`; 5 core + 5 token + BFF tests.
- Guest UI: Passes **Perk vouchers** section + `PassDetails kind="perk"` + copy; 26 tests.
- Staff UI: `hp1:` detection and voucher verdicts in Desk; 27 tests.
- Manager: smoke:features voucher flow (60), smoke:ui guest redeem + dialog + staff validation (44),
  nav/Tiers permission regression fixed (both admins), docs, APK v1.4.
- Gates: typecheck 13/13, lint 13/13, test 13/13 (505), build 13/13, feature 60/60, UI 44/44,
  mobile 64/64 ×2, APK v1.4 (code 5, 13,591,714 B) installed.
