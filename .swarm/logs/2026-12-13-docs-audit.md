# L-DOCS-QA — docs audit (2026-12-13 IST)

Read-only lane. Nothing outside this log was edited. Scope: AGENTS.md, README.md, RUNBOOK.md,
ARCHITECTURE.md §8, docs/16, docs/17, docs/adr/0002, DEMO-CHECKLIST, RUBRIC-COVERAGE, PROGRESS,
docs/screens, .swarm/logs. Method: read + `grep -rn` + pixel-sample of `docs/screens/*.png`
(no blue/Bauhaus captures). **Caveat:** the manager was editing AGENTS/README/RUNBOOK/docs/17/
DEMO-CHECKLIST while this audit ran (working tree dirty, 43 files). Evidence is the tree as seen
at 02:10–02:20 IST; items already fixed mid-audit are marked `FIXED DURING AUDIT`.

## Checks

| # | Check | Verdict | Evidence |
| --- | --- | --- | --- |
| 1 | AGENTS.md viewport rule | **PASS** | `AGENTS.md:126` "**Viewport-filling layout:** … never leave unexplained dead space. On a 390×844 phone the primary view … must fit above the fold without scrolling" |
| 1 | AGENTS.md centred-modal rule | **PASS** | `AGENTS.md:127` "**Overlays are centered modals:** … open as centered frosted-glass modals on phone and desktop. Do not dock them to the bottom edge." |
| 1 | AGENTS.md shadcn-first rule | **PASS** | `AGENTS.md:128` "**shadcn primitives first:** Build UI from `packages/ui` (`Button`, `Card`, … `Dialog`/`Sheet` …) before reaching for a bespoke control." |
| 1 | AGENTS.md background-restraint rule | **PASS** | `AGENTS.md:129` "**Background restraint:** … grain subtle (≤0.02) and slow; no grid, dot or wave meshes competing with content." (code default `0.018`: `GrainientPattern.tsx:182`) |
| 1 | AGENTS.md commands list | **PASS** | `verify:wiring (19 checks)` and `verify:mobile (28 checks)` both present (`FIXED DURING AUDIT`) |
| 2 | README quick start | **PASS** | `README.md:62–79` install → docker → reset/seed → cdc → 7 processes; ports table `102–109` |
| 2 | README demo accounts, all 9 | **PASS** | `README.md:38–41` guest, vip, 3× staff, 3× padmin, admin. All 9 match `apps/web-shell/src/lib/auth.ts:181–233` |
| 2 | README notes the quick-access dropdown | **NIT** | No mention of the grouped **Quick access** `<Select>` (`LoginScreen.tsx:376–410`) anywhere in README |
| 2 | README design links | **NIT** | `README.md:82` links ADR-0002 + docs/17 (good) but not docs/16; `README.md:154` calls docs/16 "historical … design system" while `docs/16:3` says "**Status:** normative" — contract vs historical conflict |
| 2 | README verify commands | **PASS** | `README.md:96` "verify:wiring … (19 checks)", `README.md:97` verify:mobile (`FIXED DURING AUDIT`); `README.md:34` still spells it `verify-wiring` (cosmetic) |
| 2 | README screens description | **NIT** | `README.md:160` "phone/desktop captures, Noir and Ivory" — light theme is now "alabaster" (`tokens.ts:10`) and only Home has a light capture |
| 3 | RUNBOOK demo accounts | **PASS** | `RUNBOOK.md:48–56` 4 core + 5 "also seeded" = 9 |
| 3 | RUNBOOK email addresses copy-pasteable | **NIT** | `RUNBOOK.md:55–56` `staff.riverbend@` / `padmin.summit@` lack `.demo.resort` |
| 3 | RUNBOOK `verify:mobile` | **NIT** | Present only in §8 "Useful commands" (`RUNBOOK.md:242`); missing from the §4 UI-tests table (`RUNBOOK.md:103–112`) and from "Everything at once" (`128–133`, which claims test:all is everything; `scripts/test-all.sh` runs neither verify script) |
| 3 | RUNBOOK Android bundled transport | **PASS** | `RUNBOOK.md:179–192` bundled APK, `10.0.2.2:4001`, bearer, Apply & reload, probe |
| 3 | RUNBOOK HTTP scheme / network security config | **NIT** | No mention of `androidScheme:"http"` (`capacitor.config.ts:53`), `@xml/network_security_config` (`AndroidManifest.xml:4`), `usesCleartextTraffic` (`AndroidManifest.xml:10`) or `res/xml/network_security_config.xml:4`; no cleartext troubleshooting row (`RUNBOOK.md:156–169`) |
| 3 | RUNBOOK stale "bottom sheet" | **NIT** | No literal "bottom sheet"; `RUNBOOK.md:68` still says "the sheet itemises" for the now-centred booking modal. Also `RUNBOOK.md:215` "light login poster" is stale (login is dark obsidian; `docs/screens/login-dark-390.png`) |
| 3 | RUNBOOK screenshot reference | **NIT** | `RUNBOOK.md:220` points at `docs/screens/desk-checkin-android.png` — file **does not exist** (same ref in `PROGRESS.md:136`, `LOGBOOK.md:582`); nearest is `staff-desk-dark-390.png` |
| 4 | ARCHITECTURE seek/shader + shadcn | **NIT** | `ARCHITECTURE.md:255` and `§8.8:718–726` accurate (12 primitives confirmed in `packages/ui/src/components/ui/`); background row `:720` omits grain amount/speed (`0.018`, slow) |
| 4 | ARCHITECTURE role scoping | **PASS** | `ARCHITECTURE.md:250`, `:723` match shipped nav (Guest Home/Wallet/Book/Limits; Staff Desk/Events; PA Dashboard/Team/Events/Logs; GA Overview/Properties/Team/Logs) |
| 4 | ARCHITECTURE transport | **NIT** | §8.9 table `:731–736` correct for base/auth/SSE but omits the HTTP scheme + cleartext config that make the emulator base work; `:740` cites only `verify-wiring.mjs` (no `verify-mobile.mjs`) |
| 4 | ARCHITECTURE no stale bottom-sheet claim | **PASS** | No "bottom sheet" in ARCHITECTURE; `Sheet` appears only as a primitive name at `:719` and is `Dialog placement="center"` (`packages/ui/src/Sheet.tsx:34–40`) |
| 4 | ARCHITECTURE §8.8/8.9 as-built | **NIT** | `:713` lists only 5 demo users (misses riverbend/summit staff+padmin); `:724` says "White/orange frosted glass" (surfaces are dark obsidian, `tokens.ts:1–5`); `:727` files docs/16 as historical |
| 5 | docs/16 current design | **FAIL (stale normative doc)** | §2 palette gold `#C9A86A` / `ink900 #F4EFE6` / `paper0 #08080B` (`docs/16:30–40`) vs shipped `#F97316` / `#FFFFFF` / `#120F17` (`tokens.ts:20–34`); §5 "Sheet: … 24 px top radius" (`:79`) vs centred Dialog; §7 primitive list (`:98`) misses `components/ui/` and the Sheet→Dialog change; **absent:** grain ≤0.02, login centring, quick-access dropdown, 9 accounts, centred-modal rule |
| 5 | docs/17 current checklist | **PASS (2 nits)** | Orange/Grainient `:12`, palette `:13`, shadcn `:15`, 9-account dropdown `:16`, phone-fit + centred modals `:18` — all current. NIT: background row `:12` omits grain `0.018`; header still "Updated: 2026-12-12" (`:3`) after 12-13 edits |
| 6 | `Bauhaus` only historical | **PASS** | Matches only in `docs/12`, `docs/13`, `docs/15`, `docs/16`, `docs/10:196`, `LOGBOOK:531`, `README:155`, `PROGRESS:183`, `.swarm/plans/*` — all framed as superseded/history |
| 6 | "bottom sheet" in current docs | **NIT** | `docs/DEMO-CHECKLIST.md:292` and `:355` ("Expected: bottom sheet …"); implementation is `Dialog placement="center"` (no `placement="bottom"` call exists in `apps/` or `packages/`) |
| 6 | stale "Use this server" copy | **NIT** | `docs/DEMO-CHECKLIST.md:42, 688, 717`; UI button is **Apply & reload** (`AccountSheet.tsx:135`); string exists nowhere in app code (only these docs + historical `LOGBOOK:655`) |
| 6 | stale "Judge demo tools" | **NIT** | `docs/DEMO-CHECKLIST.md:361`; limits panel now renders **Spend simulator** (`mfe-limits/src/Widget.tsx:283`) and a real top-up panel; `grep "Judge demo"` finds no app code |
| 6 | "light is the default" copy | **PASS** | None in current docs (only historical `docs/12:54`); default is dark (`packages/ui/src/theme.tsx:21–22`). NIT: "Ivory" used in `DEMO-CHECKLIST:98,149,205`, `PROGRESS:156`, `README:160` vs shipped "alabaster" (`tokens.ts:10`) |
| 6 | demo password mentions | **PASS** | `demo1234` everywhere (`README:38`, `RUNBOOK:46`, `ARCHITECTURE:713`, `PROGRESS:92`, `DEMO-CHECKLIST:102,112`) and matches `scripts/db/seed.ts:92` |
| 6 | other stale counts | **NIT** | `RUBRIC-COVERAGE.md:46` "four quick-access accounts"; `:108,135,183` "14/14" wiring + "all 4 roles"; `PROGRESS.md:30` "Champagne-glass system"; `PROGRESS.md:137` "light and dark" captures; `docs/15:3` "Status: in progress" |
| 7 | docs/screens current login/signup/home/dashboard/desk/group | **PASS** | 25 PNGs, all regenerated 2026-12-13 01:25–01:26: `login-dark-390`, `signup-dark-390`, `home-dark-390/1440`, `padmin-dashboard-dark-390`, `staff-desk-dark-390`, `group-overview-dark-390/1440`, `account-profile-390` |
| 7 | stale Bauhaus/blue captures | **PASS** | Pixel sample: all captures warm/dark, `blue%≈0` on every file; no old-palette image present |
| 7 | stale screenshot names/coverage | **NIT** | `limits-sheet-390.png` name outdated (content is the centred adjust-limit modal, `scripts/screens.mjs:309`); light coverage is `home-light-390` only, so README/PROGRESS "light and dark" overstates |
| 8 | `.swarm/logs/2026-12-13-run.md` | **PASS** | Exists, 28 lines; names 4 lane logs (`run.md:16–20`): `2026-12-13-mobile-browser.md`, `2026-12-13-backend-roles.md`, `2026-12-13-docs-audit.md`, `2026-12-13-android.md` |
| 8 | lane logs present | **NIT** | Only `run.md` exists; the 4 named lane logs are pending (this file creates the docs-audit one) |

## Exact one-line fixes (manager)

1. `README.md:154` — replace the docs/15+16 row with: `| \`docs/16-LUXURY-NOIR-DESIGN.md\` · \`docs/15-LUXURY-NOIR-REDESIGN.md\` | design contract (palette refreshed) · historical Noir checklist |` — only after fix 10 lands; otherwise keep "historical" in both docs and stop calling docs/16 the contract.
2. `README.md:160` — `| \`docs/screens/\` | obsidian captures: login/signup/home/book/limits/wallet/desk/dashboard/group (light: Home only) |`
3. `README.md:41` — append: `The login screen's **Quick access** dropdown signs in any of the nine accounts, grouped by Guest / Staff / Property admins / Group.`
4. `README.md:97` — `pnpm verify:mobile # 390×844 centring, fit, 9-role quick access, centred modals (28 checks)`
5. `README.md:34` — `verify:wiring` (colon form) to match the script name used everywhere else.
6. `RUNBOOK.md:112` — append a row: `| Mobile viewport | 390×844 sign-in/sign-up centring + fit, 9-role quick access, centred account modal, no horizontal overflow | \`pnpm verify:mobile\` (needs stack) |`
7. `RUNBOOK.md:131` — `pnpm test:all && pnpm verify:mobile && pnpm verify:wiring   # test-all.sh does not run the verify scripts`
8. `RUNBOOK.md:55–56` — full addresses: `staff.riverbend@demo.resort` / `staff.summit@demo.resort`, `padmin.riverbend@demo.resort` / `padmin.summit@demo.resort`.
9. `RUNBOOK.md:68` — `… → the centred modal itemises base + tier + boost + threshold before **Book seats**.`
10. `RUNBOOK.md:215` — `**Verified in emulator (redesign, 2026-12-12):** dark obsidian login, guest Home 12,400/GOLD,` (drop "light login poster").
11. `RUNBOOK.md:220` — replace `docs/screens/desk-checkin-android.png` with `docs/screens/staff-desk-dark-390.png` (or commit the missing Android capture; `PROGRESS.md:136` and `LOGBOOK.md:582` need the same swap).
12. `RUNBOOK.md:169` — append a row: `| APK: net::ERR_CLEARTEXT_NOT_PERMITTED / mixed content | HTTP is enabled by \`androidScheme:"http"\` (\`capacitor.config.ts:53\`), \`android:usesCleartextTraffic\` and \`@xml/network_security_config\` (\`AndroidManifest.xml:4,10\`); rebuild the APK after changing any of them |`
13. `ARCHITECTURE.md:713` — `Demo users (password \`demo1234\`): \`guest@demo.resort\`, \`vip@demo.resort\`, \`staff@demo.resort\`/\`staff.riverbend@demo.resort\`/\`staff.summit@demo.resort\`, \`padmin@demo.resort\`/\`padmin.riverbend@demo.resort\`/\`padmin.summit@demo.resort\`, \`admin@demo.resort\`.`
14. `ARCHITECTURE.md:720` — append: `; grain clamped to \`0.018\`, slow, low-amplitude`.
15. `ARCHITECTURE.md:724` — `| MFE surfaces | \`apps/mfe-*/\` | Dark obsidian surfaces, white text, orange accents + shadcn/ui across \`Wallet\`, \`Book\` (incl. \`STAFF\` Desk QR + Events), and \`Limits\` |`
16. `ARCHITECTURE.md:727` — drop `docs/16-LUXURY-NOIR-DESIGN.md` from "(historical specs: …)" once fix 19 lands; keep docs/12 + docs/15.
17. `ARCHITECTURE.md:736` — add a row: `| APK cleartext | \`androidScheme:"http"\` + \`network_security_config.xml\` + \`usesCleartextTraffic\` (\`AndroidManifest.xml:4,10\`) | required for the emulator \`http://10.0.2.2:4001\` base |`
18. `ARCHITECTURE.md:740` — append: `\`scripts/verify-mobile.mjs\` proves 390×844 centring, 9-role quick access and the centred account modal.`
19. `docs/16:30–40` — replace the palette table with the shipped tokens: `paper0 #120F17`, `paper1 #1A1526`, `paper2 rgba(18,15,24,.62)`, `ink900 #FFFFFF`, `ink600 #EFEBF5`, `ink400 #B6AFC4`, accent `#F97316`, `goldBright #FED7AA`, line `rgba(249,115,22,.35)`, red `#F87171`, green `#4ADE80`, blue `#60A5FA` (`packages/ui/src/tokens.ts:19–46`).
20. `docs/16:79` — `- **Modal**: scrim \`--hd-scrim\` + 10 px blur, centred frosted glass, 18 px radius (phone and desktop; never docked to the bottom edge).`
21. `docs/16:98` — `- Primitives: \`packages/ui/src/components/ui/*\` (shadcn) + legacy \`Button/Card/ProgressBar/Segmented/BrandMark\`; \`Sheet\` is a centred \`Dialog\` wrapper.`
22. `docs/16:5` — add `Grain is WebGL2, clamped to 0.018 and slow; login/sign-up centre vertically at 390×844; quick access exposes 9 seeded accounts.`
23. `docs/17:3` — `> **Status:** complete. **Updated:** 2026-12-13 IST.`
24. `docs/17:12` — append `; grain 0.018, slow`.
25. `docs/DEMO-CHECKLIST.md:42` — `| Server override (Apply & reload + probe) | Account sheet, APK only | device |`
26. `docs/DEMO-CHECKLIST.md:292` — `Expected: centred modal with title, kind/time, "$120.00 per seat · 37 left", seat stepper,`
27. `docs/DEMO-CHECKLIST.md:355` — `Expected: centred modal with **Your group-wide limits**, Daily cap (USD), Session limit`
28. `docs/DEMO-CHECKLIST.md:361` — `- [ ] **B7.5** Open **Spend simulator → Wallet top-up** (before crossing the cap).`
29. `docs/DEMO-CHECKLIST.md:688, 717` — "Use this server" → "**Apply & reload**".
30. `docs/RUBRIC-COVERAGE.md:46` — `… bearer \`loginWithToken\`, nine quick-access accounts, demo password \`demo1234\` |`
31. `docs/RUBRIC-COVERAGE.md:108, 135, 183` — `14/14` → `19/19`; `:183` "bearer for all 4 roles" → "bearer for all 9 demo accounts".
32. `PROGRESS.md:30` — `dark-first Grainient obsidian + orange system, all shell + MFE screens re-skinned`.
33. `PROGRESS.md:137` — `… desktop (1440×900) and light Home are in \`docs/screens/\`.` (matches what exists).
34. `PROGRESS.md:156` — "Ivory" → "alabaster" (match `tokens.ts:10`).
35. `docs/15:3` — `> **Status:** complete (historical).`
36. `scripts/screens.mjs:309` + file — rename `limits-sheet-390` → `limits-modal-390` (no doc references the old name).

## Lane log status

`.swarm/logs/2026-12-13-run.md` expects four lane logs; at audit time only `run.md` existed.
Still to land: `2026-12-13-mobile-browser.md`, `2026-12-13-backend-roles.md`, `2026-12-13-android.md`.
