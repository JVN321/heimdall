import { useState } from "react";
import { Button, Pill, color, font, type PillTone } from "@resort/ui";

import type { Reservation, ReservationStatus } from "../lib/api.js";
import {
  formatDateTime,
  formatMoney,
  formatMultiplier,
  formatPoints,
  formatSeats,
} from "../lib/format.js";
import { eyebrowStyle, mutedTextStyle, sectionHeadingStyle } from "../lib/theme.js";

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

const STATUS_META: Record<ReservationStatus, { label: string; tone: PillTone }> = {
  HELD: { label: "Held", tone: "yellow" },
  CONFIRMED: { label: "Confirmed", tone: "green" },
  CHECKED_IN: { label: "Checked in", tone: "green" },
  CANCELLED: { label: "Cancelled", tone: "quiet" },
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
  const cancelled = reservation.status === "CANCELLED";
  const cancellable = reservation.status === "HELD" || reservation.status === "CONFIRMED";
  const points = reservation.pointsEarned ?? reservation.pointsQuoted;

  return (
    <li
      style={{
        listStyle: "none",
        display: "grid",
        gap: 3,
        padding: "12px 0",
        borderBottom: `1px solid ${color.lineSoft}`,
        opacity: cancelled ? 0.6 : 1,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <Pill tone={status.tone}>{status.label}</Pill>
        <span
          className="hd-tabular"
          style={{ marginLeft: "auto", fontSize: 11.5, color: color.ink400 }}
        >
          {formatDateTime(reservation.createdAt)}
        </span>
      </div>

      <p
        style={{
          margin: "2px 0 0",
          fontFamily: font.body,
          fontSize: 15,
          fontWeight: 600,
          lineHeight: 1.3,
        }}
      >
        {title}
      </p>

      <p style={{ ...mutedTextStyle }}>
        {formatSeats(reservation.seats)} · {formatMoney(reservation.amountCents)}
        {points != null ? (
          <>
            {" · "}
            <span
              className="hd-tabular"
              style={{ color: reservation.status === "CHECKED_IN" ? color.green : color.ink600 }}
            >
              {reservation.status === "CHECKED_IN" ? "earned" : "quoted"}{" "}
              {formatPoints(points)} pts
            </span>
          </>
        ) : null}
        {reservation.earnMultiplierBps > 10_000 ? (
          <>
            {" "}
            <span
              className="hd-tabular"
              style={{
                display: "inline-flex",
                alignItems: "center",
                padding: "1px 6px",
                borderRadius: 999,
                border: `1px solid ${color.line}`,
                background: color.yellow,
                color: color.ink900,
                fontSize: 10,
                fontWeight: 700,
              }}
            >
              ×{formatMultiplier(reservation.earnMultiplierBps)}
            </span>
          </>
        ) : null}
      </p>

      {reservation.checkedInAt ? (
        <p style={{ margin: 0, fontSize: 11.5, color: color.ink400 }}>
          Checked in {formatDateTime(reservation.checkedInAt)}
        </p>
      ) : null}

      {cancellable ? (
        confirming ? (
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, paddingTop: 4 }}>
            <span style={{ fontSize: 12, color: color.red }}>Cancel this booking?</span>
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => onCancel(reservation.id)}
              disabled={cancelling}
            >
              {cancelling ? "Cancelling…" : "Confirm cancel"}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setConfirming(false)}>
              Keep booking
            </Button>
          </div>
        ) : (
          <div style={{ display: "flex", paddingTop: 2 }}>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setConfirming(true)}
              style={{ marginLeft: "auto" }}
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
  const activeCount = reservations.filter(
    (reservation) => reservation.status !== "CANCELLED",
  ).length;

  return (
    <section aria-labelledby="my-reservations" style={{ display: "grid", gap: 4 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
        <div>
          <p style={eyebrowStyle}>Member</p>
          <h2 id="my-reservations" style={sectionHeadingStyle}>
            Your bookings
          </h2>
        </div>
        <span className="hd-tabular" style={{ fontSize: 12, color: color.ink400 }}>
          {activeCount} active
        </span>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          style={{
            marginTop: 8,
            borderLeft: `4px solid ${color.red}`,
            background: color.redWash,
            padding: "8px 12px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <span style={{ fontSize: 12.5, lineHeight: 1.4 }}>{errorMessage}</span>
          <Button type="button" variant="ghost" size="sm" onClick={onRetry} disabled={isRetrying}>
            {isRetrying ? "Retrying…" : "Retry"}
          </Button>
        </div>
      ) : null}

      {isLoading ? (
        <p style={{ ...mutedTextStyle, marginTop: 8 }}>Loading your bookings…</p>
      ) : reservations.length === 0 ? (
        <p style={{ ...mutedTextStyle, marginTop: 8 }}>
          No bookings yet. Book a seat above and the pass lands here.
        </p>
      ) : (
        <ul style={{ margin: "6px 0 0", padding: 0 }}>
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
