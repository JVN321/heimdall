import { Card, Icon, Pill, ProgressBar } from "@resort/ui";

import type { Wallet } from "../lib/api.js";
import { formatPoints, formatTier } from "../lib/format.js";
import { tierProgress } from "../lib/tier.js";
import { color, font, space, type } from "../theme.js";

export type WalletCardProps = {
  wallet: Wallet;
  propertyName?: string;
};

/**
 * Hero block: the balance is the largest thing on the screen and the tier bar
 * carries the one forward-looking fact. No wallet version, no prose — that
 * detail lives in the "how points work" sheet.
 */
export function WalletCard({ wallet, propertyName }: WalletCardProps) {
  const progress = tierProgress(wallet.tierCredits);
  const nextTier = progress.nextTier;

  return (
    <Card
      role="group"
      aria-label={`${propertyName ?? "Resort group"} points balance`}
      padding={space.lg}
      style={{ display: "grid", gap: space.md, minWidth: 0 }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: space.sm,
        }}
      >
        <p style={{ ...type.eyebrow, display: "inline-flex", alignItems: "center", gap: 6 }}>
          <Icon name="wallet" size={16} />
          Points balance
        </p>
        <Pill tone="ink">{formatTier(wallet.tier)}</Pill>
      </div>

      <p style={{ ...type.heroNumber, display: "flex", alignItems: "baseline", gap: 8 }}>
        {formatPoints(wallet.points)}
        <span
          style={{
            fontFamily: font.display,
            fontSize: 16,
            fontWeight: 600,
            letterSpacing: 0,
            color: color.ink600,
          }}
        >
          pts
        </span>
      </p>

      <ProgressBar
        value={progress.progressPct / 100}
        tone={nextTier ? "blue" : "green"}
        label="Tier progress"
        valueText={`${progress.progressPct}%`}
      />

      <p style={{ ...type.meta, color: color.ink600 }}>
        {nextTier && progress.nextThreshold !== null ? (
          <>
            {formatPoints(wallet.tierCredits)} of {formatPoints(progress.nextThreshold)} tier credits
            to {formatTier(nextTier)}.
          </>
        ) : (
          <>{formatTier(progress.tier)} tier · top tier reached.</>
        )}
      </p>
    </Card>
  );
}
