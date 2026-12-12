import type { Tier } from "@resort/contracts";

const pointsFormatter = new Intl.NumberFormat("en-US");
const moneyFormatter = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const coinsFormatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

export function formatPoints(value: number): string {
  return pointsFormatter.format(value);
}

/** Earn rates are decimals (`2.5` coins per $1), never currency. */
export function formatCoins(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return coinsFormatter.format(value);
}

export function formatMoney(cents: number): string {
  return moneyFormatter.format(cents / 100);
}

/** `PLATINUM` is a ledger enum, not a sentence: display it as `Platinum`. */
export function formatTier(tier: Tier): string {
  return tier.charAt(0) + tier.slice(1).toLowerCase();
}

export function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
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
