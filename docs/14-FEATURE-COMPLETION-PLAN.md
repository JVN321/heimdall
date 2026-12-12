# 14 — Feature Completion Plan (close the “doesn’t exist” gaps)

> Derived from `docs/DEMO-CHECKLIST.md` §“Reality check” and the stale claims found there.
> **Rule:** a feature is done only when a command proves it and the demo can exercise it.
> Planner of record: Hydrogen, with a DeepSeek verification pass after each lane.
> Updated: 2026-12-12 IST.

---

## 0. What is actually missing

| Claim | Reality on `main` (2026-12-12) | Action |
| --- | --- | --- |
| No sign-up | true: accounts are seeded only | **F1** public sign-up + auto-login |
| No user/team management | true: no API/UI; no `PROPERTY_ADMIN` login | **F2** team CRUD + **F4** seeded property admin |
| No venue/event creation | true: 7 seeded venues, read-only UI | **F3** venue create + admin form |
| Pass is a decorative matrix, cannot scan itself | **stale** — real model-2 QR + `hd1:` HMAC token + replay/tamper tests landed in R5 | verify only; fix the checklist |
| Native camera/biometric/lifecycle not wired | camera bridge is injected and verified; biometric/lifecycle adapters are still unused | **F5** native biometric + resume sync |
| APK needs a reachable `/graphql` | `CAP_SERVER_URL` live mode works; bundled mode is offline by design | **F6** explicit live-APK mode + in-app connection check |

Nothing here may change: outbox-only writes, one wallet per member, group-wide limits,
gaming-never-boosted, `@resort/*` scope, `com.resort.rewards` app id.

---

## 1. Lanes (file-disjoint)

| Lane | Owns | Delivers |
| --- | --- | --- |
| **F1/F2/F3 backend** | `packages/core/src/account/**`, `packages/core/src/index.ts`, `apps/bff-web/src/graphql/**`, `apps/bff-web/src/app.test.ts` | `registerGuest`, `listTeam`, `createTeamMember`, `setTeamMemberActive`, `createVenue` + GraphQL surface + tests |
| **F1/F2/F3 UI** | `apps/mfe-loyalty/**`, `apps/web-shell/src/components/LoginScreen.tsx`, `apps/web-shell/src/lib/auth.ts`, `apps/web-shell/src/App.tsx` | sign-up screen/link, team + venue admin console |
| **F5 native** | `apps/mobile-capacitor/**`, `apps/web-shell/src/lib/step-up.ts`, `apps/web-shell/src/lib/resume.ts`, `apps/web-shell/src/main.tsx`, `apps/web-shell/src/components/AccountSheet.tsx` | Android BiometricPrompt plugin, WebAuthn fallback, resume invalidation, connection test |
| **Manager** | `scripts/db/seed.ts`, docs, e2e | property-admin seed, E2E checks, checklist rewrite, gates |

---

## 2. Contracts

### 2.1 GraphQL additions (`bff-web`)

```graphql
scalar DateTime

type TeamMember {
  id: ID!
  email: String!
  displayName: String!
  role: AccountRole!
  propertyId: ID
  status: AccountStatus!
  createdAt: DateTime!
}

enum AccountStatus { ACTIVE SUSPENDED DELETED }

type Query {
  team(propertyId: ID): [TeamMember!]!        # GROUP_ADMIN: all; PROPERTY_ADMIN: own property
}

type Mutation {
  signUp(email: String!, password: String!, displayName: String!): Account!
  createTeamMember(
    email: String!, password: String!, displayName: String!,
    role: AccountRole!, propertyId: ID
  ): TeamMember!
  setTeamMemberActive(accountId: ID!, active: Boolean!): TeamMember!
  createVenue(
    propertyId: ID!, title: String!, kind: VenueKind!,
    startsAt: DateTime!, capacity: Int!, priceCents: Int!
  ): Show!
}
```

**Policy (enforced in the resolver, tested):**

- `signUp` always creates `GUEST` in the demo group, hashes the password, creates an empty
  wallet, writes `account.created` in the same transaction, and sets the session cookie.
- `createTeamMember`: `GROUP_ADMIN` may create `STAFF`/`PROPERTY_ADMIN` at any property in the
  group; `PROPERTY_ADMIN` may create `STAFF` **only** at its own property. `GUEST`/`GROUP_ADMIN`
  are never creatable through this mutation. A property is required for both staff roles.
- `setTeamMemberActive`: same scope rules; cannot deactivate yourself or a `GROUP_ADMIN`.
- `createVenue`: `GROUP_ADMIN` or `PROPERTY_ADMIN` for its own property. `remaining = capacity`,
  slug generated from the title with a short suffix, outbox `show.created` (`aggregateType: show`).
- Errors use the existing stable codes (`invalid_state`, `forbidden`, `unauthorized`).

### 2.2 Native contract

```ts
window.HeimdallNative = {
  scanQr(): Promise<string | null>;
  authenticate(reason: string): Promise<{ ok: boolean; method: string; reason?: string }>;
  getApiBase(): string | null;
  version: string;
}
```

- Java plugin `BiometricBridge` (`androidx.biometric.BiometricPrompt`, device-credential
  fallback) registered from `MainActivity`; `assemble-www` continues to inject the plain-JS
  bridge, which now exposes `authenticate`.
- Web fallback: WebAuthn platform authenticator; if neither exists, step-up returns
  `{ ok: false, method: "unsupported" }` and the caller shows an honest note, never a fake prompt.
- Resume: the injected bridge dispatches `heimdall:resume`; the shell invalidates every query
  and nudges the SSE hook.
- Connection: Account sheet gains an “API base” field (native only) with a **Test connection**
  button; the value is stored under `heimdall.apiBase` and used only for the health probe until
  a same-origin deployment is configured.

---

## 3. Verification (after each lane, by Hydrogen or the manager)

| Gate | Command | Proves |
| --- | --- | --- |
| V1 backend unit | `pnpm --filter @resort/core test && pnpm --filter @resort/bff-web test` | signup/team/venue rules, escalation & IDOR |
| V2 API E2E | `pnpm smoke:features` | signup → login → create staff → login staff → create venue → book it |
| V3 UI E2E | `pnpm smoke:ui` + new checks | signup screen, admin console, new venue visible |
| V4 native | `pnpm --filter @resort/mobile test && pnpm --filter @resort/mobile typecheck` + emulator | biometric prompt, camera scan, resume refresh |
| V5 whole | `pnpm typecheck && pnpm lint && pnpm test && pnpm build` | no regression |

A verification agent must answer explicitly: *which checklist claim is now false, and what command
proves it?* If it cannot, the lane is not done.

---

## 4. Checklist rewrite

`docs/DEMO-CHECKLIST.md` is updated in the same commit:

- sign-up path added under “Guest”;
- “Team” and “Venues” sections under “Admin”;
- real-QR wording (no “decorative matrix”);
- native section: camera, biometric step-up, resume, connection test;
- four demo logins (guest, staff, property admin, group admin).


---

## 5. Result (2026-12-12 19:15 IST)

| Feature | Status | Proof |
| --- | --- | --- |
| F1 public sign-up | ✅ | 50 core tests, 29 bff tests, `smoke:features` sign-up rows, UI E2E + Android emulator signup |
| F2 team management | ✅ | `smoke:features` (scope, escalation, suspend), `smoke:admin` (real form), Manage sheet on web + emulator |
| F3 venue creation | ✅ | `smoke:features` + `smoke:admin` (real form), venue visible in Book; emulator Manage → Venues |
| F4 property-admin seed | ✅ | `padmin@demo.resort` logs in; scoped team/venue/occupancy verified |
| F5 native biometric + resume | ✅ | `BiometricBridge` prompt shown on Android 17; cancel blocks the write with a notice inside the sheet; `stepUp` gates limit saves + perk redemption; resume refreshes queries |
| F7 admin editing | ✅ | team edit/password reset, profile edit, self password change, venue edit/delete, expired-pass preview |
| F8 stored value | ✅ | `topUp` writes cash + `wallet_topups` + outbox; blocked at the group-wide cap; idempotent replay |
| F6 live APK | ✅ | bridge served by the shell and injected into `www`; native camera opens, captures and jsQR-decodes; Connection probe reports the real status |
| QR pass (R5) | ✅ | 18 unit + 15 HTTP E2E, real QR rendered in the APK |

Commands: `pnpm typecheck && pnpm lint && pnpm test && pnpm build` (all green),
`pnpm test:pass` 18, `pnpm smoke:pass` 16, `pnpm smoke:features` 28, `pnpm smoke:admin` 9,
`pnpm smoke:ui` 25, `pnpm smoke:api` 11, `pnpm screens` (web), Android emulator walkthrough.

Still not built (honest): email-based forgot-password (no mail delivery), team hard-delete,
push, card payments, multi-currency, earn-rate editor.

Verification: `pnpm test` 163, `test:pass` 18, `smoke:pass` 16, `smoke:features` 28,
`smoke:admin` 9, `smoke:ui` 27, `smoke:api` 11, `pnpm screens`, Android 17 emulator walkthrough.
