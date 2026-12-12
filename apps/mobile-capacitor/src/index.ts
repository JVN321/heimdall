/** Native-only capabilities. Web falls back to WebAuthn + getUserMedia (P6). */
export const NATIVE_FEATURES = {
  biometricStepUp: true,
  cameraQr: true,
  offlinePassStorage: true,
} as const;

export const APP_ID = "com.resort.rewards";
