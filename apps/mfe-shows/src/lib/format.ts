import type { VenueKind } from "./api.js";

const wholeDollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const dollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatMoney(cents: number): string {
  return cents % 100 === 0 ? wholeDollars.format(cents / 100) : dollars.format(cents / 100);
}

export function formatPoints(points: number): string {
  return points.toLocaleString("en-US");
}

/** 10_000 bps = 1x; the badge keeps fractional bands readable (1.5x, 2x, 3x). */
export function formatMultiplier(multiplierBps: number): string {
  return String(Math.round((multiplierBps / 10_000) * 100) / 100);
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

export function shortId(id: string): string {
  return id.length > 10 ? `${id.slice(0, 8)}…` : id;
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
