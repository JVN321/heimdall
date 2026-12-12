import { App } from "@capacitor/app";
import { Capacitor, registerPlugin } from "@capacitor/core";

import { captureQrDataUrl, type QrCaptureOptions } from "./qr";

/**
 * The WebView bridge the shows remote scans through.
 *
 * The shell bundle is shared by browser and APK, so it must not import
 * Capacitor. Instead the wrapper installs one small global — and only on a
 * native platform, so a desktop browser never sees `window.HeimdallNative`.
 * `StaffCheckIn` probes it with `Reflect.get` and falls back to the live
 * detector or a still capture when it is absent.
 *
 * The plain-JS mirror of this file (`scripts/native-bridge.js`) is what
 * `assemble-www` injects into the APK. Keep the two in sync.
 */

export const NATIVE_BRIDGE_VERSION = "1.1.0";

/** Key the in-app “API base” connection override is stored under. */
export const API_BASE_STORAGE_KEY = "heimdall.apiBase";

/** DOM event the native bridge dispatches on foreground resume. */
export const NATIVE_RESUME_EVENT = "heimdall:resume";

export type NativeStepUpResult = {
  /** `true` only when the OS prompt actually succeeded. */
  ok: boolean;
  /** `biometric | cancelled | unavailable | failed` from the native plugin. */
  method: string;
  reason?: string;
};

export type HeimdallNativeBridge = {
  /** Opens the native camera; resolves a data URL or `null` (cancel/denied). Never rejects. */
  scanQr: (options?: QrCaptureOptions) => Promise<string | null>;
  /** Real OS biometric prompt with device-credential fallback. Never rejects. */
  authenticate: (reason: string) => Promise<NativeStepUpResult>;
  /** Persisted API base override, or `null` when unset. */
  getApiBase: () => string | null;
  /** Stores/clears the API base override; returns what is now stored. */
  setApiBase: (base: string | null) => string | null;
  /** `ios` or `android`, from `Capacitor.getPlatform()`. */
  platform: string;
  version: string;
};

declare global {
  interface Window {
    /** Installed by `installNativeBridge()` inside the Capacitor wrapper only. */
    HeimdallNative?: HeimdallNativeBridge;
  }
}

/** Minimal contract of the Java `BiometricBridge` plugin. */
interface BiometricBridgePlugin {
  authenticate(options: { reason: string }): Promise<unknown>;
}

const BiometricBridge = registerPlugin<BiometricBridgePlugin>("BiometricBridge");

const RESUME_DEDUPE_MS = 1500;
let lastResumeAt = 0;

function normalizeStepUpResult(raw: unknown): NativeStepUpResult {
  if (typeof raw !== "object" || raw === null) {
    return { ok: false, method: "failed", reason: "Malformed biometric response" };
  }
  const record = raw as Record<string, unknown>;
  const ok = record["ok"] === true;
  const method =
    typeof record["method"] === "string" && record["method"].length > 0
      ? record["method"]
      : ok
        ? "biometric"
        : "failed";
  const reason = record["reason"];
  return typeof reason === "string" && reason.length > 0 ? { ok, method, reason } : { ok, method };
}

async function authenticateBiometric(reason: string): Promise<NativeStepUpResult> {
  const label = reason.trim().length > 0 ? reason.trim() : "Confirm it's you to continue";
  if (!Capacitor.isPluginAvailable("BiometricBridge")) {
    return {
      ok: false,
      method: "unavailable",
      reason: "The native biometric plugin is not installed in this build",
    };
  }
  try {
    return normalizeStepUpResult(await BiometricBridge.authenticate({ reason: label }));
  } catch (error) {
    return {
      ok: false,
      method: "failed",
      reason: error instanceof Error ? error.message : "Biometric authentication failed",
    };
  }
}

function getApiBase(): string | null {
  try {
    const value = window.localStorage.getItem(API_BASE_STORAGE_KEY);
    return value !== null && value.length > 0 ? value : null;
  } catch {
    return null;
  }
}

function setApiBase(base: string | null): string | null {
  try {
    if (base === null || base.trim().length === 0) {
      window.localStorage.removeItem(API_BASE_STORAGE_KEY);
      return null;
    }
    const value = base.trim();
    window.localStorage.setItem(API_BASE_STORAGE_KEY, value);
    return value;
  } catch {
    return null;
  }
}

function dispatchResume(): void {
  const now = Date.now();
  if (now - lastResumeAt < RESUME_DEDUPE_MS) return;
  lastResumeAt = now;
  window.dispatchEvent(new Event(NATIVE_RESUME_EVENT));
}

function subscribeResume(): void {
  if (!Capacitor.isPluginAvailable("App")) return;
  void App.addListener("resume", dispatchResume).catch(() => undefined);
}

/**
 * Installs `window.HeimdallNative` when (and only when) the page runs inside the
 * Capacitor WebView. Idempotent, so calling it from more than one bootstrap is
 * safe. Returns the installed bridge, or `null` in a plain browser / SSR.
 */
export function installNativeBridge(): HeimdallNativeBridge | null {
  if (typeof window === "undefined") return null;
  if (!Capacitor.isNativePlatform()) return null;

  const existing = window.HeimdallNative;
  if (existing !== undefined) return existing;

  subscribeResume();

  const bridge: HeimdallNativeBridge = {
    scanQr: (options) => captureQrDataUrl(options),
    authenticate: (reason) => authenticateBiometric(reason),
    getApiBase,
    setApiBase,
    platform: Capacitor.getPlatform(),
    version: NATIVE_BRIDGE_VERSION,
  };
  window.HeimdallNative = bridge;
  return bridge;
}

/** True once `installNativeBridge()` ran on a native platform. */
export function hasNativeBridge(): boolean {
  return typeof window !== "undefined" && window.HeimdallNative !== undefined;
}
