import type { VenueKind } from "./api.js";

const LOCALE = "en-IN";

/** `amountCents` is paise: ₹1 = 100. */
const wholeRupees = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const rupees = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatMoney(cents: number): string {
  return cents % 100 === 0 ? wholeRupees.format(cents / 100) : rupees.format(cents / 100);
}

export function formatPoints(points: number): string {
  return points.toLocaleString(LOCALE);
}

/** 10_000 bps = 1x; the badge keeps fractional bands readable (1.5x, 2x, 3x). */
export function formatMultiplier(multiplierBps: number): string {
  return String(Math.round((multiplierBps / 10_000) * 100) / 100);
}

/** `3 coins / ₹1` — the headline rate the property pays today. */
export function formatCoinsPerDollar(value: number): string {
  const coins = Math.round(value * 100) / 100;
  return `${coins.toLocaleString(LOCALE, { maximumFractionDigits: 2 })} coins / ₹1`;
}

/** `×2 boost`, or null when the property is at its base rate. */
export function formatBoostLabel(multiplier: number): string | null {
  if (!Number.isFinite(multiplier) || multiplier <= 1.0001) return null;
  const rounded = Math.round(multiplier * 100) / 100;
  return `×${rounded.toLocaleString(LOCALE, { maximumFractionDigits: 2 })} boost`;
}

export function formatSeats(seats: number): string {
  return `${seats} ${seats === 1 ? "seat" : "seats"}`;
}

export function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

export function shortId(id: string): string {
  return id.length > 10 ? `${id.slice(0, 8)}…` : id;
}

/**
 * `datetime-local` inputs carry no timezone, so render the browser's wall
 * clock. Returns "" for an unparseable value so the input stays empty.
 */
export function toDateTimeLocal(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

/** True when both instants fall on the browser's current calendar day. */
export function isToday(value: string, now: Date = new Date()): boolean {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}

const VENUE_KIND_LABELS: Record<VenueKind, string> = {
  SHOW: "Show",
  DINING: "Dining",
  CABANA: "Cabana",
  TABLE: "Table",
};

export function venueKindLabel(kind: VenueKind): string {
  return VENUE_KIND_LABELS[kind];
}
