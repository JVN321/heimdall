import { Badge } from "@resort/ui";

import type { Property } from "../lib/api.js";
import { formatBoostLabel, formatCoinsPerDollar } from "../lib/format.js";

/** The three fields a rate badge needs; the full property is accepted too. */
export type PropertyRates = Pick<
  Property,
  "effectiveCoinsPerDollar" | "boostMultiplier" | "offerTitle"
>;

type RateBadgesProps = {
  property: PropertyRates | null | undefined;
  /** Tight chips for venue cards and the earn breakdown. */
  dense?: boolean;
};

/**
 * The property's live earn signal: coins per dollar, the boost that produced
 * it, and the marketing offer behind it. Values come from the BFF, never from
 * a client-side guess, so the header and the quote cannot disagree.
 */
export function RateBadges({ property, dense = false }: RateBadgesProps) {
  if (!property) return null;

  const ratio =
    property.effectiveCoinsPerDollar > 0
      ? formatCoinsPerDollar(property.effectiveCoinsPerDollar)
      : null;
  const boost = formatBoostLabel(property.boostMultiplier);
  const offer = property.offerTitle?.trim() ? property.offerTitle.trim() : null;

  if (!ratio && !boost && !offer) return null;

  const chipClass = dense ? "hd-ui-pill" : undefined;

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 6,
        minWidth: 0,
      }}
    >
      {ratio ? (
        <Badge variant="orange" className={chipClass} title="Live earn rate at this property">
          {ratio}
        </Badge>
      ) : null}
      {boost ? (
        <Badge variant="secondary" className={chipClass}>
          {boost}
        </Badge>
      ) : null}
      {offer ? (
        <Badge variant="outline" className={chipClass} title={offer} style={{ minWidth: 0 }}>
          <span
            style={{
              display: "block",
              maxWidth: 200,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {offer}
          </span>
        </Badge>
      ) : null}
    </div>
  );
}
