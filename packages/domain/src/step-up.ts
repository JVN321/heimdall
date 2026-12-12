/**
 * Step-up authentication for sensitive wallet actions.
 *
 * Order of preference:
 *   1. The APK's native `BiometricBridge` (real OS prompt, device-credential
 *      fallback) exposed on `window.HeimdallNative` by the injected bridge.
 *   2. WebAuthn's platform authenticator, which is a genuine OS prompt in a
 *      plain browser but is origin-bound inside a WebView.
 *   3. An honest `{ ok: false, method: "unsupported" }` — never a fake success.
 *
 * Every path resolves; nothing here may throw into a click handler.
 */

export type StepUpResult = {
  ok: boolean;
  /** `biometric | webauthn-platform | cancelled | unavailable | unsupported | failed` */
  method: string;
  reason?: string;
};

/**
 * The subset of `window.HeimdallNative` this shell needs. It is intentionally
 * structural: the shell never imports the Capacitor wrapper (apps must not
 * import apps), and a browser simply has no bridge.
 */
export type NativeBridge = {
  authenticate?: (reason: string) => Promise<unknown>;
  getApiBase?: () => string | null;
  setApiBase?: (base: string | null) => string | null;
};

const DEFAULT_REASON = "Confirm it's you to continue";

/** Returns the native bridge when the page runs inside the APK, else `null`. */
export function getNativeBridge(): NativeBridge | null {
  if (typeof window === "undefined") return null;
  const candidate = (window as Window & { HeimdallNative?: unknown }).HeimdallNative;
  if (typeof candidate !== "object" || candidate === null) return null;
  return candidate as NativeBridge;
}

function normalizeNativeResult(raw: unknown): StepUpResult {
  if (typeof raw !== "object" || raw === null) {
    return { ok: false, method: "failed", reason: "Malformed biometric response" };
  }
  const record = raw as Record<string, unknown>;
  const ok = record["ok"] === true;
  const method =
    typeof record["method"] === "string" && record["method"].length > 0
      ? record["method"]
      : ok
        ? "native"
        : "failed";
  const reason = record["reason"];
  return typeof reason === "string" && reason.length > 0 ? { ok, method, reason } : { ok, method };
}

function supportsWebAuthn(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  // WebAuthn only exists in a secure context (https:// or localhost).
  if (window.isSecureContext !== true) return false;
  if (typeof navigator.credentials === "undefined") return false;
  return typeof PublicKeyCredential !== "undefined";
}

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(length));
  crypto.getRandomValues(bytes);
  return bytes;
}

async function webauthnStepUp(): Promise<StepUpResult> {
  if (!supportsWebAuthn()) {
    return { ok: false, method: "unsupported", reason: "WebAuthn is not available here" };
  }

  if (typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === "function") {
    try {
      const available =
        await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
      if (!available) {
        return {
          ok: false,
          method: "unsupported",
          reason: "No platform authenticator is enrolled on this device",
        };
      }
    } catch {
      return { ok: false, method: "unsupported", reason: "Platform authenticator probe failed" };
    }
  }

  try {
    const credential = await navigator.credentials.create({
      publicKey: {
        challenge: randomBytes(32),
        rp: { name: "Heimdall" },
        user: {
          id: randomBytes(16),
          name: "guest@heimdall.local",
          displayName: "Heimdall guest",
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
        attestation: "none",
        timeout: 60_000,
      },
    });

    if (credential === null) {
      return { ok: false, method: "cancelled", reason: "Biometric prompt dismissed" };
    }
    return { ok: true, method: "webauthn-platform" };
  } catch (error) {
    if (
      error instanceof DOMException &&
      (error.name === "NotAllowedError" ||
        error.name === "AbortError" ||
        error.name === "InvalidStateError")
    ) {
      return { ok: false, method: "cancelled", reason: error.message };
    }
    return {
      ok: false,
      method: "failed",
      reason: error instanceof Error ? error.message : "WebAuthn step-up failed",
    };
  }
}

/** Prompts for a step-up gesture and reports the outcome in-band. Never throws. */
export async function stepUp(reason: string): Promise<StepUpResult> {
  const label = reason.trim().length > 0 ? reason.trim() : DEFAULT_REASON;
  try {
    const native = getNativeBridge();
    if (native !== null && typeof native.authenticate === "function") {
      return normalizeNativeResult(await native.authenticate(label));
    }
    return await webauthnStepUp();
  } catch (error) {
    return {
      ok: false,
      method: "failed",
      reason: error instanceof Error ? error.message : "Step-up was interrupted",
    };
  }
}

/**
 * True when some real prompt is likely to work: the native bridge, or a
 * WebAuthn platform authenticator in a secure browser context.
 */
export async function isStepUpAvailable(): Promise<boolean> {
  const native = getNativeBridge();
  if (native !== null && typeof native.authenticate === "function") return true;
  if (!supportsWebAuthn()) return false;
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}
