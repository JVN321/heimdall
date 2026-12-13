import { useId, useState } from "react";
import {
  Alert,
  AlertDescription,
  Badge,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  ShadcnButton,
  Skeleton,
  color,
  font,
} from "@resort/ui";
import type { BadgeProps } from "@resort/ui";

import type { Reservation, ReservationStatus } from "../lib/api.js";
import {
  formatDateTime,
  formatMoney,
  formatMultiplier,
  formatPoints,
  formatSeats,
} from "../lib/format.js";
import type { PassViewData } from "../lib/passView.js";
import { eyebrowStyle, mutedTextStyle, sectionHeadingStyle, srOnlyStyle } from "../lib/theme.js";
import { PassDetails } from "./PassDetails.js";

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

const STATUS_META: Record<ReservationStatus, { label: string; tone: BadgeProps["variant"] }> = {
  HELD: { label: "Held", tone: "yellow" },
  CONFIRMED: { label: "Confirmed", tone: "success" },
  CHECKED_IN: { label: "Checked in", tone: "success" },
  CANCELLED: { label: "Cancelled", tone: "quiet" },
};

/** The pass the door scans: the live signed token, or the id for used passes. */
function passViewFor(reservation: Reservation, title: string): PassViewData {
  return {
    reservationId: reservation.id,
    title,
    createdAt: reservation.createdAt,
    token: reservation.passToken,
    expiresAt: reservation.passExpiresAt,
    usedAt:
      reservation.status === "CHECKED_IN"
        ? (reservation.checkedInAt ?? reservation.createdAt)
        : null,
  };
}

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
  const [viewingPass, setViewingPass] = useState(false);
  const passTitleId = useId();
  const passDescriptionId = useId();
  const status = STATUS_META[reservation.status];
  const cancelled = reservation.status === "CANCELLED";
  const cancellable = reservation.status === "HELD" || reservation.status === "CONFIRMED";
  const points = reservation.pointsEarned ?? reservation.pointsQuoted;

  return (
    <li
      style={{
        listStyle: "none",
        display: "grid",
        gap: 4,
        padding: "12px 0",
        borderBottom: `1px solid ${color.lineSoft}`,
        opacity: cancelled ? 0.6 : 1,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <Badge variant={status.tone}>{status.label}</Badge>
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

      <p
        style={{
          ...mutedTextStyle,
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 6,
        }}
      >
        <span className="hd-tabular">
          {formatSeats(reservation.seats)} · {formatMoney(reservation.amountCents)}
        </span>
        {points != null ? (
          <span
            className="hd-tabular"
            style={{ color: reservation.status === "CHECKED_IN" ? color.green : color.ink600 }}
          >
            {reservation.status === "CHECKED_IN" ? "earned" : "quoted"} {formatPoints(points)} pts
          </span>
        ) : null}
        {reservation.earnMultiplierBps > 10_000 ? (
          <Badge variant="orange" className="hd-ui-pill">
            ×{formatMultiplier(reservation.earnMultiplierBps)}
          </Badge>
        ) : null}
      </p>

      {reservation.checkedInAt ? (
        <p style={{ margin: 0, fontSize: 11.5, color: color.ink400 }}>
          Checked in {formatDateTime(reservation.checkedInAt)}
        </p>
      ) : null}

      {cancelled ? null : confirming ? (
        <div
          style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, paddingTop: 4 }}
        >
          <ShadcnButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setViewingPass(true)}
            style={{ minHeight: 44 }}
          >
            View pass
          </ShadcnButton>
          <span style={{ fontSize: 12, color: color.red }}>Cancel this booking?</span>
          <ShadcnButton
            type="button"
            variant="destructive"
            size="sm"
            onClick={() => onCancel(reservation.id)}
            disabled={cancelling}
            style={{ minHeight: 44 }}
          >
            {cancelling ? "Cancelling…" : "Confirm cancel"}
          </ShadcnButton>
          <ShadcnButton
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setConfirming(false)}
            style={{ minHeight: 44 }}
          >
            Keep booking
          </ShadcnButton>
        </div>
      ) : (
        <div
          style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, paddingTop: 2 }}
        >
          <ShadcnButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setViewingPass(true)}
            style={{ minHeight: 44 }}
          >
            View pass
          </ShadcnButton>
          {cancellable ? (
            <ShadcnButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setConfirming(true)}
              style={{ marginLeft: "auto", minHeight: 44 }}
            >
              Cancel booking
            </ShadcnButton>
          ) : null}
        </div>
      )}

      <Dialog open={viewingPass} onOpenChange={setViewingPass}>
        <DialogContent
          aria-labelledby={passTitleId}
          aria-describedby={passDescriptionId}
          style={{ maxWidth: 420 }}
        >
          <DialogHeader>
            <DialogTitle id={passTitleId}>{title}</DialogTitle>
            <DialogDescription id={passDescriptionId}>
              {formatSeats(reservation.seats)} · {formatMoney(reservation.amountCents)} · booked{" "}
              {formatDateTime(reservation.createdAt)}
            </DialogDescription>
          </DialogHeader>

          <PassDetails
            key={reservation.passToken ?? "unsigned"}
            view={passViewFor(reservation, title)}
          />

          <DialogFooter>
            <ShadcnButton
              type="button"
              variant="ghost"
              onClick={() => setViewingPass(false)}
              style={{ width: "100%", minHeight: 44 }}
            >
              Close
            </ShadcnButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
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
        <Alert style={{ marginTop: 8 }}>
          <div className="hd-ui-alert-body" style={{ flex: 1 }}>
            <AlertDescription>{errorMessage}</AlertDescription>
          </div>
          <ShadcnButton
            type="button"
            variant="ghost"
            size="sm"
            onClick={onRetry}
            disabled={isRetrying}
          >
            {isRetrying ? "Retrying…" : "Retry"}
          </ShadcnButton>
        </Alert>
      ) : null}

      {isLoading ? (
        <div aria-busy="true" style={{ display: "grid", gap: 0, marginTop: 8 }}>
          <span role="status" style={srOnlyStyle}>
            Loading your bookings…
          </span>
          {[0, 1, 2].map((index) => (
            <div
              key={index}
              aria-hidden="true"
              style={{
                display: "grid",
                gap: 8,
                padding: "12px 0",
                borderBottom: `1px solid ${color.lineSoft}`,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                <Skeleton width={76} height={16} radius={999} />
                <Skeleton width={92} height={8} />
              </div>
              <Skeleton width={`${52 + index * 9}%`} height={12} />
              <Skeleton width="42%" height={8} />
            </div>
          ))}
        </div>
      ) : reservations.length === 0 ? (
        <p style={{ ...mutedTextStyle, margin: "12px 0 0" }}>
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
