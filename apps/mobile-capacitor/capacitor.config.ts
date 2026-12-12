import type { CapacitorConfig } from "@capacitor/cli";

/**
 * The Android wrapper consumes the built web-shell output (P6). Web assets are
 * copied from ../../apps/web-shell/dist, so the MFEs are the same bundles the
 * browser loads — no second UI codebase.
 */
const config: CapacitorConfig = {
  appId: "com.resort.rewards",
  appName: "Resort Rewards",
  webDir: "../web-shell/dist",
  android: {
    allowMixedContent: false,
  },
};

export default config;
