/**
 * Runtime transport resolution shared by the shell and the federated remotes.
 *
 * In a browser the BFF is same-origin: the dev proxy forwards `/graphql` and
 * `/events`, so the base is empty. In the bundled Android app the WebView origin
 * is local (`https://localhost`) and there is no server behind it, so the app
 * needs an absolute base plus a bearer session (cookies do not cross origins).
 *
 * All state lives in `window`/`localStorage`, never in module scope: Module
 * Federation gives every remote its own copy of this module.
 */

export type NativeBridgeLike = {
  getApiBase?: () => string | null;
  setApiBase?: (base: string | null) => string | null;
  platform?: string;
};

const API_KEY = "heimdall.apiBase";
const EVENTS_KEY = "heimdall.eventsBase";
const TOKEN_KEY = "heimdall.sessionToken";
export const TRANSPORT_EVENT = "heimdall:transport";

declare global {
  interface Window {
    HeimdallNative?: NativeBridgeLike;
  }
}

function storageGet(key: string): string | null {
  try {
    const value = window.localStorage.getItem(key);
    return value !== null && value.trim().length > 0 ? value.trim() : null;
  } catch {
    return null;
  }
}

function storageSet(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // A blocked storage must not break the app; the in-memory fallback is the
    // same-origin default, which is still correct for the browser.
  }
}

function native(): NativeBridgeLike | null {
  if (typeof window === "undefined") return null;
  return window.HeimdallNative ?? null;
}

/** True inside the Capacitor wrapper (bundled or live-server mode). */
export function isNativeApp(): boolean {
  const bridge = native();
  return bridge !== null && typeof bridge.platform === "string" && bridge.platform.length > 0;
}

function trimBase(value: string): string {
  return value.replace(/\/+$/, "");
}

/**
 * The absolute BFF origin, or `""` for same-origin.
 *
 * Order: an operator override stored on the device, then the native bridge's
 * stored value, then the emulator default. A physical device must set the LAN
 * address in Account → Connection.
 */
export function getApiBase(): string {
  const stored = storageGet(API_KEY);
  if (stored) return trimBase(stored);

  const bridge = native();
  const bridged = bridge?.getApiBase?.() ?? null;
  if (bridged) return trimBase(bridged);

  // Only the bundled WebView (local origin) lacks a same-origin server. In
  // live-server mode the app is loaded from the dev server, which proxies
  // /graphql and /events already, so the relative path is correct.
  if (isNativeApp() && typeof window !== "undefined") {
    const origin = window.location.origin;
    const localBundle =
      /^https?:\/\/localhost(?::\d+)?$/.test(origin) || origin.startsWith("capacitor://");
    if (localBundle) {
      // Android emulator reaches the host at 10.0.2.2; the iOS simulator shares
      // the Mac loopback. A physical device sets its LAN origin in Account.
      return bridge?.platform === "ios" ? "http://127.0.0.1:4001" : "http://10.0.2.2:4001";
    }
  }
  return "";
}

/** Absolute URL for a BFF path (`/graphql`, `/healthz`, …). */
export function apiUrl(path: string): string {
  const base = getApiBase();
  if (base.length === 0) return path;
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

/** True when requests leave the WebView origin and need a bearer session. */
export function usesBearerTransport(): boolean {
  return getApiBase().length > 0;
}

/**
 * The SSE origin. Overrides win; otherwise derive the fan-out port from the BFF
 * port (4001 → 4010) so one connection panel configures the whole app.
 */
export function getEventsBase(): string {
  const stored = storageGet(EVENTS_KEY);
  if (stored) return trimBase(stored);
  const api = getApiBase();
  if (api.length === 0) return "";
  try {
    const url = new URL(api);
    if (url.port === "4001") url.port = "4010";
    return trimBase(url.toString());
  } catch {
    return "";
  }
}

export function eventsUrl(): string {
  const base = getEventsBase();
  return base.length === 0 ? "/events" : `${base}/events`;
}

/** Persist a new BFF base and notify live listeners. Pass null to clear. */
export function setRuntimeApiBase(base: string | null): string {
  const value = base !== null && base.trim().length > 0 ? trimBase(base.trim()) : null;
  storageSet(API_KEY, value);
  native()?.setApiBase?.(value);
  // Keep the derived events base correct when the operator changes the BFF.
  storageSet(EVENTS_KEY, null);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(TRANSPORT_EVENT, { detail: value ?? "" }));
  }
  return value ?? "";
}

export function getSessionToken(): string | null {
  return storageGet(TOKEN_KEY);
}

export function setSessionToken(token: string | null): void {
  storageSet(TOKEN_KEY, token);
}

export function clearSessionToken(): void {
  storageSet(TOKEN_KEY, null);
}

/** Bearer header for the cross-origin transport; empty for same-origin. */
export function authHeaders(): Record<string, string> {
  const token = getSessionToken();
  return token && usesBearerTransport() ? { authorization: `Bearer ${token}` } : {};
}
