import { afterEach, describe, expect, it, vi } from "vitest";

import { isStepUpAvailable, stepUp } from "./step-up.js";

type BridgeWindow = { HeimdallNative?: unknown; isSecureContext?: boolean };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("stepUp", () => {
  it("does not prompt on the web build", async () => {
    // A browser has no Capacitor bridge. Node has no `window` at all, which is
    // the same code path as a desktop browser: no native, no prompt.
    const result = await stepUp("Confirm your perk redemption");

    expect(result).toEqual({
      ok: false,
      method: "unsupported",
      reason: "No device check in this browser",
    });
  });

  it("never falls back to WebAuthn, even with a secure context", async () => {
    // Regression: the web build used to reach `navigator.credentials.create()`,
    // which opened a browser passkey prompt on every redemption.
    const create = vi.fn(() => Promise.reject(new Error("passkey prompt opened")));
    vi.stubGlobal("window", { isSecureContext: true } satisfies BridgeWindow);
    vi.stubGlobal("navigator", { credentials: { create } });
    vi.stubGlobal("PublicKeyCredential", class {});

    const result = await stepUp("Confirm your perk redemption");

    expect(create).not.toHaveBeenCalled();
    expect(result.ok).toBe(false);
    expect(result.method).toBe("unsupported");
  });

  it("uses the native bridge inside the APK", async () => {
    const authenticate = vi.fn(() => Promise.resolve({ ok: true, method: "biometric" }));
    vi.stubGlobal("window", { HeimdallNative: { authenticate } } satisfies BridgeWindow);

    const result = await stepUp("Confirm your perk redemption");

    expect(authenticate).toHaveBeenCalledWith("Confirm your perk redemption");
    expect(result).toEqual({ ok: true, method: "biometric" });
  });

  it("reports a cancelled native prompt as a failure, not a success", async () => {
    const authenticate = vi.fn(() =>
      Promise.resolve({ ok: false, method: "cancelled", reason: "dismissed" }),
    );
    vi.stubGlobal("window", { HeimdallNative: { authenticate } } satisfies BridgeWindow);

    const result = await stepUp("Confirm your play limits");

    expect(result).toEqual({ ok: false, method: "cancelled", reason: "dismissed" });
  });

  it("survives a bridge whose authenticate throws", async () => {
    const authenticate = vi.fn(() => Promise.reject(new Error("plugin missing")));
    vi.stubGlobal("window", { HeimdallNative: { authenticate } } satisfies BridgeWindow);

    const result = await stepUp("");

    expect(result).toEqual({ ok: false, method: "failed", reason: "plugin missing" });
  });
});

describe("isStepUpAvailable", () => {
  it("is false on the web build", async () => {
    await expect(isStepUpAvailable()).resolves.toBe(false);
  });

  it("is true when the native bridge is wired", async () => {
    vi.stubGlobal("window", {
      HeimdallNative: { authenticate: () => Promise.resolve({ ok: true }) },
    } satisfies BridgeWindow);

    await expect(isStepUpAvailable()).resolves.toBe(true);
  });
});
