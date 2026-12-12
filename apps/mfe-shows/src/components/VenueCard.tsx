import { useQuery } from "@tanstack/react-query";
import { Badge, Icon, ShadcnCard, color, font } from "@resort/ui";

import {
  earnCategoryForKind,
  fetchEarnPreview,
  queryKeys,
  type Show,
  type VenueKind,
} from "../lib/api.js";
import { formatMoney, formatPoints, formatTime, venueKindLabel } from "../lib/format.js";
import { eyebrowStyle } from "../lib/theme.js";
import { RateBadges, type PropertyRates } from "./RateBadges.js";

type VenueCardProps = {
  show: Show;
  propertyId: string;
  /** Live property rates for the coins-per-dollar and boost chips. */
  rates: PropertyRates | null;
  canBook: boolean;
  /** Network is down; the sheet explains why booking is disabled. */
  offline: boolean;
  sessionPending: boolean;
  /** One tap opens the detail sheet; booking happens there. */
  onOpen: (show: Show) => void;
};

/** One signal light per category; the label beside it names it. */
const KIND_MARK: Record<VenueKind, string> = {
  SHOW: color.blue,
  DINING: color.yellow,
  CABANA: color.yellow,
  TABLE: color.blue,
};

export function VenueCard({
  show,
  propertyId,
  rates,
  canBook,
  offline,
  sessionPending,
  onOpen,
}: VenueCardProps) {
  const mark = KIND_MARK[show.kind];
  const category = earnCategoryForKind(show.kind);
  // One-seat quote powers the chip; the sheet re-quotes for the chosen seats.
  const previewQuery = useQuery({
    queryKey: queryKeys.earnPreview(propertyId, category, show.priceCents),
    queryFn: () => fetchEarnPreview(propertyId, category, show.priceCents),
    enabled: show.priceCents > 0,
    staleTime: 30_000,
    retry: 1,
  });

  const quote = previewQuery.data;
  const boosted = quote != null && quote.multiplierBps > 10_000;
  const status = offline
    ? "offline"
    : canBook
      ? null
      : sessionPending
        ? "checking session"
        : "sign in to book";

  let pointsBadge;
  if (show.priceCents === 0) {
    pointsBadge = <Badge variant="quiet">0 pts</Badge>;
  } else if (quote) {
    pointsBadge = (
      <Badge variant={boosted ? "orange" : "secondary"}>
        {boosted ? <Icon name="spark" size={11} /> : null}
        {formatPoints(quote.totalPoints)} pts
      </Badge>
    );
  } else {
    pointsBadge = (
      <Badge variant="quiet">{previewQuery.isError ? "no quote" : "…"}</Badge>
    );
  }

  const ratioLabel =
    rates && rates.effectiveCoinsPerDollar > 0
      ? `${rates.effectiveCoinsPerDollar} coins per dollar`
      : null;

  const label = [
    show.title,
    venueKindLabel(show.kind),
    formatTime(show.startsAt),
    `${show.remaining} seats left`,
    `${formatMoney(show.priceCents)} per seat`,
    quote ? `earns ${formatPoints(quote.totalPoints)} points` : null,
    boosted ? "with a low-occupancy boost" : null,
    ratioLabel,
    rates?.offerTitle ?? null,
    status,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <ShadcnCard style={{ padding: 0, position: "relative", minHeight: 108 }}>
      <button
        type="button"
        onClick={() => onOpen(show)}
        aria-label={label}
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 1,
          width: "100%",
          padding: 0,
          border: "none",
          borderRadius: "inherit",
          background: "transparent",
          cursor: "pointer",
        }}
      />
      <div
        style={{
          display: "grid",
          alignContent: "start",
          gap: 8,
          padding: 14,
          pointerEvents: "none",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
          <span
            aria-hidden="true"
            style={{
              width: 8,
              height: 8,
              flexShrink: 0,
              background: mark,
              borderRadius: 999,
              boxShadow: `0 0 10px ${mark}`,
            }}
          />
          <span
            style={{
              ...eyebrowStyle,
              fontSize: 9.5,
              letterSpacing: "0.1em",
              minWidth: 0,
              flex: "1 1 auto",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {venueKindLabel(show.kind)}
            {status ? ` · ${status}` : ""}
          </span>
          <span
            className="hd-tabular"
            style={{
              marginLeft: "auto",
              flexShrink: 0,
              fontFamily: font.display,
              fontSize: 15,
              fontWeight: 700,
            }}
          >
            {formatMoney(show.priceCents)}
          </span>
        </div>

        <span
          style={{
            fontFamily: font.display,
            fontSize: 16,
            lineHeight: 1.25,
            fontWeight: 600,
            letterSpacing: "-0.01em",
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {show.title}
        </span>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <span
            className="hd-tabular"
            style={{
              minWidth: 0,
              fontSize: 11.5,
              color: color.ink600,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {formatTime(show.startsAt)} ·{" "}
            {show.remaining === 0 ? "sold out" : `${show.remaining} left`}
          </span>
          {pointsBadge}
        </div>

        {rates ? <RateBadges property={rates} dense /> : null}
      </div>
    </ShadcnCard>
  );
}
