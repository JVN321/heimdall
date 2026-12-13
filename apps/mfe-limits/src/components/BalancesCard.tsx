import { Badge, Skeleton } from "@resort/ui";

import type { Balances } from "../lib/balances.js";
import { formatCents, formatPoints, formatTier } from "../lib/format.js";
import { hintStyle, palette, sectionLabelStyle, sectionStyle } from "../theme.js";

export type BalancesCardProps = {
  balances: Balances | undefined;
  /** True while the wallet query is still in flight. */
  isLoading: boolean;
  /** Present when the wallet read failed; the figures render as "—". */
  errorText: string | null;
};

const figureStyle = {
  margin: "2px 0 0",
  fontFamily: "inherit",
  fontSize: 22,
  fontWeight: 600,
  fontVariantNumeric: "tabular-nums",
  color: palette.ink,
} as const;

/**
 * Both balances side by side, above the cap bar. A guest checking their limit
 * should not have to leave the screen to learn what they can spend: points are
 * the loyalty currency, cash is the stored value a top-up adds. Flat section:
 * hairline divider only, no card shell.
 */
export function BalancesCard({ balances, isLoading, errorText }: BalancesCardProps) {
  return (
    <section role="group" aria-label="Your balances" style={{ ...sectionStyle, display: "grid", gap: 12 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <p style={sectionLabelStyle} id="limits-balances-heading">
          Your balances
        </p>
        {balances ? (
          <Badge variant="outline">{formatTier(balances.tier)}</Badge>
        ) : isLoading ? (
          <Skeleton width={64} height={20} radius={999} />
        ) : null}
      </div>

      <dl
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 12,
          margin: 0,
        }}
        aria-labelledby="limits-balances-heading"
      >
        <div>
          <dt style={hintStyle}>Points</dt>
          <dd style={figureStyle}>
            {balances ? (
              formatPoints(balances.points)
            ) : isLoading ? (
              <Skeleton width={88} height={26} />
            ) : (
              "—"
            )}
          </dd>
        </div>
        <div>
          <dt style={hintStyle}>Cash balance</dt>
          <dd style={figureStyle}>
            {balances ? (
              formatCents(balances.cashBalanceCents)
            ) : isLoading ? (
              <Skeleton width={104} height={26} />
            ) : (
              "—"
            )}
          </dd>
        </div>
      </dl>

      {errorText !== null ? (
        <p role="status" style={{ ...hintStyle, color: palette.red }}>
          {errorText}
        </p>
      ) : null}
    </section>
  );
}
