/** `amountCents` is paise: ₹1 = 100. */
const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inrCompactFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const pointsFormatter = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

export function formatCents(cents: number): string {
  return inrFormatter.format(cents / 100);
}

/**
 * Whole rupees drop the paise (`₹500`) so button labels and notices stay short;
 * a fractional amount keeps both digits (`₹12.50`) instead of printing `₹12.5`.
 */
export function formatCentsCompact(cents: number): string {
  return cents % 100 === 0
    ? inrCompactFormatter.format(cents / 100)
    : inrFormatter.format(cents / 100);
}

/** Loyalty points are whole numbers; group them the same way the wallet hero does. */
export function formatPoints(points: number): string {
  return pointsFormatter.format(points);
}

/** `PLATINUM` is a ledger enum, not a sentence: display it as `Platinum`. */
export function formatTier(tier: string): string {
  if (tier.length === 0) return tier;
  return tier.charAt(0) + tier.slice(1).toLowerCase();
}

/** Rupees for the editable input; integers stay short (`500`, not `500.00`). */
export function centsToDollarInput(cents: number | null): string {
  if (cents === null) return "";
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

/** `m:ss`, or `h:mm:ss` for long sessions. Negative values clamp to zero. */
export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const paddedSeconds = String(seconds).padStart(2, "0");
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${paddedSeconds}`;
  }
  return `${minutes}:${paddedSeconds}`;
}
