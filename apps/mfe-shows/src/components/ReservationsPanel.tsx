import { useState } from "react";
import { Button } from "@resort/ui";

import type { Reservation, ReservationStatus } from "../lib/api.js";
import {
  formatDateTime,
  formatMoney,
  formatMultiplier,
  formatPoints,
  formatSeats,
  shortId,
} from "../lib/format.js";
import {
  badgeStyle,
  cardStyle,
  eyebrowStyle,
  mutedTextStyle,
  sectionHeadingStyle,
  theme,
} from "../lib/theme.js";

type ReservationsPanelProps = {
  reservations: readonly Reservation[];
  isLoading: boolean;
  errorMessage: string | null;
  isRetrying: boolean;
  cancellingId: string | null;
  onRetry: () => void;
  onCancel: (id: string) => void;
  titleFor: (reservation: Reservation) => string;
};

const STATUS_META: Record<
  ReservationStatus,
  { label: string; color: string; border: string; background: string }
> = {
  HELD: {
    label: "Held",
    color: theme.muted,
    border: theme.borderStrong,
    background: "transparent",
  },
  CONFIRMED: {
    label: "Confirmed",
    color: theme.goldBright,
    border: "rgba(184, 134, 11, 0.45)",
    background: theme.goldWash,
  },
  CHECKED_IN: {
    label: "Checked in",
    color: theme.success,
    border: "rgba(127, 191, 154, 0.4)",
    background: theme.successWash,
  },
  CANCELLED: {
    label: "Cancelled",
    color: theme.faint,
    border: theme.border,
    background: "transparent",
  },
};

function ReservationRow({
  reservation,
  title,
  cancelling,
  onCancel,
}: {
  reservation: Reservation;
  title: string;
  cancelling: boolean;
  onCancel: (id: string) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const status = STATUS_META[reservation.status];
  const cancellable = reservation.status === "HELD" || reservation.status === "CONFIRMED";
  const points = reservation.pointsEarned ?? reservation.pointsQuoted;

  return (
    <li
      style={{
        listStyle: "none",
        border: `1px solid ${theme.border}`,
        borderRadius: 12,
        background: theme.bg,
        padding: 12,
        display: "grid",
        gap: 8,
        opacity: reservation.status === "CANCELLED" ? 0.65 : 1,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
        <div>
          <p style={{ ...eyebrowStyle, letterSpacing: 1.1 }}>
            {formatDateTime(reservation.createdAt)} · {shortId(reservation.id)}
          </p>
          <p style={{ margin: "4px 0 0", fontWeight: 600, fontSize: 14.5 }}>{title}</p>
        </div>
        <span
          style={{
            alignSelf: "flex-start",
            padding: "2px 8px",
            borderRadius: 999,
            border: `1px solid ${status.border}`,
            background: status.background,
            color: status.color,
            fontSize: 11,
            fontWeight: 600,
            letterSpacing: 0.4,
            textTransform: "uppercase",
            whiteSpace: "nowrap",
          }}
        >
          {status.label}
        </span>
      </div>

      <p style={{ margin: 0, fontSize: 13, color: theme.muted }}>
        {formatSeats(reservation.seats)} · {formatMoney(reservation.amountCents)}
        {points != null ? (
          <>
            {" · "}
            <span style={{ color: reservation.status === "CHECKED_IN" ? theme.success : theme.text }}>
              {reservation.status === "CHECKED_IN" ? "earned" : "quoted"}{" "}
              {formatPoints(points)} pts
            </span>
          </>
        ) : null}
        {reservation.earnMultiplierBps > 10_000 ? (
          <>
            {" "}
            <span style={{ ...badgeStyle, padding: "1px 7px", fontSize: 10 }}>
              ×{formatMultiplier(reservation.earnMultiplierBps)}
            </span>
          </>
        ) : null}
      </p>

      {reservation.checkedInAt ? (
        <p style={{ margin: 0, fontSize: 12, color: theme.faint }}>
          Checked in {formatDateTime(reservation.checkedInAt)}
        </p>
      ) : null}

      {cancellable ? (
        confirming ? (
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 12, color: theme.danger }}>Cancel this booking?</span>
            <Button
              type="button"
              variant="danger"
              onClick={() => onCancel(reservation.id)}
              disabled={cancelling}
              style={{ padding: "5px 10px", fontSize: 12 }}
            >
              {cancelling ? "Cancelling…" : "Confirm cancel"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setConfirming(false)}
              style={{ padding: "5px 10px", fontSize: 12, borderColor: theme.borderStrong }}
            >
              Keep booking
            </Button>
          </div>
        ) : (
          <div>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setConfirming(true)}
              style={{ padding: "5px 10px", fontSize: 12, borderColor: theme.borderStrong }}
            >
              Cancel booking
            </Button>
          </div>
        )
      ) : null}
    </li>
  );
}

export function ReservationsPanel({
  reservations,
  isLoading,
  errorMessage,
  isRetrying,
  cancellingId,
  onRetry,
  onCancel,
  titleFor,
}: ReservationsPanelProps) {
  return (
    <section aria-labelledby="my-reservations" style={cardStyle}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
        <div>
          <p style={eyebrowStyle}>Member</p>
          <h2 id="my-reservations" style={sectionHeadingStyle}>
            My reservations
          </h2>
        </div>
        <span style={{ fontSize: 12, color: theme.faint }}>
          {reservations.filter((reservation) => reservation.status !== "CANCELLED").length} active
        </span>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          style={{
            marginTop: 12,
            padding: "10px 12px",
            borderRadius: 10,
            border: `1px solid rgba(224, 122, 106, 0.5)`,
            background: theme.dangerWash,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <span style={{ fontSize: 13 }}>{errorMessage}</span>
          <Button
            type="button"
            variant="ghost"
            onClick={onRetry}
            disabled={isRetrying}
            style={{ padding: "5px 10px", fontSize: 12, borderColor: theme.borderStrong }}
          >
            {isRetrying ? "Retrying…" : "Retry"}
          </Button>
        </div>
      ) : null}

      {isLoading ? (
        <p style={{ ...mutedTextStyle, marginTop: 12 }}>Loading your bookings…</p>
      ) : reservations.length === 0 ? (
        <p style={{ ...mutedTextStyle, marginTop: 12 }}>
          No bookings yet. Reserve a seat above — points are quoted at checkout and credited at
          check-in.
        </p>
      ) : (
        <ul
          style={{
            margin: "12px 0 0",
            padding: 0,
            display: "grid",
            gap: 10,
          }}
        >
          {reservations.map((reservation) => (
            <ReservationRow
              key={reservation.id}
              reservation={reservation}
              title={titleFor(reservation)}
              cancelling={cancellingId === reservation.id}
              onCancel={onCancel}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
