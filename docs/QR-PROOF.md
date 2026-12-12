# QR proof — encode, decode & check-in

**Last run:** 2026-12-13 IST, against `http://localhost:4001` and the seeded demo.
**Verdict:** the QR pass works end-to-end on the web path, including replay, tamper and
cross-property rejection. The Android camera path is re-verified after the latest APK build.

## 1. Unit + decode proof — `pnpm test:pass` (18/18)

```
QR encoder (qrcode-generator)
  ✔ is a square matrix with a legal module count
  ✔ carries three finder patterns (top-left, top-right, bottom-left)
  ✔ changes with the payload
  ✔ round-trips through jsQR pixel data (scan path without a camera)

parsePassPayload
  ✔ accepts a signed hd1 token and keeps it intact
  ✔ accepts a link carrying ?pass= (QR printed on a ticket)
  ✔ accepts a link carrying only a reservation id
  ✔ accepts a bare reservation id (manual entry, legacy pass)
  ✔ rejects junk, truncated tokens and unrelated links
```

The `jsQR` case renders the generated matrix into RGBA pixels and decodes it back, so a broken
encoder, quiet zone or payload parser fails this suite before a camera is involved.

## 2. End-to-end proof — `pnpm smoke:pass` (16/16)

```
✔ guest + staff sessions established
✔ Palm Cove Goa property resolved — Palm Cove Goa
✔ at least one venue is bookable — Spice Route — Chef's Counter
✔ booking returns a reservation — f8ca3b9a-092b-4e22-b22d-5ea5db04c8e4
✔ reservation carries a signed hd1 pass — hd1:f8ca3b9a-092b-4…
✔ pass has a 24h expiry — 2026-12-13T20:57:48.000Z
✔ staff check-in credits the frozen quote — 825 pts
✔ reservation is now CHECKED_IN
✔ fresh check-in is not a replay
✔ replayed pass credits nothing
✔ replayed pass reports alreadyCheckedIn
✔ tampered pass is rejected with pass_invalid — pass_invalid
✔ tampered pass writes no points
✔ an expired signed token is rejected with pass_expired — pass_expired
✔ staff cannot check in another property's pass — forbidden
✔ cleanup cancels the tamper booking
```

## 3. What this proves / what it does not

| Claim | Evidence |
| --- | --- |
| The QR is a real model-2 symbol with finder patterns | encoder unit tests |
| A decoder can read the generated image | `jsQR` pixel round-trip |
| The payload is a signed, one-time `hd1:` token | smoke checks + token parser |
| Check-in credits exactly once and replay credits zero | smoke checks |
| Tampered/expired/cross-property passes are rejected | smoke checks |
| The camera UI opens and scans on Android | previous emulator run; re-verify after the current APK rebuild |
| A printed QR photographed by a physical phone | still manual; not claimed |

Screens: `docs/screens/passes-dark-390.png`, `docs/screens/staff-desk-dark-390.png`.
