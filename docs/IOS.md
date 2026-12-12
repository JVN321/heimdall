# iOS target — as generated, not as compiled

> **Status (2026-12-13, IST):** generated and config-typechecked on Linux, **never compiled and
> never launched**. `cap add ios` and `cap sync ios` both succeeded; `xcodebuild`, the simulator
> and signing could not run because this host is Linux and has no Xcode. Treat every runtime
> claim below as a step list for a Mac, not as a verified result.

The target is the same shell the browser and the APK load: `prepare:www` assembles `www/` from
`apps/web-shell/dist` plus the three federated remotes, and Capacitor copies that directory into
the Xcode project. There is no second UI codebase and no iOS-specific screen.

## What exists

| Path | State | Committed? |
| --- | --- | --- |
| `apps/mobile-capacitor/ios/App/App.xcodeproj` | generated Xcode project, product `App`, bundle id `com.resort.rewards`, display name **Heimdall** | yes |
| `apps/mobile-capacitor/ios/App/App/` | SwiftUI `@main` app, `Info.plist`, launch storyboard, asset catalogs | yes |
| `apps/mobile-capacitor/ios/App/CapApp-SPM/Package.swift` | SPM manifest Capacitor writes for the installed plugins | yes |
| `apps/mobile-capacitor/ios/App/App/public/` | copied `www/` bundle | no — `ios/.gitignore` |
| `apps/mobile-capacitor/ios/App/App/capacitor.config.json` | generated config mirror | no |
| `apps/mobile-capacitor/ios/App/CapApp-SPM/symlinks/` | `capacitor-ios` link into `node_modules` | no — added to the SPM `.gitignore` |
| `apps/mobile-capacitor/ios/App/build/` | `xcodebuild` derived data | no |

Versions: `@capacitor/ios@9.2.0` added to `dependencies`; CLI `9.2.0`; core `9.2.0`; plugins
`@capacitor/app@9.0.2`, `@capacitor/camera@9.0.1`, `@capacitor/preferences@9.0.2` — the same set
the Android target uses. Deployment target is **iOS 16.0** (`Package.swift` `platforms:
[.iOS(.v16)]` and `IPHONEOS_DEPLOYMENT_TARGET = 16.0`).

## Prerequisites (macOS only)

1. macOS 14 or newer and **Xcode 16 or newer** (iOS 16 deployment target plus current SDKs).
2. `sudo xcode-select -s /Applications/Xcode.app` and `sudo xcodebuild -license accept`.
3. Node 26 / pnpm 12.26 (repo `packageManager`), then `pnpm install` at the repo root.
4. **CocoaPods is not required.** Capacitor 9 generates a Swift Package Manager project:
   `ios/App/CapApp-SPM/Package.swift` points at `node_modules` and `cap sync ios` rewrites it.
   A `Podfile`/`App.xcworkspace` does not exist and `pod install` is not part of this workflow.
   CocoaPods only comes back if a future plugin ships a `.podspec` instead of a `Package.swift`
   (`cap sync` would then print a CocoaPods step).
5. No Apple Developer account is needed for the simulator. A physical device needs a signing
   team (a free Apple ID is enough) and a bundle id you own — `com.resort.rewards` is the demo id.

## Build and run

```bash
# 0. The wrapper consumes built web artifacts, not the dev servers
pnpm --filter @resort/web-shell build && pnpm --filter "./apps/mfe-*" build

# 1. Sync the built web bundle into the Xcode project (works on Linux too)
pnpm --filter @resort/mobile cap:sync:ios

# 2. Open the project (there is no .xcworkspace with SPM)
open apps/mobile-capacitor/ios/App/App.xcodeproj

# 3. Xcode: scheme "App" -> destination "iPhone 14" (390x844) -> Run (Cmd+R)
```

`build:ios` is the command-line equivalent and **must run on macOS**:

```bash
pnpm --filter @resort/mobile build:ios
# guard -> prepare:www -> cap sync ios -> xcodebuild -project ios/App/App.xcodeproj \
#   -scheme App -configuration Debug -sdk iphonesimulator \
#   -destination "generic/platform=iOS Simulator" -derivedDataPath ios/App/build \
#   CODE_SIGNING_ALLOWED=NO build
```

On this Linux host the same command exits 1 before touching the project:

```text
[ios-build] iOS builds require macOS (this host is linux).
The Xcode project is already generated and typechecked; build it on a Mac with:
  pnpm --filter @resort/mobile cap:sync:ios
  open apps/mobile-capacitor/ios/App/App.xcodeproj
```

Xcode generates the `App` scheme the first time the project is opened; `build:ios` checks for it
and tells you to open Xcode instead of failing with `xcodebuild`'s opaque "scheme not found".
The simulator `.app` lands in `ios/App/build/Build/Products/Debug-iphonesimulator`.

Signing (device only): select the `App` target → *Signing & Capabilities* → your Team, enable
*Automatically manage signing*, and pick a unique bundle identifier if the portal already owns
`com.resort.rewards`. Keep the id in `capacitor.config.ts` in sync when you change it, otherwise
the web layer and the Xcode target disagree.

## Backend base

The app in a browser is same-origin and needs no base. The bundled app is not: the WebView origin
is `capacitor://localhost` (iOS default `server.iosScheme`) and the API lives on another origin,
so the shell uses an absolute base plus `Authorization: Bearer` instead of the cookie.

| Target | Base to set | How |
| --- | --- | --- |
| iOS Simulator, bundled | `http://127.0.0.1:4001` | Account → Connection → **BFF origin** (persisted) |
| Physical iPhone, bundled | `http://<mac-lan-ip>:4001` | same field, e.g. `ipconfig getifaddr en0` |
| Live reload (simulator) | none — same-origin dev proxy | `CAP_SERVER_URL=http://localhost:3000` before `cap:sync:ios` |

The SSE base is derived automatically (`4001` → `4010`), so setting `…:4001` also points the
live-events stream at `…:4010`. Ports are the ones in `ARCHITECTURE.md` (bff-web `4001`, SSE
`4010`); if your `.env` moves them, set the base to match.

**Known cross-lane gap:** `packages/ui/src/runtime.ts` falls back to `http://10.0.2.2:4001` for
every bundled native WebView. That address is the Android emulator's host alias and is
unreachable from iOS, so the first iOS run must set the base once in Account → Connection. A
platform-aware default (`Capacitor.getPlatform() === "ios"` → `http://127.0.0.1:4001`) belongs to
the `packages/ui` owner, not this lane.

Plain-HTTP local backends work because `Info.plist` sets
`NSAppTransportSecurity → NSAllowsLocalNetworking = true` (no `NSAllowsArbitraryLoads`).
`bff-web` reflects the request origin in CORS, so `capacitor://localhost` is accepted and the
bearer transport works as it does from the APK. A device also triggers the iOS **Local Network**
permission prompt, which is why `NSLocalNetworkUsageDescription` is present.

Live reload is simulator-only in practice: `CAP_SERVER_URL=http://localhost:3000` makes the
WebView load the Rspack dev server, whose proxy already serves `/graphql` and `/events`
same-origin, so no connection-panel base is needed. A device would need the Mac's LAN address in
`CAP_SERVER_URL`; `NSAllowsLocalNetworking` already permits that cleartext local origin.

## Safe areas

Already in the shared web layer, so iOS inherits it:

- `apps/web-shell/index.html` sets
  `viewport-fit=cover` on the viewport meta tag.
- `apps/web-shell/src/shell/theme.ts` pads the app bar with `env(safe-area-inset-top)`, lifts the
  fixed tab bar by `calc(10px + env(safe-area-inset-bottom))`, and reserves the same inset in
  `.hd-shell-main` and the compact login.
- `apps/web-shell/src/components/LiveActivity.tsx` offsets the toast by the bottom inset.
- `packages/ui/src/tokens.ts` pads centred dialogs by both insets and caps their height with
  `calc(100dvh - 36px - env(safe-area-inset-top) - env(safe-area-inset-bottom))`.

What the native side does, and why:

- `capacitor.config.ts` sets `ios.contentInset: "never"` explicitly. Capacitor's default is
  already `.never`; leaving it explicit documents that the **web layer owns insets** and avoids a
  second UIKit inset that would double-pad the notch and home indicator.
- The generated `ios/App/App/App.swift` renders `CapacitorView().ignoresSafeArea()`, so the
  WKWebView really is full-bleed and `env(safe-area-inset-*)` is non-zero inside it.
- `Info.plist` locks the **iPhone** to portrait. The shell only reads the top/bottom insets, so
  landscape would slide content under the side notch; iPad keeps all four orientations where
  there is no notch.

Still unverified, because nothing ran on a simulator: notch/home-indicator spacing at 390×844,
the keyboard covering a focused input, and the status-bar glyph colour. The target does not
install `@capacitor/status-bar`, so the status bar follows the **system** appearance — on a
light-mode device the glyphs are dark and can disappear against the obsidian page. Either test
with the device in dark mode or add `@capacitor/status-bar` in a later dependency-approved task.

## Native permissions

`Info.plist` carries only what the installed plugins need, with production copy:

- `NSCameraUsageDescription` — Desk QR capture (`@capacitor/camera`).
- `NSPhotoLibraryUsageDescription` / `NSPhotoLibraryAddUsageDescription` — still-photo fallback
  and explicit save from the camera plugin.
- `NSLocalNetworkUsageDescription` — reaching a resort BFF on the LAN.
- `NSAppTransportSecurity → NSAllowsLocalNetworking` — local HTTP only; global cleartext
  (`NSAllowsArbitraryLoads`) stays disabled.

## Not run on this Linux host

| Step | Why it could not run |
| --- | --- |
| `xcodebuild` / `build:ios` | no Xcode, no macOS toolchain |
| Simulator launch (`xcrun simctl`) | no CoreSimulator |
| Signing / provisioning | no Keychain, no Apple team |
| `pod install` | not applicable: Capacitor 9 uses SPM |
| Safari Web Inspector | no simulator to attach to |

`cap add ios` **did** generate the project and `cap sync ios` **did** copy the web bundle — the
honest gap is compile + run, not generation.

## Regeneration and upgrades

- `ios/` already exists, so `cap add ios` will refuse to re-add it. Use
  `pnpm --filter @resort/mobile cap:sync:ios` after every web build, plugin change or
  `capacitor.config.ts` edit.
- `cap sync ios` rewrites `ios/App/App/capacitor.config.json` and
  `ios/App/CapApp-SPM/Package.swift`; commit the `Package.swift` change when plugins change.
- Native edits in `Info.plist`, asset catalogs and Swift files live in the tracked project and
  survive sync. `ios/App/App/public/` is disposable.
- If the project must be recreated: delete `ios/`, run `cap add ios`, re-apply the `Info.plist`
  additions above (ATS, usage strings, portrait lock), then `cap:sync:ios`.
- The app icon and splash are still Capacitor's defaults; replace
  `ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png` (1024×1024, no alpha) and the
  `Splash` set when brand art is final.

## Related docs

- `docs/18-UI-IOS-INDIA-LEGACY-PLAN.md` §4 U5 — this lane's checklist.
- `ARCHITECTURE.md` §5 ports, §8.9 runtime transport.
- `docs/IOS.md` is the only iOS runbook; Android stays in `apps/mobile-capacitor/android`.
