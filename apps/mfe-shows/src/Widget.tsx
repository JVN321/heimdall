import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Icon,
  Segmented,
  Sheet,
  border,
  color,
  font,
  glass,
  radius,
} from "@resort/ui";
import type { SegmentOption } from "@resort/ui";

import {
  MAX_SEATS_PER_BOOKING,
  bookShow,
  cancelReservation,
  earnCategoryForKind,
  fetchEarnPreview,
  fetchMe,
  fetchProperties,
  fetchReservations,
  fetchShows,
  queryKeys,
  type BookingResult,
  type Reservation,
  type Show,
  type VenueKind,
} from "./lib/api.js";
import { createIdempotencyKey, describeError, isUnauthorizedError } from "./lib/graphql.js";
import type { ShellScope } from "./lib/scope.js";
import {
  formatDateTime,
  formatMoney,
  formatMultiplier,
  formatSeats,
  shortId,
  venueKindLabel,
} from "./lib/format.js";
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
  eyebrowStyle,
  goldHairline,
  insetCardStyle,
  mutedTextStyle,
} from "./lib/theme.js";

export type ShowsWidgetProps = ShellScope;

type BookingAttempt = { selection: string; key: string };

type BookingConfirmation = {
  booking: BookingResult;
  showTitle: string;
  pass: OfflinePass;
};

type BookSegment = "tonight" | "bookings" | "passes" | "desk";
type VenueFilter = "ALL" | VenueKind;

/** The shell owns the destination: Desk tab → Desk, Book tab → Tonight. */
function initialSegment(tab: ShellScope["tab"], staff: boolean): BookSegment {
  if (tab === "desk") return staff ? "desk" : "tonight";
  if (tab === "book") return "tonight";
  return staff ? "desk" : "tonight";
}

const VENUE_FILTERS: ReadonlyArray<{ id: VenueFilter; label: string }> = [
  { id: "ALL", label: "All" },
  { id: "SHOW", label: "Shows" },
  { id: "DINING", label: "Dining" },
  { id: "CABANA", label: "Cabanas" },
  { id: "TABLE", label: "Tables" },
];

/** One-line notice: tinted glass with a thin semantic edge, never an opaque fill. */
function Notice({
  tone,
  title,
  message,
  action,
}: {
  tone: "red" | "yellow" | "blue";
  title: string;
  message?: string;
  action?: ReactNode;
}) {
  const accent = tone === "red" ? color.red : tone === "yellow" ? color.yellow : color.blue;
  const wash = tone === "red" ? color.redWash : tone === "yellow" ? color.yellowWash : color.blueWash;

  return (
    <section
      role={tone === "red" ? "alert" : "status"}
      style={{
        padding: "11px 13px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        flexWrap: "wrap",
        border: border.glass,
        borderRadius: radius.soft,
        background: `linear-gradient(158deg, ${wash}, rgba(255, 255, 255, 0.02) 62%)`,
        backdropFilter: glass.backdropFilter,
        WebkitBackdropFilter: glass.WebkitBackdropFilter,
        boxShadow: `inset 3px 0 0 ${accent}`,
      }}
    >
      <div style={{ minWidth: 0 }}>
        <p style={{ margin: 0, fontSize: 13, fontWeight: 700, lineHeight: 1.35 }}>{title}</p>
        {message ? (
          <p style={{ margin: "1px 0 0", fontSize: 12, color: color.ink600, lineHeight: 1.4 }}>
            {message}
          </p>
        ) : null}
      </div>
      {action}
    </section>
  );
}

function SignInCard() {
  return (
    <Notice
      tone="blue"
      title="Sign in to book and keep your pass"
      message="Venues and point previews stay open to browse."
    />
  );
}

function FilterChips({
  value,
  onChange,
}: {
  value: VenueFilter;
  onChange: (next: VenueFilter) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Filter venues"
      className="hd-no-scrollbar"
      style={{ display: "flex", flexWrap: "wrap", gap: 8, paddingBottom: 2 }}
    >
      {VENUE_FILTERS.map((chip) => {
        const active = chip.id === value;
        return (
          <button
            key={chip.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(chip.id)}
            style={{
              flexShrink: 0,
              minHeight: 44,
              padding: "0 15px",
              border: active ? "1px solid rgba(255, 255, 255, 0.26)" : border.glass,
              borderRadius: radius.pill,
              background: active
                ? "linear-gradient(135deg, var(--hd-gold-bright), var(--hd-yellow) 58%)"
                : "rgba(255, 255, 255, 0.04)",
              color: active ? "#14100A" : color.ink900,
              backdropFilter: active ? undefined : glass.backdropFilter,
              WebkitBackdropFilter: active ? undefined : glass.WebkitBackdropFilter,
              fontFamily: font.body,
              fontSize: 12.5,
              fontWeight: 700,
              letterSpacing: "0.02em",
              cursor: "pointer",
              boxShadow: active
                ? "inset 0 1px 0 rgba(255, 255, 255, 0.28)"
                : "inset 0 1px 0 rgba(255, 255, 255, 0.05)",
              transition: "background 160ms ease-out, color 160ms ease-out",
            }}
          >
            {chip.label}
          </button>
        );
      })}
    </div>
  );
}

function BookingBody({
  show,
  propertyId,
  canBook,
  offline,
  sessionPending,
  pending,
  error,
  onDismissError,
  onBook,
}: {
  show: Show;
  propertyId: string;
  canBook: boolean;
  offline: boolean;
  sessionPending: boolean;
  pending: boolean;
  error: Error | null;
  onDismissError: () => void;
  onBook: (show: Show, seats: number) => void;
}) {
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

  let buttonLabel = "Book seats";
  if (maxSeats === 0) buttonLabel = "Sold out";
  else if (offline) buttonLabel = "Offline — reconnect to book";
  else if (sessionPending) buttonLabel = "Checking session…";
  else if (!canBook) buttonLabel = "Sign in to book";
  else if (pending) buttonLabel = "Booking…";

  const bookingDisabled = !canBook || offline || maxSeats === 0 || pending;

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div style={{ display: "grid", gap: 2 }}>
        <p style={eyebrowStyle}>
          {venueKindLabel(show.kind)} · {formatDateTime(show.startsAt)}
        </p>
        <p style={mutedTextStyle}>
          {formatMoney(show.priceCents)} per seat ·{" "}
          {show.remaining === 0 ? "sold out" : `${show.remaining} left`}
        </p>
      </div>

      <div style={{ display: "grid", gap: 6 }}>
        <p style={eyebrowStyle}>Seats</p>
        <div
          style={{
            ...insetCardStyle,
            display: "grid",
            gridTemplateColumns: "48px 1fr 48px",
            alignItems: "center",
            gap: 8,
            padding: 6,
          }}
        >
          <Button
            type="button"
            variant="ghost"
            aria-label="Remove a seat"
            onClick={() => setSeats((current) => Math.max(1, current - 1))}
            disabled={maxSeats === 0 || seats <= 1 || pending}
            style={{ width: 48, height: 48, minHeight: 48, padding: 0 }}
          >
            <Icon name="minus" size={20} />
          </Button>
          <span
            aria-live="polite"
            aria-atomic="true"
            className="hd-tabular"
            style={{
              textAlign: "center",
              fontFamily: font.display,
              fontSize: 26,
              fontWeight: 700,
              lineHeight: 1,
            }}
          >
            {seats}
            <span
              style={{
                display: "block",
                marginTop: 3,
                fontFamily: font.body,
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                color: color.ink400,
              }}
            >
              {seats === 1 ? "seat" : "seats"}
            </span>
          </span>
          <Button
            type="button"
            variant="ghost"
            aria-label="Add a seat"
            onClick={() => setSeats((current) => Math.min(maxSeats, current + 1))}
            disabled={maxSeats === 0 || seats >= maxSeats || pending}
            style={{ width: 48, height: 48, minHeight: 48, padding: 0 }}
          >
            <Icon name="plus" size={20} />
          </Button>
        </div>
      </div>

      <div style={{ display: "grid", gap: 6 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
          <p style={eyebrowStyle}>You will earn</p>
          {quote?.boostLabel ? (
            <span style={{ fontSize: 11, color: color.ink600 }}>
              {quote.boostLabel}
              {quote.occupancyPct != null ? ` · ${Math.round(quote.occupancyPct)}% occupancy` : ""}
            </span>
          ) : null}
        </div>

        {show.priceCents === 0 ? (
          <p style={mutedTextStyle}>No points on a free seat.</p>
        ) : previewQuery.isPending ? (
          <p style={mutedTextStyle}>Calculating points…</p>
        ) : previewQuery.isError ? (
          <p style={{ ...mutedTextStyle, color: color.red }}>
            Earn preview unavailable. {describeError(previewQuery.error)}
          </p>
        ) : quote ? (
          <EarnBreakdown quote={quote} />
        ) : null}

        {quote?.boostExhausted ? (
          <Notice
            tone="yellow"
            title="Boost budget ran out"
            message="The base rate was applied, so no boost points are promised."
          />
        ) : null}
      </div>

      {error ? (
        <Notice
          tone="red"
          title="Booking did not go through"
          message={describeError(error)}
          action={
            <Button type="button" variant="ghost" size="sm" onClick={onDismissError}>
              Dismiss
            </Button>
          }
        />
      ) : null}

      <div style={{ display: "grid", gap: 8 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
          <span style={{ fontSize: 13, color: color.ink600 }}>Due now</span>
          <span
            className="hd-tabular"
            style={{ fontFamily: font.display, fontSize: 22, fontWeight: 700 }}
          >
            {formatMoney(amountCents)}
          </span>
        </div>
        <Button
          type="button"
          onClick={() => onBook(show, seats)}
          disabled={bookingDisabled}
          style={{ width: "100%", minHeight: 52 }}
        >
          {buttonLabel}
        </Button>
      </div>
    </div>
  );
}

function ConfirmationBody({
  confirmation,
  onDone,
}: {
  confirmation: BookingConfirmation;
  onDone: () => void;
}) {
  const { booking } = confirmation;

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div style={{ display: "grid", gap: 6, justifyItems: "center" }}>
        <PassMatrix pass={confirmation.pass} size={168} />
      </div>

      <p
        style={{
          ...mutedTextStyle,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexWrap: "wrap",
          gap: 6,
          textAlign: "center",
        }}
      >
        <span className="hd-tabular">
          {formatSeats(booking.reservation.seats)} ·{" "}
          {formatMoney(booking.reservation.amountCents)} ·{" "}
          {shortId(booking.reservation.id)}
        </span>
        {booking.earn.multiplierBps > 10_000 ? (
          <span style={badgeStyle}>×{formatMultiplier(booking.earn.multiplierBps)}</span>
        ) : null}
      </p>

      <div
        style={{
          ...insetCardStyle,
          display: "grid",
          gap: 6,
        }}
      >
        <p style={eyebrowStyle}>Earned at check-in</p>
        <EarnBreakdown quote={booking.earn} />
      </div>

      <p style={mutedTextStyle}>Saved to Offline passes. Show this pass at the door.</p>

      <Button
        type="button"
        variant="ghost"
        onClick={onDone}
        style={{ width: "100%", minHeight: 48 }}
      >
        Done
      </Button>
    </div>
  );
}

export function ShowsWidget(props: ShowsWidgetProps = {}) {
  const queryClient = useQueryClient();
  const online = useOnlineStatus();
  const { passes, savePass, removePass } = useOfflinePasses();
  const [segment, setSegment] = useState<BookSegment>(() =>
    initialSegment(
      props.tab,
      props.role === "STAFF" ||
        props.role === "PROPERTY_ADMIN" ||
        props.role === "GROUP_ADMIN",
    ),
  );
  const [filter, setFilter] = useState<VenueFilter>("ALL");
  const [activeShowId, setActiveShowId] = useState<string | null>(null);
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
        passToken: result.reservation.passToken,
        passExpiresAt: result.reservation.passExpiresAt,
        expiredPassToken: result.reservation.expiredPassToken,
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
      setConfirmation((current) => (current?.booking.reservation.id === id ? null : current));
      refreshBookingViews();
    },
  });

  // A property switch is a new booking context: stale keys, open sheets and
  // confirmations from the previous property must not leak into it.
  useEffect(() => {
    attemptRef.current = null;
    setConfirmation(null);
    setActiveShowId(null);
  }, [propertyId]);

  // Hash navigation and profile switches move the shell between Book and Desk;
  // the widget follows the destination it is handed.
  useEffect(() => {
    if (props.tab === "desk") {
      if (isStaff) setSegment("desk");
    } else if (props.tab === "book") {
      setSegment((current) => (current === "desk" ? "tonight" : current));
    }
  }, [props.tab, isStaff]);

  const closeSheet = useCallback(() => {
    setActiveShowId(null);
    setConfirmation(null);
    bookingMutation.reset();
  }, [bookingMutation]);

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

  const activeShow = activeShowId == null ? null : (showsById.get(activeShowId) ?? null);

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

  const activeReservations = (reservationsQuery.data ?? []).filter(
    (reservation) => reservation.status !== "CANCELLED",
  ).length;

  const segments: ReadonlyArray<SegmentOption<BookSegment>> = isStaff
    ? [
        { id: "tonight", label: "Tonight" },
        { id: "desk", label: "Desk" },
      ]
    : [
        { id: "tonight", label: "Tonight" },
        {
          id: "bookings",
          label: "Bookings",
          count: authenticated ? activeReservations : undefined,
        },
        { id: "passes", label: "Passes", count: passes.length },
      ];

  const fallbackSegment: BookSegment = initialSegment(props.tab, isStaff);
  const activeSegment = segments.some((option) => option.id === segment)
    ? segment
    : fallbackSegment;

  const filteredShows = filter === "ALL" ? shows : shows.filter((show) => show.kind === filter);
  const filterLabel = VENUE_FILTERS.find((chip) => chip.id === filter)?.label.toLowerCase() ?? "venues";

  return (
    <section
      aria-labelledby="shows-widget-heading"
      style={{
        display: "grid",
        gap: 14,
        minWidth: 0,
        fontFamily: font.body,
        color: color.ink900,
      }}
    >
      <header style={{ display: "grid", gap: 2, paddingBottom: 12, borderBottom: goldHairline }}>
        <p style={eyebrowStyle}>{propertyName ?? "Resort group"}</p>
        <h2
          id="shows-widget-heading"
          style={{
            margin: 0,
            fontFamily: font.display,
            fontSize: 28,
            lineHeight: 1.05,
            letterSpacing: "-0.02em",
            fontWeight: 700,
          }}
        >
          Book
        </h2>
        <p style={{ ...mutedTextStyle, fontSize: 13 }}>
          Tonight at the resort. Points are quoted before you pay.
        </p>
      </header>

      <Segmented
        options={segments}
        value={activeSegment}
        onChange={setSegment}
        ariaLabel="Book views"
      />

      {!online ? (
        <Notice
          tone="yellow"
          title="Offline"
          message="Live venues need a connection; saved passes still work."
        />
      ) : null}

      {showSignIn && activeSegment !== "passes" && activeSegment !== "desk" ? (
        <SignInCard />
      ) : null}

      {activeSegment === "tonight" ? (
        <div style={{ display: "grid", gap: 12 }}>
          <FilterChips value={filter} onChange={setFilter} />

          {propertyId == null ? (
            propertiesQuery.isError ? (
              <Notice
                tone="red"
                title="Property unavailable"
                message={describeError(propertiesQuery.error)}
                action={
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void propertiesQuery.refetch()}
                    disabled={propertiesQuery.isFetching}
                  >
                    {propertiesQuery.isFetching ? "Retrying…" : "Retry"}
                  </Button>
                }
              />
            ) : propertiesQuery.isSuccess && properties.length === 0 ? (
              <Notice
                tone="red"
                title="No property configured"
                message="No resort property is available to book."
              />
            ) : (
              <p style={mutedTextStyle}>Resolving property…</p>
            )
          ) : showsQuery.isPending ? (
            <p style={mutedTextStyle}>Loading venues…</p>
          ) : showsQuery.isError && !isUnauthorizedError(showsQuery.error) ? (
            <Notice
              tone="red"
              title="Venues unavailable"
              message={describeError(showsQuery.error)}
              action={
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void showsQuery.refetch()}
                  disabled={showsQuery.isFetching}
                >
                  {showsQuery.isFetching ? "Retrying…" : "Retry"}
                </Button>
              }
            />
          ) : shows.length === 0 ? (
            <p style={mutedTextStyle}>No venues tonight. Check back tomorrow.</p>
          ) : filteredShows.length === 0 ? (
            <div style={{ display: "grid", gap: 8, justifyItems: "start" }}>
              <p style={mutedTextStyle}>No {filterLabel} tonight.</p>
              <Button type="button" variant="ghost" size="sm" onClick={() => setFilter("ALL")}>
                Show all venues
              </Button>
            </div>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 280px), 1fr))",
                gap: 12,
              }}
            >
              {filteredShows.map((show) => (
                <VenueCard
                  key={show.id}
                  show={show}
                  propertyId={propertyId}
                  canBook={authenticated}
                  offline={!online}
                  sessionPending={sessionPending}
                  onOpen={(selected) => {
                    setConfirmation(null);
                    bookingMutation.reset();
                    setActiveShowId(selected.id);
                  }}
                />
              ))}
            </div>
          )}
        </div>
      ) : null}

      {activeSegment === "bookings" ? (
        <div style={{ display: "grid", gap: 10 }}>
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
          ) : (
            <p style={mutedTextStyle}>Sign in to see your bookings.</p>
          )}

          {cancelMutation.isError && !isUnauthorizedError(cancelMutation.error) ? (
            <Notice
              tone="red"
              title="Cancellation did not go through"
              message={describeError(cancelMutation.error)}
              action={
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => cancelMutation.reset()}
                >
                  Dismiss
                </Button>
              }
            />
          ) : null}
        </div>
      ) : null}

      {activeSegment === "passes" ? (
        <OfflinePasses passes={passes} online={online} onRemove={removePass} />
      ) : null}

      {activeSegment === "desk" && isStaff ? <StaffCheckIn propertyName={propertyName} /> : null}

      {activeShow || confirmation ? (
        <Sheet
          open
          title={confirmation ? "Reservation confirmed" : (activeShow?.title ?? "Venue")}
          onClose={closeSheet}
        >
          {confirmation ? (
            <ConfirmationBody confirmation={confirmation} onDone={closeSheet} />
          ) : activeShow && propertyId != null ? (
            <BookingBody
              key={activeShow.id}
              show={activeShow}
              propertyId={propertyId}
              canBook={authenticated}
              offline={!online}
              sessionPending={sessionPending}
              pending={bookingMutation.isPending}
              error={bookingMutation.isError ? bookingMutation.error : null}
              onDismissError={() => bookingMutation.reset()}
              onBook={(selectedShow, seats) => bookingMutation.mutate({ show: selectedShow, seats })}
            />
          ) : null}
        </Sheet>
      ) : null}
    </section>
  );
}
