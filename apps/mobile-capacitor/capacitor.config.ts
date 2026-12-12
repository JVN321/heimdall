import type { CapacitorConfig } from "@capacitor/cli";

/**
 * The native wrappers (Android + iOS) consume the built web-shell output (P6).
 * `prepare:www` assembles `www/` from `../web-shell/dist` plus the three
 * federated remotes, so every target loads the same bundles the browser does —
 * no second UI codebase.
 *
 * Live mode (emulator/simulator/physical device hitting the dev server):
 *   CAP_SERVER_URL=http://localhost:3000        # wins when both are set
 *   HEIMDALL_APK_LIVE=1                         # defaults to http://10.0.2.2:3000
 *
 * `10.0.2.2` is the Android emulator's alias for the host machine; the iOS
 * simulator reaches the host at `http://localhost:3000` (see docs/IOS.md).
 * A physical device needs CAP_SERVER_URL with the host's LAN address. Unset
 * both for the bundled, offline-capable app (the in-app AccountSheet connection
 * panel can still point the health probe at a reachable /graphql).
 */
const capServerUrl = process.env.CAP_SERVER_URL;
const apkLive = process.env.HEIMDALL_APK_LIVE;
const devServerUrl =
  capServerUrl !== undefined && capServerUrl.length > 0
    ? capServerUrl
    : apkLive !== undefined && apkLive.length > 0
      ? "http://10.0.2.2:3000"
      : undefined;

const config: CapacitorConfig = {
  appId: "com.resort.rewards",
  appName: "Heimdall",
  webDir: "www",
  android: {
    /**
     * The bundled app can point at a dev BFF over `http://10.0.2.2:4001`
     * (emulator host) from the `https://localhost` WebView origin. Demo builds
     * allow that mixed content; a production build would terminate TLS instead.
     */
    allowMixedContent: true,
  },
  ios: {
    /**
     * Capacitor's iOS default is `.never`, stated explicitly because the shell
     * owns safe areas with `viewport-fit=cover` + `env(safe-area-inset-*)`.
     * Letting UIKit inset the scroll view as well would double-pad the notch
     * and home indicator. The generated `App.swift` also calls
     * `.ignoresSafeArea()` for the same reason; see docs/IOS.md §Safe areas.
     */
    contentInset: "never",
  },
  /**
   * Emulator/dev testing only: `CAP_SERVER_URL=http://localhost:3000` makes the
   * WebView load the live shell (pair with `adb reverse tcp:3000 tcp:3000` and
   * the same for 3001-3003). `HEIMDALL_APK_LIVE` is the zero-argument alias for
   * the emulator host. Unset for the bundled, offline-capable APK.
   */
  ...(devServerUrl !== undefined
    ? {
        server: {
          url: devServerUrl,
          cleartext: true,
        },
      }
    : {
        server: {
          androidScheme: "http",
          cleartext: true,
        },
      }),
};

export default config;
