import type { CapacitorConfig } from "@capacitor/cli";

/**
 * The Android wrapper consumes the built web-shell output (P6). `prepare:www`
 * assembles `www/` from `../web-shell/dist` plus the three federated remotes,
 * so the app loads the same bundles the browser does — no second UI codebase.
 */
const devServerUrl = process.env.CAP_SERVER_URL;

const config: CapacitorConfig = {
  appId: "com.resort.rewards",
  appName: "Heimdall",
  webDir: "www",
  android: {
    allowMixedContent: false,
  },
  /**
   * Emulator/dev testing only: `CAP_SERVER_URL=http://localhost:3000` makes the
   * WebView load the live shell (pair with `adb reverse tcp:3000 tcp:3000` and
   * the same for 3001-3003). Unset for the bundled, offline-capable APK.
   */
  ...(devServerUrl
    ? {
        server: {
          url: devServerUrl,
          cleartext: true,
        },
      }
    : {}),
};

export default config;
