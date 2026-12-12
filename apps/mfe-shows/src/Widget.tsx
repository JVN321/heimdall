import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@resort/ui";

import {
  bookShow,
  cancelReservation,
  fetchMe,
  fetchProperties,
  fetchReservations,
  fetchShows,
  queryKeys,
  type BookingResult,
  type Reservation,
  type Show,
} from "./lib/api.js";
import { createIdempotencyKey, describeError, isUnauthorizedError } from "./lib/graphql.js";
import type { ShellScope } from "./lib/scope.js";
import { formatMoney, formatMultiplier, formatSeats, shortId } from "./lib/format.js";
import type { OfflinePass } from "./lib/passes.js";
import { useOfflinePasses } from "./lib/useOfflinePasses.js";
import { useOnlineStatus } from "./lib/useOnlineStatus.js";
import { EarnBreakdown } from "./components/EarnBreakdown.js";
import { OfflinePasses } from "./components/OfflinePasses.js";
import { PassMatrix } from "./components/PassMatrix.js";
import { ReservationsPanel } from "./components/ReservationsPanel.js";
import { StaffCheckIn } from "./components/StaffCheckIn.js";
import { VenueCard } from "./components/VenueCard.js";
import {
  badgeStyle,
  cardStyle,
  eyebrowStyle,
  insetCardStyle,
  mutedTextStyle,
  theme,
} from "./lib/theme.js";

export type ShowsWidgetProps = ShellScope;

type BookingAttempt = { selection: string; key: string };

type BookingConfirmation = {
  booking: BookingResult;
  showTitle: string;
  pass: OfflinePass;
};

function SignInCard() {
  return (
    <section
      role="status"
      style={{
        ...cardStyle,
        borderColor: "rgba(184, 134, 11, 0.35)",
        background: theme.goldWash,
        display: "grid",
        gap: 6,
      }}
    >
      <p style={{ margin: 0, fontWeight: 700, fontSize: 15, color: theme.goldBright }}>
        Sign in to book and keep your pass
      </p>
      <p style={{ margin: 0, fontSize: 13.5, color: theme.muted, lineHeight: 1.5 }}>
        Venues and point previews are open to browse. Sign in through the resort shell to reserve
        seats, see your bookings, and store an offline pass on this device.
      </p>
    </section>
  );
}

function ErrorCard({
  title,
  message,
  onRetry,
  retrying,
  onDismiss,
}: {
  title: string;
  message: string;
  onRetry?: () => void;
  retrying?: boolean;
  onDismiss?: () => void;
}) {
  return (
    <section
      role="alert"
      style={{
        ...cardStyle,
        borderColor: "rgba(224, 122, 106, 0.5)",
        background: theme.dangerWash,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        flexWrap: "wrap",
      }}
    >
      <div>
        <p style={{ margin: 0, fontWeight: 600, fontSize: 14 }}>{title}</p>
        <p style={{ margin: "4px 0 0", fontSize: 13, color: theme.muted }}>{message}</p>
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        {onRetry ? (
          <Button
            type="button"
            variant="ghost"
            onClick={onRetry}
            disabled={retrying}
            style={{ padding: "5px 10px", fontSize: 12, borderColor: theme.borderStrong }}
          >
            {retrying ? "Retrying…" : "Retry"}
          </Button>
        ) : null}
        {onDismiss ? (
          <Button
            type="button"
            variant="ghost"
            onClick={onDismiss}
            style={{ padding: "5px 10px", fontSize: 12, borderColor: theme.borderStrong }}
          >
            Dismiss
          </Button>
        ) : null}
      </div>
    </section>
  );
}

export function ShowsWidget(props: ShowsWidgetProps = {}) {
  const queryClient = useQueryClient();
  const online = useOnlineStatus();
  const { passes, savePass, removePass } = useOfflinePasses();
  const [confirmation, setConfirmation] = useState<BookingConfirmation | null>(null);
  const attemptRef = useRef<BookingAttempt | null>(null);

  const meQuery = useQuery({
    queryKey: queryKeys.me,
    queryFn: fetchMe,
    retry: false,
    staleTime: 60_000,
  });

  const propertiesQuery = useQuery({
    queryKey: queryKeys.properties,
    queryFn: fetchProperties,
    retry: 1,
    staleTime: 60_000,
  });

  const properties = propertiesQuery.data ?? [];

  const selectedProperty = useMemo(() => {
    if (props.propertyId) {
      return properties.find((property) => property.id === props.propertyId) ?? null;
    }
    if (props.propertySlug) {
      const bySlug = properties.find((property) => property.slug === props.propertySlug);
      if (bySlug) return bySlug;
    }
    return properties.find((property) => property.slug === "marina-bay") ?? properties[0] ?? null;
  }, [properties, props.propertyId, props.propertySlug]);

  const propertyId = props.propertyId ?? selectedProperty?.id ?? null;
  const propertyName = props.propertyName ?? selectedProperty?.name ?? null;
  const role = props.role ?? meQuery.data?.role ?? null;
  const authenticated = meQuery.data != null || props.accountId != null || props.role != null;
  const sessionPending = meQuery.isPending && props.role == null && props.accountId == null;
  const signedOut = meQuery.isSuccess && meQuery.data === null && !authenticated;
  const isStaff = role === "STAFF" || role === "PROPERTY_ADMIN" || role === "GROUP_ADMIN";

  const showsQuery = useQuery({
    queryKey: queryKeys.shows(propertyId ?? "pending"),
    queryFn: () => (propertyId ? fetchShows(propertyId) : Promise.resolve<Show[]>([])),
    enabled: propertyId != null,
    retry: 1,
    staleTime: 15_000,
  });

  const reservationsQuery = useQuery({
    queryKey: queryKeys.reservations,
    queryFn: fetchReservations,
    enabled: authenticated,
    retry: 1,
    staleTime: 15_000,
  });

  const refreshBookingViews = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.showsRoot });
    void queryClient.invalidateQueries({ queryKey: queryKeys.reservations });
    void queryClient.invalidateQueries({ queryKey: queryKeys.wallet });
  }, [queryClient]);

  const bookingMutation = useMutation<BookingResult, Error, { show: Show; seats: number }>({
    mutationFn: ({ show, seats }) => {
      const selection = `${show.id}:${seats}`;
      const current = attemptRef.current;
      const key =
        current && current.selection === selection ? current.key : createIdempotencyKey();
      // Stored before the request leaves so a double-click or retry replays the
      // same key; cleared on success so the next booking writes fresh state.
      attemptRef.current = { selection, key };
      return bookShow(show.id, seats, key);
    },
    onSuccess: (result, variables) => {
      attemptRef.current = null;
      const pass: OfflinePass = {
        reservationId: result.reservation.id,
        title: variables.show.title,
        propertyName: propertyName ?? "Resort property",
        createdAt: new Date().toISOString(),
        seed: result.reservation.id,
      };
      setConfirmation({
        booking: result,
        showTitle: variables.show.title,
        pass,
      });
      savePass(pass);
      refreshBookingViews();
    },
  });

  const cancelMutation = useMutation<Reservation, Error, string>({
    mutationFn: (id) => cancelReservation(id),
    onSuccess: (_reservation, id) => {
      // A cancelled reservation must not leave a stale offline pass on the device.
      removePass(id);
      setConfirmation((current) =>
        current?.booking.reservation.id === id ? null : current,
      );
      refreshBookingViews();
    },
  });

  // A property switch is a new booking context: stale keys and confirmations
  // from the previous property must not leak into it.
  useEffect(() => {
    attemptRef.current = null;
    setConfirmation(null);
  }, [propertyId]);

  const unauthorized =
    isUnauthorizedError(meQuery.error) ||
    isUnauthorizedError(propertiesQuery.error) ||
    isUnauthorizedError(showsQuery.error) ||
    isUnauthorizedError(reservationsQuery.error) ||
    isUnauthorizedError(bookingMutation.error) ||
    isUnauthorizedError(cancelMutation.error);

  const showSignIn = signedOut || unauthorized;
  const shows = showsQuery.data ?? [];

  const showsById = useMemo(() => {
    const map = new Map<string, Show>();
    for (const show of shows) map.set(show.id, show);
    return map;
  }, [shows]);

  const passTitles = useMemo(() => {
    const map = new Map<string, string>();
    for (const pass of passes) map.set(pass.reservationId, pass.title);
    return map;
  }, [passes]);

  const titleForReservation = useCallback(
    (reservation: Reservation): string =>
      showsById.get(reservation.showId)?.title ??
      passTitles.get(reservation.id) ??
      `Reservation ${shortId(reservation.id)}`,
    [passTitles, showsById],
  );

  const bookingShowId = bookingMutation.isPending
    ? (bookingMutation.variables?.show.id ?? null)
    : null;

  return (
    <section
      aria-labelledby="shows-widget-heading"
      style={{ display: "grid", gap: 16, color: theme.text, minWidth: 0 }}
    >
      <header style={cardStyle}>
        <p style={eyebrowStyle}>{propertyName ?? "Resort group"} · Venues</p>
        <h2
          id="shows-widget-heading"
          style={{ margin: "6px 0 4px", fontSize: 23, letterSpacing: -0.5, lineHeight: 1.15 }}
        >
          Shows, dining &amp; cabanas
        </h2>
        <p style={{ ...mutedTextStyle, marginTop: 2 }}>
          Points are quoted before you pay, boosted when the property is quiet, and credited at
          check-in.
        </p>
        <p style={{ margin: "10px 0 0", fontSize: 12, color: theme.faint }}>
          {passes.length} offline {passes.length === 1 ? "pass" : "passes"} on this device
        </p>
      </header>

      {!online ? (
        <section
          role="status"
          style={{
            ...cardStyle,
            padding: "10px 14px",
            borderColor: "rgba(184, 134, 11, 0.4)",
            background: theme.goldWash,
            fontSize: 13,
            color: theme.goldBright,
          }}
        >
          You are offline. Live venues need a connection; saved passes below still render.
        </section>
      ) : null}

      {showSignIn ? <SignInCard /> : null}

      {bookingMutation.isError && !unauthorized ? (
        <ErrorCard
          title="Booking did not go through"
          message={describeError(bookingMutation.error)}
          onDismiss={() => bookingMutation.reset()}
        />
      ) : null}

      {confirmation ? (
        <section
          aria-live="polite"
          style={{
            ...cardStyle,
            borderColor: "rgba(184, 134, 11, 0.5)",
            background: theme.goldWash,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <div>
              <p style={eyebrowStyle}>Reservation confirmed</p>
              <h3 style={{ margin: "6px 0 2px", fontSize: 19 }}>{confirmation.showTitle}</h3>
              <p style={{ margin: 0, fontSize: 13, color: theme.muted }}>
                {formatSeats(confirmation.booking.reservation.seats)} ·{" "}
                {formatMoney(confirmation.booking.reservation.amountCents)} ·{" "}
                {shortId(confirmation.booking.reservation.id)}
                {confirmation.booking.earn.multiplierBps > 10_000 ? (
                  <>
                    {" "}
                    <span style={{ ...badgeStyle, padding: "1px 7px", fontSize: 10 }}>
                      ×{formatMultiplier(confirmation.booking.earn.multiplierBps)}
                    </span>
                  </>
                ) : null}
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setConfirmation(null)}
              style={{ padding: "5px 10px", fontSize: 12, borderColor: theme.borderStrong }}
            >
              Dismiss
            </Button>
          </div>

          <div
            style={{
              marginTop: 14,
              display: "grid",
              gap: 14,
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))",
              alignItems: "start",
            }}
          >
            <PassMatrix pass={confirmation.pass} size={150} />
            <div style={{ display: "grid", gap: 10 }}>
              <div style={insetCardStyle}>
                <p style={{ ...eyebrowStyle, letterSpacing: 1 }}>Earned at check-in</p>
                <div style={{ marginTop: 8 }}>
                  <EarnBreakdown quote={confirmation.booking.earn} />
                </div>
                {confirmation.booking.earn.boostExhausted ? (
                  <p
                    role="note"
                    style={{
                      margin: "8px 0 0",
                      fontSize: 12,
                      color: theme.goldBright,
                      lineHeight: 1.45,
                    }}
                  >
                    Boost budget ran out before commit — the base rate was applied, so no boost
                    points were paid.
                  </p>
                ) : null}
              </div>
              <p style={mutedTextStyle}>
                Saved to <strong style={{ color: theme.text }}>Offline passes</strong>. Show the
                matrix — or give the full reservation id printed under it — at the door.
              </p>
            </div>
          </div>
        </section>
      ) : null}

      {propertyId == null ? (
        propertiesQuery.isError ? (
          <ErrorCard
            title="Property unavailable"
            message={describeError(propertiesQuery.error)}
            onRetry={() => void propertiesQuery.refetch()}
            retrying={propertiesQuery.isFetching}
          />
        ) : propertiesQuery.isSuccess && properties.length === 0 ? (
          <ErrorCard title="No properties" message="No resort property is configured." />
        ) : (
          <p style={mutedTextStyle}>Resolving property…</p>
        )
      ) : showsQuery.isPending ? (
        <p style={mutedTextStyle}>Loading venues…</p>
      ) : showsQuery.isError && !isUnauthorizedError(showsQuery.error) ? (
        <ErrorCard
          title="Venues unavailable"
          message={describeError(showsQuery.error)}
          onRetry={() => void showsQuery.refetch()}
          retrying={showsQuery.isFetching}
        />
      ) : shows.length === 0 ? (
        <p style={mutedTextStyle}>No venues are scheduled at this property.</p>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))",
            gap: 14,
          }}
        >
          {shows.map((show) => (
            <VenueCard
              key={show.id}
              show={show}
              propertyId={propertyId}
              canBook={authenticated}
              offline={!online}
              sessionPending={sessionPending}
              bookingShowId={bookingShowId}
              onBook={(selectedShow, seats) => {
                setConfirmation(null);
                bookingMutation.mutate({ show: selectedShow, seats });
              }}
            />
          ))}
        </div>
      )}

      {authenticated ? (
        <ReservationsPanel
          reservations={reservationsQuery.data ?? []}
          isLoading={reservationsQuery.isPending}
          errorMessage={
            reservationsQuery.isError && !isUnauthorizedError(reservationsQuery.error)
              ? describeError(reservationsQuery.error)
              : null
          }
          isRetrying={reservationsQuery.isFetching}
          cancellingId={cancelMutation.isPending ? (cancelMutation.variables ?? null) : null}
          onRetry={() => void reservationsQuery.refetch()}
          onCancel={(id) => cancelMutation.mutate(id)}
          titleFor={titleForReservation}
        />
      ) : null}

      {cancelMutation.isError && !isUnauthorizedError(cancelMutation.error) ? (
        <ErrorCard
          title="Cancellation did not go through"
          message={describeError(cancelMutation.error)}
          onDismiss={() => cancelMutation.reset()}
        />
      ) : null}

      {isStaff ? <StaffCheckIn propertyName={propertyName} /> : null}

      <OfflinePasses passes={passes} online={online} onRemove={removePass} />

      <p style={{ margin: 0, fontSize: 11, color: theme.faint, lineHeight: 1.5 }}>
        The pass matrix is a deterministic demo graphic, not a standards-compliant QR code. The
        reservation id under it is the check-in key.
      </p>
    </section>
  );
}
