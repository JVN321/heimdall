import { Badge, color, font } from "@resort/ui";

import type { EarnQuote } from "../lib/api.js";
import { formatMultiplier, formatPoints } from "../lib/format.js";
import { accentHairline } from "../lib/theme.js";
import { RateBadges, type PropertyRates } from "./RateBadges.js";

type EarnBreakdownProps = {
  quote: EarnQuote;
  /** Live property rate, shown under the total so the quote has a source. */
  rates?: PropertyRates | null;
};

/**
 * Three-row stat strip: the number on the Book button must be explainable, not
 * a single mystery total (ARCHITECTURE §5.4). The tier and threshold components
 * ride along as meta so every line of the quote stays visible.
 */
export function EarnBreakdown({ quote, rates = null }: EarnBreakdownProps) {
  const boosted = quote.multiplierBps > 10_000;

  const rows: ReadonlyArray<{ label: string; points: number; meta: string | null }> = [
    {
      label: "Base points",
      points: quote.basePoints,
      meta:
        quote.tierBonusPoints > 0 ? `Tier bonus +${formatPoints(quote.tierBonusPoints)}` : null,
    },
    {
      label: "Boost points",
      points: quote.boostPoints,
      meta:
        quote.thresholdBonus > 0
          ? `Spend threshold +${formatPoints(quote.thresholdBonus)}`
          : null,
    },
  ];

  return (
    <div style={{ display: "grid", gap: 0 }}>
      <dl aria-label="Itemised earn preview" style={{ margin: 0, display: "grid" }}>
        {rows.map((row, index) => (
          <div
            key={row.label}
            style={{
              display: "grid",
              gridTemplateColumns: "1fr auto",
              alignItems: "baseline",
              columnGap: 12,
              padding: index === 0 ? "0 0 7px" : "7px 0",
              borderTop: index === 0 ? "none" : `1px solid ${color.lineSoft}`,
            }}
          >
            <dt
              style={{
                margin: 0,
                display: "flex",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 6,
                fontFamily: font.body,
                fontSize: 13,
                color: row.points === 0 ? color.ink400 : color.ink900,
              }}
            >
              {row.label}
              {row.label === "Boost points" && boosted ? (
                <Badge variant="orange" className="hd-ui-pill">
                  ×{formatMultiplier(quote.multiplierBps)}
                </Badge>
              ) : null}
              {row.meta ? (
                <span style={{ display: "block", width: "100%", fontSize: 11, color: color.ink400 }}>
                  {row.meta}
                </span>
              ) : null}
            </dt>
            <dd
              className="hd-tabular"
              style={{
                margin: 0,
                textAlign: "right",
                fontFamily: font.display,
                fontSize: 16,
                fontWeight: 600,
                color: row.points === 0 ? color.ink400 : color.ink900,
              }}
            >
              {formatPoints(row.points)}
            </dd>
          </div>
        ))}

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr auto",
            alignItems: "baseline",
            columnGap: 12,
            paddingTop: 8,
            borderTop: accentHairline,
          }}
        >
          <dt style={{ margin: 0, fontFamily: font.body, fontSize: 13, fontWeight: 700 }}>
            Total
          </dt>
          <dd
            className="hd-tabular"
            style={{
              margin: 0,
              textAlign: "right",
              fontFamily: font.display,
              fontSize: 22,
              lineHeight: 1,
              fontWeight: 700,
              letterSpacing: "-0.02em",
              color: color.ink900,
            }}
          >
            {formatPoints(quote.totalPoints)}
            <span style={{ fontSize: 11, fontWeight: 700, marginLeft: 4, letterSpacing: 0 }}>
              pts
            </span>
          </dd>
        </div>
      </dl>

      {rates ? (
        <div style={{ paddingTop: 10 }}>
          <RateBadges property={rates} dense />
        </div>
      ) : null}
    </div>
  );
}
