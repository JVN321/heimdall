import { isRecord } from "./graphql.js";

/** Written by mfe-shows when a reservation is booked. */
export const OFFLINE_PASSES_KEY = "resort.offlinePasses.v1";

export type OfflinePass = {
  reservationId: string;
  title: string;
  property: string;
};

function pickString(source: Record<string, unknown>, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }
  return undefined;
}

function normalizePass(value: unknown): OfflinePass | null {
  if (!isRecord(value) || Array.isArray(value)) return null;
  const reservationId = pickString(value, ["reservationId", "reservation_id", "id"]);
  if (!reservationId) return null;
  return {
    reservationId,
    title: pickString(value, ["title", "showName", "show_name", "name"]) ?? "Saved pass",
    property:
      pickString(value, ["property", "propertyName", "property_name", "propertyId", "property_id"]) ??
      "Resort property",
  };
}

function passEntries(value: unknown): readonly unknown[] {
  if (Array.isArray(value)) return value;
  if (isRecord(value) && Array.isArray(value.passes)) return value.passes;
  return [];
}

/**
 * Tolerant reader: mfe-shows owns the pass shape, so the shell accepts the
 * common field spellings and drops anything it cannot render. Malformed JSON
 * is an empty list, never an exception into the drawer.
 */
export function parseOfflinePasses(raw: string | null): OfflinePass[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  return passEntries(parsed).flatMap((entry) => {
    const pass = normalizePass(entry);
    return pass ? [pass] : [];
  });
}

export function readOfflinePasses(): OfflinePass[] {
  try {
    return parseOfflinePasses(window.localStorage.getItem(OFFLINE_PASSES_KEY));
  } catch {
    // Storage can be blocked (privacy modes); the drawer renders its empty state.
    return [];
  }
}
