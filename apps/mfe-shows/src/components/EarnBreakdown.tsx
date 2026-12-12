import { Fragment } from "react";

import type { EarnQuote } from "../lib/api.js";
import { formatMultiplier, formatPoints } from "../lib/format.js";
import { badgeStyle, theme } from "../lib/theme.js";

type EarnBreakdownProps = {
  quote: EarnQuote;
};

/**
 * Itemised preview: the number on the book button must be explainable, not a
 * single mystery total (ARCHITECTURE §5.4).
 */
export function EarnBreakdown({ quote }: EarnBreakdownProps) {
  const boosted = quote.multiplierBps > 10_000;
  const rows: ReadonlyArray<{ label: string; points: number; highlight: boolean }> = [
    { label: "Base points", points: quote.basePoints, highlight: false },
    { label: "Tier bonus", points: quote.tierBonusPoints, highlight: false },
    { label: "Boost points", points: quote.boostPoints, highlight: quote.boostPoints > 0 },
    {
      label: "Spend threshold",
      points: quote.thresholdBonus,
      highlight: quote.thresholdBonus > 0,
    },
  ];

  return (
    <dl
      aria-label="Itemised earn preview"
      style={{
        margin: 0,
        display: "grid",
        gridTemplateColumns: "1fr auto",
        rowGap: 4,
        columnGap: 12,
        fontSize: 13,
      }}
    >
      {rows.map((row) => (
        <Fragment key={row.label}>
          <dt
            style={{
              margin: 0,
              color: row.points === 0 ? theme.faint : theme.muted,
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            {row.label}
            {row.label === "Boost points" && boosted ? (
              <span style={{ ...badgeStyle, padding: "1px 7px", fontSize: 10 }}>
                ×{formatMultiplier(quote.multiplierBps)}
              </span>
            ) : null}
          </dt>
          <dd
            style={{
              margin: 0,
              textAlign: "right",
              fontVariantNumeric: "tabular-nums",
              color: row.highlight ? theme.goldBright : theme.text,
              fontWeight: row.highlight ? 600 : 400,
            }}
          >
            {formatPoints(row.points)}
          </dd>
        </Fragment>
      ))}
      <dt
        style={{
          margin: 0,
          paddingTop: 6,
          borderTop: `1px solid ${theme.border}`,
          fontWeight: 700,
        }}
      >
        Total
      </dt>
      <dd
        style={{
          margin: 0,
          paddingTop: 6,
          borderTop: `1px solid ${theme.border}`,
          textAlign: "right",
          fontWeight: 700,
          color: theme.goldBright,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {formatPoints(quote.totalPoints)} pts
      </dd>
    </dl>
  );
}
