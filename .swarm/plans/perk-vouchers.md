# Plan — perk vouchers (Dining Credit) with signed QR (2026-12-13)

Current behaviour: redeeming `Dining Credit` only burns points and writes a `COMP` ledger row.
There is no credit balance, voucher or staff fulfilment. This wave makes a perk redemption issue a
signed one-time voucher (`hp1:`), shown under Passes, validated by staff at the venue.

## Model

- New `perk_redemptions` row per redemption: `account_id`, `perk_id`, `property_id`, `point_cost`,
  `status` (`ISSUED` / `REDEEMED`), `token_expires_at`, `redeemed_at`, `redeemed_by`, `created_at`.
  Unique `(account_id, perk_id)` = one redemption per perk per member, matching today's replay guard.
- Token: `hp1:<redemptionId>:<expEpoch>:<hexMac>`, HMAC over
  `redemptionId|accountId|perkId|expEpoch`. TTL **7 days**. Secret:
  `PERK_TOKEN_SECRET` → `PASS_TOKEN_SECRET` → `QR_SIGNING_SECRET` → dev fallback.
- Redemption stays atomic: insert voucher + debit points (`debitWalletTx`, source `COMP`,
  refType `perk`) + `perk.voucher_issued` outbox in one transaction.
- Staff validation is atomic: `ISSUED → REDEEMED` with `redeemed_by`; replay returns
  `alreadyRedeemed=true` and writes no second event. Expired/tampered tokens are rejected.
- Group-wide perks can be validated at any property; property perks only at that property.

## GraphQL (fixed)

```graphql
enum PerkVoucherStatus { ISSUED REDEEMED }

type PerkVoucher {
  id: ID!
  perkId: ID!
  perkName: String!
  description: String!
  category: EarnCategory!
  pointCost: Int!
  propertyId: ID
  propertyName: String
  memberName: String!
  token: String!
  expiresAt: DateTime!
  status: PerkVoucherStatus!
  redeemedAt: DateTime
}

type RedeemPerkVoucherResult {
  voucher: PerkVoucher!
  alreadyRedeemed: Boolean!
}

# RedeemResult gains `voucher: PerkVoucher!`
perkVouchers: [PerkVoucher!]!                       # requireAccount
redeemPerkVoucher(token: String!): RedeemPerkVoucherResult!   # requireStaff
```

Errors add `perk_invalid` and `perk_expired`.

## Lane ownership

| Lane | TOUCH |
| --- | --- |
| S server | `packages/core/src/db/schema.ts`, `packages/core/src/perks/**` (new), `packages/core/src/index.ts`, `packages/core/src/outbox/write.ts`, `drizzle/migrations/**`, `apps/bff-web/src/graphql/perk-token.ts` (new), `schema.ts`, `errors.ts`, tests, `apps/workers/src/**`, `apps/web-shell/src/lib/events.ts` |
| G guest UI | `apps/mfe-loyalty/src/lib/api.ts`, `apps/mfe-loyalty/src/components/PerksPanel.tsx`, `apps/mfe-shows/src/lib/perkVouchers.ts` (new), `apps/mfe-shows/src/components/PerkVouchers.tsx` (new), `PassDetails.tsx`, `OfflinePasses.tsx` (only if needed), `apps/mfe-shows/src/Widget.tsx`, colocated tests |
| T staff UI | `apps/mfe-shows/src/components/StaffCheckIn.tsx`, `apps/mfe-shows/src/lib/api.ts`, `apps/mfe-shows/src/lib/qr.ts`, colocated tests |

Manager owns `scripts/smoke-features.mjs`, docs, gates, APK.

## Guest UI

- Redeem success copy: “<Perk> redeemed · voucher added to Passes.” Invalidate `["perkvouchers"]`.
- New `PerkVouchers` section under the Passes segment (guest only): fetches `perkVouchers`, shows
  perk name, description, status (Valid / Used / Expired), expiry, **View pass**.
  The QR and `hp1:` token exist only inside the centered dialog (reuse `PassDetails` with
  `kind="perk"` → “Perk token”, “Used {time} · this one-time voucher is used.”).
- No vouchers: “No perk vouchers yet. Redeem a perk in Wallet.” Query is enabled only when signed in.

## Staff UI

- `parsePerkPayload(raw)` in `qr.ts` recognizes `hp1:` without touching `hd1:` handling.
- `StaffCheckIn` scan/upload/manual paths detect `hp1:` and call `redeemPerkVoucher` instead of
  check-in. Verdict card: **Voucher redeemed** / **Voucher already used**, showing perk name,
  member name, short id; errors `perk_expired`, `perk_invalid`, `forbidden`.
- Keep the existing reservation check-in flow byte-for-byte for `hd1:`/reservation ids.
- Copy: “Scan a pass or perk voucher…” and a disabled/pending state shared with check-in.

## Acceptance

- Core/BFF: token sign/verify/tamper/expiry; redeem creates voucher + DEBIT + outbox; second redeem
  refused; staff validation once, replay true, property scope, expired token.
- `smoke:features`: guest redeems Dining Credit → `hp1:` token → voucher query → staff validates →
  second scan alreadyRedeemed → guest sees REDEEMED.
- UI package typecheck/lint/test; guest Passes + staff Desk mobile-safe.
- No agent commits, DB resets or stack restarts.
