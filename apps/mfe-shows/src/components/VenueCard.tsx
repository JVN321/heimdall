import { useQuery } from "@tanstack/react-query";
import { Icon, Pill, color, font, radius, shadow } from "@resort/ui";

import {
  earnCategoryForKind,
  fetchEarnPreview,
  queryKeys,
  type Show,
  type VenueKind,
} from "../lib/api.js";
import { formatMoney, formatPoints, venueKindLabel } from "../lib/format.js";
import { eyebrowStyle } from "../lib/theme.js";

type VenueCardProps = {
  show: Show;
  propertyId: string;
  canBook: boolean;
  /** Network is down; the sheet explains why booking is disabled. */
  offline: boolean;
  sessionPending: boolean;
  /** One tap opens the detail sheet; booking happens there. */
  onOpen: (show: Show) => void;
};

/** Geometry, not imagery: shape + primary colour names each category. */
const KIND_MARK: Record<VenueKind, { background: string; shape: "square" | "circle" }> = {
  SHOW: { background: color.blue, shape: "square" },
  DINING: { background: color.yellow, shape: "circle" },
  CABANA: { background: color.yellow, shape: "square" },
  TABLE: { background: color.blue, shape: "circle" },
};

function formatShowTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

export function VenueCard({
  show,
  propertyId,
  canBook,
  offline,
  sessionPending,
  onOpen,
}: VenueCardProps) {
  const mark = KIND_MARK[show.kind];
  const category = earnCategoryForKind(show.kind);
  // One-seat quote powers the pill; the sheet re-quotes for the chosen seats.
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

  let pointsPill;
  if (show.priceCents === 0) {
    pointsPill = (
      <Pill tone="quiet" style={{ flexShrink: 0 }}>
        0 pts
      </Pill>
    );
  } else if (quote) {
    pointsPill = (
      <Pill tone={boosted ? "yellow" : "blue"} style={{ flexShrink: 0 }}>
        {boosted ? <Icon name="spark" size={10} /> : null}
        {formatPoints(quote.totalPoints)} pts
      </Pill>
    );
  } else {
    pointsPill = (
      <Pill tone="quiet" style={{ flexShrink: 0 }}>
        {previewQuery.isError ? "no quote" : "…"}
      </Pill>
    );
  }

  const label = [
    show.title,
    venueKindLabel(show.kind),
    formatShowTime(show.startsAt),
    `${show.remaining} seats left`,
    `${formatMoney(show.priceCents)} per seat`,
    quote ? `earns ${formatPoints(quote.totalPoints)} points` : null,
    boosted ? "with a low-occupancy boost" : null,
    status,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <button
      type="button"
      onClick={() => onOpen(show)}
      aria-label={label}
      style={{
        display: "grid",
        alignContent: "start",
        gap: 6,
        minHeight: 104,
        padding: 12,
        textAlign: "left",
        fontFamily: font.body,
        border: `2px solid ${color.line}`,
        borderRadius: radius.card,
        background: color.paper2,
        color: color.ink900,
        boxShadow: shadow.pressed,
        cursor: "pointer",
      }}
    >
      <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
        <span
          aria-hidden="true"
          style={{
            width: 14,
            height: 14,
            flexShrink: 0,
            background: mark.background,
            borderRadius: mark.shape === "circle" ? "50%" : 0,
            border: `1px solid ${color.line}`,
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
            fontSize: 14,
            fontWeight: 700,
          }}
        >
          {formatMoney(show.priceCents)}
        </span>
      </span>

      <span
        style={{
          fontFamily: font.display,
          fontSize: 16,
          lineHeight: 1.2,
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

      <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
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
          {formatShowTime(show.startsAt)} ·{" "}
          {show.remaining === 0 ? "sold out" : `${show.remaining} left`}
        </span>
        {pointsPill}
      </span>
    </button>
  );
}
