import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";

/**
 * Offline pass vault. The key is shared with the web build (`mfe-shows` writes
 * the same key to `localStorage`) so a pass saved in the browser is still
 * readable after the WebView loads, and vice versa.
 */
export const OFFLINE_PASSES_KEY = "resort.offlinePasses.v1";

/** One persisted pass. The schema belongs to `mfe-shows`; native storage keeps it opaque. */
export type OfflinePassRecord = Record<string, unknown>;

function localStorageAvailable(): boolean {
  try {
    return typeof localStorage !== "undefined";
  } catch {
    return false;
  }
}

async function readPreferences(): Promise<string | null> {
  if (!Capacitor.isPluginAvailable("Preferences")) return null;
  try {
    const { value } = await Preferences.get({ key: OFFLINE_PASSES_KEY });
    return value;
  } catch {
    return null;
  }
}

async function readLocalStorage(): Promise<string | null> {
  if (!localStorageAvailable()) return null;
  try {
    return localStorage.getItem(OFFLINE_PASSES_KEY);
  } catch {
    return null;
  }
}

async function writeBoth(raw: string): Promise<void> {
  // Mirror to the browser key first: the MFE owns that key and may read it
  // without going through this wrapper.
  if (localStorageAvailable()) {
    try {
      localStorage.setItem(OFFLINE_PASSES_KEY, raw);
    } catch {
      // Quota/private-mode failures must not block the native write.
    }
  }
  if (Capacitor.isPluginAvailable("Preferences")) {
    try {
      await Preferences.set({ key: OFFLINE_PASSES_KEY, value: raw });
    } catch {
      // Native storage can fail during migration; localStorage remains canonical.
    }
  }
}

async function readRaw(): Promise<string | null> {
  const browserValue = await readLocalStorage();
  if (browserValue !== null) {
    // Self-heal: a pass written by the web bundle is copied into native prefs
    // so it survives a WebView data clear.
    void writeBoth(browserValue);
    return browserValue;
  }
  return readPreferences();
}

function parsePasses(raw: string | null): OfflinePassRecord[] {
  if (raw === null || raw.length === 0) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is OfflinePassRecord => typeof entry === "object" && entry !== null,
    );
  } catch {
    return [];
  }
}

/** Reads the offline passes; a corrupt payload degrades to an empty wallet. */
export async function readOfflinePasses(): Promise<OfflinePassRecord[]> {
  return parsePasses(await readRaw());
}

/** Replaces the whole vault (write-through to both native and browser storage). */
export async function writeOfflinePasses(passes: readonly OfflinePassRecord[]): Promise<void> {
  await writeBoth(JSON.stringify(passes));
}

/** Removes a single pass by its `id`; returns the remaining passes. */
export async function removeOfflinePass(id: string): Promise<OfflinePassRecord[]> {
  const remaining = (await readOfflinePasses()).filter((pass) => pass["id"] !== id);
  await writeOfflinePasses(remaining);
  return remaining;
}

/** Clears the vault. Used on sign-out, matching the shell's offline drawer. */
export async function clearOfflinePasses(): Promise<void> {
  if (localStorageAvailable()) {
    try {
      localStorage.removeItem(OFFLINE_PASSES_KEY);
    } catch {
      // Ignore: Preferences removal below is the durable half.
    }
  }
  if (Capacitor.isPluginAvailable("Preferences")) {
    try {
      await Preferences.remove({ key: OFFLINE_PASSES_KEY });
    } catch {
      // Nothing else to clear.
    }
  }
}
