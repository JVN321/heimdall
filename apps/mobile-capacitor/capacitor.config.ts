import type { CapacitorConfig } from "@capacitor/cli";

/**
 * The Android wrapper consumes the built web-shell output (P6). `prepare:www`
 * assembles `www/` from `../web-shell/dist` plus the three federated remotes,
 * so the app loads the same bundles the browser does — no second UI codebase.
 */
const config: CapacitorConfig = {
  appId: "com.resort.rewards",
  appName: "Resort Rewards",
  webDir: "www",
  android: {
    allowMixedContent: false,
  },
};

export default config;
