/**
 * Step-up biometrics.
 *
 * The prototype uses WebAuthn against the WebView's platform authenticator.
 * It is a real OS prompt (fingerprint/face/PIN) on Android, with no extra npm
 * dependency, but it is constrained by WebAuthn's origin binding.
 *
 * TODO(native-biometric): before shipping, add a local Capacitor plugin named
 * `BiometricBridge` inside `android/app/src/main/java/com/resort/rewards/`
 * that calls `androidx.biometric.BiometricPrompt` and registers through
 * `registerPlugin()` from `@capacitor/core` (already installed — no npm
 * package needed). Why: the app origin inside the Android WebView is
 * `https://localhost`, so WebAuthn `rpId`/`allowCredentials` need Digital Asset
 * Links for that origin, and `androidx.biometric` gives a simpler, per-app
 * prompt with a `BiometricPrompt.PromptInfo` title/subtitle and explicit
 * device-credential fallback. Keep this WebAuthn path as the browser fallback.
 */

export const BIOMETRIC_BRIDGE_PLUGIN_NAME = "BiometricBridge";

export type BiometricMethod = "webauthn-platform" | "unsupported" | "cancelled" | "failed";

export interface BiometricStepUpOptions {
  /** Server-issued challenge, base64 or plain text; encoded to bytes here. */
  challenge: string;
  /** WebAuthn relying-party id. Omit to use the current origin. */
  rpId?: string;
  /** Stable per-account WebAuthn user handle. */
  userId?: string;
  userName?: string;
  displayName?: string;
  timeoutMs?: number;
}

export interface BiometricStepUpResult {
  ok: boolean;
  method: BiometricMethod;
  reason?: string;
}

function webauthnSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.credentials !== "undefined" &&
    typeof PublicKeyCredential !== "undefined"
  );
}

/** True when the WebView exposes a platform authenticator (fingerprint/face/PIN). */
export async function isPlatformBiometricAvailable(): Promise<boolean> {
  if (!webauthnSupported()) return false;
  if (typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== "function") {
    return false;
  }
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

/**
 * Prompts for a platform-authenticator gesture and registers a local
 * discoverable credential as the step-up proof. Never throws: a dismissal is
 * reported as `cancelled` so the caller can keep the user on the page.
 */
export async function stepUpWithBiometrics(
  options: BiometricStepUpOptions,
): Promise<BiometricStepUpResult> {
  if (!webauthnSupported()) {
    return {
      ok: false,
      method: "unsupported",
      reason: "WebAuthn is not available in this WebView",
    };
  }

  if (!(await isPlatformBiometricAvailable())) {
    return {
      ok: false,
      method: "unsupported",
      reason: "No platform authenticator is enrolled on this device",
    };
  }

  const encoder = new TextEncoder();
  try {
    const credential = await navigator.credentials.create({
      publicKey: {
        challenge: encoder.encode(options.challenge),
        rp: {
          name: "Resort Rewards",
          ...(options.rpId === undefined ? {} : { id: options.rpId }),
        },
        user: {
          id: encoder.encode(options.userId ?? "resort-guest"),
          name: options.userName ?? "guest@resort.local",
          displayName: options.displayName ?? "Resort guest",
        },
        pubKeyCredParams: [
          { type: "public-key", alg: -7 }, // ES256
          { type: "public-key", alg: -257 }, // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: "platform",
          userVerification: "required",
          residentKey: "required",
        },
        timeout: options.timeoutMs ?? 60_000,
      },
    });

    if (credential === null) {
      return { ok: false, method: "cancelled", reason: "Biometric prompt dismissed" };
    }
    return { ok: true, method: "webauthn-platform" };
  } catch (error) {
    if (
      error instanceof DOMException &&
      (error.name === "NotAllowedError" || error.name === "AbortError")
    ) {
      return { ok: false, method: "cancelled", reason: error.message };
    }
    return {
      ok: false,
      method: "failed",
      reason: error instanceof Error ? error.message : "Unknown WebAuthn error",
    };
  }
}

/** Exposed for the future native bridge: the WebAuthn path is the browser fallback. */
export function hasNativeBiometricBridge(): boolean {
  return false;
}
