/** Native-only capabilities. Web falls back to WebAuthn + getUserMedia (P6). */
export const NATIVE_FEATURES = {
  biometricStepUp: true,
  cameraQr: true,
  offlinePassStorage: true,
} as const;

export const APP_ID = "com.resort.rewards";

export {
  captureQrDataUrl,
  isNativeCameraAvailable,
  type QrCaptureOptions,
} from "./native/qr";
export {
  hasNativeBridge,
  installNativeBridge,
  NATIVE_BRIDGE_VERSION,
  type HeimdallNativeBridge,
} from "./native/bridge";
export {
  clearOfflinePasses,
  OFFLINE_PASSES_KEY,
  readOfflinePasses,
  removeOfflinePass,
  writeOfflinePasses,
  type OfflinePassRecord,
} from "./native/passes";
export {
  registerResumeSync,
  type ResumeSyncOptions,
  type UnregisterResumeSync,
} from "./native/lifecycle";
export {
  BIOMETRIC_BRIDGE_PLUGIN_NAME,
  hasNativeBiometricBridge,
  isPlatformBiometricAvailable,
  stepUpWithBiometrics,
  type BiometricMethod,
  type BiometricStepUpOptions,
  type BiometricStepUpResult,
} from "./native/biometric";
