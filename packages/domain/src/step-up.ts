/**
 * Step-up authentication for sensitive wallet actions.
 *
 * The only prompt is the APK's native `BiometricBridge` (real OS dialog,
 * device-credential fallback), exposed on `window.HeimdallNative` by the
 * injected bridge. A plain browser has no bridge and reports an honest
 * `{ ok: false, method: "unsupported" }` — never a fake success — and the
 * caller proceeds with the write. Web deliberately does not gate perk
 * redemption or limit saves behind a WebAuthn passkey prompt: `create()` was
 * only ever a local gesture whose challenge is never verified server-side, and
 * it registered a fresh discoverable credential on every click.
 *
 * Every path resolves; nothing here may throw into a click handler.
 */

export type StepUpResult = {
  ok: boolean;
  /** `biometric | cancelled | unavailable | unsupported | failed` */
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

/** Prompts for a step-up gesture and reports the outcome in-band. Never throws. */
export async function stepUp(reason: string): Promise<StepUpResult> {
  const label = reason.trim().length > 0 ? reason.trim() : DEFAULT_REASON;
  try {
    const native = getNativeBridge();
    if (native === null || typeof native.authenticate !== "function") {
      // Browser build: no device prompt, and no passkey fallback. The caller
      // treats `unsupported` as "go ahead", so redemptions stay one click.
      return { ok: false, method: "unsupported", reason: "No device check in this browser" };
    }
    return normalizeNativeResult(await native.authenticate(label));
  } catch (error) {
    return {
      ok: false,
      method: "failed",
      reason: error instanceof Error ? error.message : "Step-up was interrupted",
    };
  }
}

/**
 * True only inside the APK, where the native bridge can show a real prompt.
 * Always `false` on the web build, which never asks for a passkey.
 */
export async function isStepUpAvailable(): Promise<boolean> {
  const native = getNativeBridge();
  return native !== null && typeof native.authenticate === "function";
}
