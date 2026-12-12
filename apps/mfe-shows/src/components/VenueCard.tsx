import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@resort/ui";

import {
  MAX_SEATS_PER_BOOKING,
  earnCategoryForKind,
  fetchEarnPreview,
  queryKeys,
  type Show,
} from "../lib/api.js";
import { EarnBreakdown } from "./EarnBreakdown.js";
import { describeError } from "../lib/graphql.js";
import {
  formatDateTime,
  formatMoney,
  formatMultiplier,
  formatSeats,
  venueKindLabel,
} from "../lib/format.js";
import {
  badgeStyle,
  cardStyle,
  eyebrowStyle,
  insetCardStyle,
  mutedTextStyle,
  selectStyle,
  theme,
} from "../lib/theme.js";

type VenueCardProps = {
  show: Show;
  propertyId: string;
  canBook: boolean;
  /** Network is down; previews may be cached but booking cannot commit. */
  offline: boolean;
  sessionPending: boolean;
  /** Non-null while any booking is in flight; used to disable every card. */
  bookingShowId: string | null;
  onBook: (show: Show, seats: number) => void;
};

export function VenueCard({
  show,
  propertyId,
  canBook,
  offline,
  sessionPending,
  bookingShowId,
  onBook,
}: VenueCardProps) {
  const maxSeats = Math.max(0, Math.min(MAX_SEATS_PER_BOOKING, show.remaining));
  const [seats, setSeats] = useState(1);

  // Inventory can drop after a booking or a live invalidation; never leave the
  // selector pointing at more seats than the server will still sell.
  useEffect(() => {
    setSeats((current) => Math.min(current, Math.max(1, maxSeats)));
  }, [maxSeats]);

  const category = earnCategoryForKind(show.kind);
  const amountCents = show.priceCents * seats;
  const previewQuery = useQuery({
    queryKey: queryKeys.earnPreview(propertyId, category, amountCents),
    queryFn: () => fetchEarnPreview(propertyId, category, amountCents),
    enabled: show.priceCents > 0,
    staleTime: 30_000,
    retry: 1,
  });

  const quote = previewQuery.data;
  const isThisBooking = bookingShowId === show.id;
  const bookingDisabled = !canBook || offline || maxSeats === 0 || bookingShowId !== null;

  let buttonLabel = `Book ${formatSeats(seats)}`;
  if (maxSeats === 0) buttonLabel = "Sold out";
  else if (offline) buttonLabel = "Offline";
  else if (sessionPending) buttonLabel = "Checking session…";
  else if (!canBook) buttonLabel = "Sign in to book";
  else if (isThisBooking) buttonLabel = "Booking…";

  return (
    <article
      aria-labelledby={`venue-${show.id}`}
      style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: 12 }}
    >
      <header style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
        <div>
          <p style={eyebrowStyle}>
            {venueKindLabel(show.kind)} · {formatDateTime(show.startsAt)}
          </p>
          <h3
            id={`venue-${show.id}`}
            style={{ margin: "6px 0 0", fontSize: 18, lineHeight: 1.25 }}
          >
            {show.title}
          </h3>
        </div>
        {quote && quote.multiplierBps > 10_000 ? (
          <span style={{ ...badgeStyle, alignSelf: "flex-start" }} title="Low-occupancy boost">
            ×{formatMultiplier(quote.multiplierBps)}
          </span>
        ) : null}
      </header>

      <p style={{ margin: 0, color: theme.muted, fontSize: 13.5 }}>
        <strong style={{ color: theme.text, fontWeight: 600 }}>
          {formatMoney(show.priceCents)}
        </strong>{" "}
        per seat ·{" "}
        <span style={{ color: show.remaining <= 4 ? theme.goldBright : theme.muted }}>
          {show.remaining} left
        </span>
      </p>

      <div style={{ ...insetCardStyle, display: "grid", gap: 8 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
          <span style={{ ...eyebrowStyle, letterSpacing: 1.1 }}>You will earn</span>
          {quote?.boostLabel ? (
            <span style={{ fontSize: 11, color: theme.goldBright }}>{quote.boostLabel}</span>
          ) : quote?.occupancyPct != null ? (
            <span style={{ fontSize: 11, color: theme.faint }}>
              {Math.round(quote.occupancyPct)}% occupancy
            </span>
          ) : null}
        </div>

        {previewQuery.isPending ? (
          <p style={mutedTextStyle}>Calculating points…</p>
        ) : previewQuery.isError ? (
          <p style={{ ...mutedTextStyle, color: theme.danger }}>
            Earn preview unavailable: {describeError(previewQuery.error)}
          </p>
        ) : quote ? (
          <EarnBreakdown quote={quote} />
        ) : null}

        {quote?.boostExhausted ? (
          <p
            role="note"
            style={{
              margin: 0,
              padding: "8px 10px",
              borderRadius: 8,
              border: `1px solid rgba(184, 134, 11, 0.4)`,
              background: theme.goldWash,
              color: theme.goldBright,
              fontSize: 12,
              lineHeight: 1.45,
            }}
          >
            Boost budget exhausted — base rate applied. No boost points are promised on this
            booking.
          </p>
        ) : null}
      </div>

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        <label style={{ display: "grid", gap: 4, fontSize: 11, color: theme.faint }}>
          Seats
          <select
            aria-label={`Seats for ${show.title}`}
            value={seats}
            onChange={(event) => setSeats(Number(event.target.value))}
            disabled={maxSeats === 0 || bookingShowId !== null}
            style={{ ...selectStyle, width: 82 }}
          >
            {Array.from({ length: Math.max(1, maxSeats) }, (_, index) => index + 1).map(
              (count) => (
                <option key={count} value={count}>
                  {count}
                </option>
              ),
            )}
          </select>
        </label>

        <div style={{ display: "grid", gap: 6, justifyItems: "end" }}>
          <span style={{ fontSize: 13, color: theme.muted }}>
            Total <strong style={{ color: theme.text }}>{formatMoney(amountCents)}</strong>
          </span>
          <Button
            type="button"
            onClick={() => onBook(show, seats)}
            disabled={bookingDisabled}
            style={{ minWidth: 150 }}
          >
            {buttonLabel}
          </Button>
        </div>
      </div>
    </article>
  );
}
