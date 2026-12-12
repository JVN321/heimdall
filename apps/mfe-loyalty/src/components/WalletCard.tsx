import { Badge, CardContent, Icon, Progress, ShadcnCard } from "@resort/ui";

import type { Property, Wallet } from "../lib/api.js";
import { formatCoins, formatPoints, formatTier } from "../lib/format.js";
import { formatMultiplier, tierProgress } from "../lib/tier.js";
import { color, font, space, type } from "../theme.js";

export type WalletCardProps = {
  wallet: Wallet;
  property?: Property;
  propertyName?: string;
};

/**
 * Hero block: the balance is the largest thing on the screen, the tier badge
 * names the standing and the earn-rate badge states what the next rupee is
 * worth at the active property. Everything else stays a flat, quiet surface.
 */
export function WalletCard({ wallet, property, propertyName }: WalletCardProps) {
  const progress = tierProgress(wallet.tierCredits);
  const nextTier = progress.nextTier;
  const boosted = property != null && property.boostMultiplier > 1;

  return (
    <ShadcnCard
      tone="orange"
      role="group"
      aria-label={`${propertyName ?? "Resort group"} points balance`}
    >
      <CardContent style={{ display: "grid", gap: space.md, minWidth: 0 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: space.sm,
            flexWrap: "wrap",
          }}
        >
          <p style={{ ...type.eyebrow, display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Icon name="coins" size={16} color={color.yellow} />
            Points balance
          </p>
          <Badge
            variant="outline"
            className="hd-tabular"
            style={{ letterSpacing: "0.12em", textTransform: "uppercase" }}
          >
            {wallet.tier}
          </Badge>
        </div>

        <p style={{ ...type.heroNumber, display: "flex", alignItems: "baseline", gap: 8 }}>
          {formatPoints(wallet.points)}
          <span
            style={{
              fontFamily: font.display,
              fontStyle: "normal",
              fontSize: 16,
              fontWeight: 500,
              letterSpacing: 0,
              color: color.ink400,
            }}
          >
            pts
          </span>
        </p>

        {property ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: space.xs,
              flexWrap: "wrap",
              minWidth: 0,
            }}
          >
            <Badge variant="orange" className="hd-tabular">
              <Icon name="coins" size={13} />
              {formatCoins(property.effectiveCoinsPerDollar)} coins / ₹1
            </Badge>
            {boosted ? (
              <Badge variant="yellow" className="hd-tabular">
                {formatMultiplier(Math.round(property.boostMultiplier * 10_000))}
              </Badge>
            ) : null}
            {property.offerTitle ? (
              <Badge variant="quiet" style={{ maxWidth: "100%", overflow: "hidden" }}>
                <span
                  style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                >
                  {property.offerTitle}
                </span>
              </Badge>
            ) : null}
          </div>
        ) : null}

        <Progress value={progress.progressPct / 100} tone="orange" aria-label="Tier progress" />

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: space.sm,
          }}
        >
          <p style={{ ...type.meta, color: color.ink600 }}>
            {nextTier && progress.nextThreshold !== null ? (
              <>
                {formatPoints(wallet.tierCredits)} of {formatPoints(progress.nextThreshold)} tier
                credits to {formatTier(nextTier)}.
              </>
            ) : (
              <>Top tier reached.</>
            )}
          </p>
          <Badge variant="quiet" className="hd-tabular">
            {progress.progressPct}%
          </Badge>
        </div>
      </CardContent>
    </ShadcnCard>
  );
}
