import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Icon,
  Sheet,
  ShadcnButton,
  SkeletonCard,
  Tabs,
  TabsList,
  TabsTrigger,
  color,
  font,
} from "@resort/ui";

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
  type AccountRole,
  type BookingResult,
  type Reservation,
  type Show,
  type VenueKind,
} from "./lib/api.js";
import {
  createIdempotencyKey,
  describeBookingError,
  describeError,
  isUnauthorizedError,
} from "./lib/graphql.js";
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
import { PerkVouchers } from "./components/PerkVouchers.js";
import { RateBadges, type PropertyRates } from "./components/RateBadges.js";
import { ReservationsPanel } from "./components/ReservationsPanel.js";
import { StaffCheckIn } from "./components/StaffCheckIn.js";
import { StaffEventsPanel } from "./components/StaffEventsPanel.js";
import { VenueCard } from "./components/VenueCard.js";
import {
  accentHairline,
  eyebrowStyle,
  mutedTextStyle,
  noticeSurface,
  srOnlyStyle,
} from "./lib/theme.js";

export type ShowsWidgetProps = ShellScope;

type BookingAttempt = { selection: string; key: string };

type BookingConfirmation = {
  booking: BookingResult;
  showTitle: string;
  pass: OfflinePass;
};

type BookSegment = "tonight" | "bookings" | "passes" | "desk" | "events";
type VenueFilter = "ALL" | VenueKind;

/** Which navigation the signed-in role owns. Anonymous visitors are guests. */
type Workspace = "guest" | "staff" | "admin";

function workspaceFor(role: AccountRole | null): Workspace {
  if (role === "STAFF") return "staff";
  if (role === "PROPERTY_ADMIN" || role === "GROUP_ADMIN") return "admin";
  return "guest";
}

/** The shell owns the destination: Desk tab → Desk, Events tab → Events. */
function initialSegment(tab: ShellScope["tab"], workspace: Workspace): BookSegment {
  if (workspace === "staff") return tab === "events" ? "events" : "desk";
  if (workspace === "admin") {
    if (tab === "events") return "events";
    if (tab === "desk") return "desk";
    return "tonight";
  }
  return "tonight";
}

const VENUE_FILTERS: ReadonlyArray<{ id: VenueFilter; label: string }> = [
  { id: "ALL", label: "All" },
  { id: "SHOW", label: "Shows" },
  { id: "DINING", label: "Dining" },
  { id: "CABANA", label: "Cabanas" },
  { id: "TABLE", label: "Tables" },
];

/** One-line notice: opaque flat card with a single semantic edge, never a wash. */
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

  return (
    <Alert
      role={tone === "red" ? "alert" : "status"}
      style={{
        ...noticeSurface(accent),
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        flexWrap: "wrap",
      }}
    >
      <div className="hd-ui-alert-body" style={{ flex: 1, minWidth: 0 }}>
        <AlertTitle>{title}</AlertTitle>
        {message ? <AlertDescription>{message}</AlertDescription> : null}
      </div>
      {action}
    </Alert>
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
          <ShadcnButton
            key={chip.id}
            type="button"
            size="sm"
            variant={active ? "primary" : "outline"}
            aria-pressed={active}
            onClick={() => onChange(chip.id)}
            style={{ borderRadius: 8, flexShrink: 0, minHeight: 36, height: 36, padding: "0 14px" }}
          >
            {chip.label}
          </ShadcnButton>
        );
      })}
    </div>
  );
}

type SegmentOption = { id: BookSegment; label: string; count?: number };

/** Venue list placeholder: the same single-column rows as the real list. */
function VenueListSkeleton({
  label = "Loading venues…",
  count = 4,
}: {
  label?: string;
  count?: number;
}) {
  return (
    <div aria-busy="true" style={{ display: "grid", gap: 12, minWidth: 0 }}>
      <span role="status" style={srOnlyStyle}>
        {label}
      </span>
      <div
        aria-hidden="true"
        style={{
          display: "grid",
          gridTemplateColumns: "1fr",
          gap: 12,
        }}
      >
        {Array.from({ length: count }, (_, index) => (
          <SkeletonCard key={index} lines={2} titleHeight={16} />
        ))}
      </div>
    </div>
  );
}

/** Text tabs with an underline marker: the role workspace switcher. */
function WorkspaceTabs({
  options,
  value,
  onChange,
}: {
  options: readonly SegmentOption[];
  value: BookSegment;
  onChange: (next: BookSegment) => void;
}) {
  return (
    <Tabs
      value={value}
      onValueChange={(next) => {
        const match = options.find((option) => option.id === next);
        if (match) onChange(match.id);
      }}
    >
      <TabsList
        aria-label="Book views"
        style={{
          gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
          background: "transparent",
          border: "none",
          borderRadius: 0,
          boxShadow: "none",
          padding: 0,
          gap: 0,
          borderBottom: `1px solid ${color.lineSoft}`,
        }}
      >
        {options.map((option) => {
          const active = option.id === value;
          return (
            <TabsTrigger
              key={option.id}
              value={option.id}
              style={{
                background: "transparent",
                borderRadius: 0,
                boxShadow: "none",
                color: active ? color.ink900 : color.ink600,
                borderBottom: active
                  ? `2px solid ${color.yellow}`
                  : "2px solid transparent",
                padding: "0 10px",
              }}
            >
              {option.label}
              {option.count !== undefined ? (
                <span
                  className="hd-tabular"
                  style={{
                    fontSize: 10,
                    padding: "1px 6px",
                    borderRadius: 999,
                    border: `1px solid ${active ? color.line : color.lineSoft}`,
                    color: active ? color.ink900 : color.ink600,
                  }}
                >
                  {option.count}
                </span>
              ) : null}
            </TabsTrigger>
          );
        })}
      </TabsList>
    </Tabs>
  );
}

function BookingBody({
  show,
  propertyId,
  rates,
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
  rates: PropertyRates | null;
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
      <div style={{ display: "grid", gap: 4 }}>
        <p style={eyebrowStyle}>
          {venueKindLabel(show.kind)} · {formatDateTime(show.startsAt)}
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <p style={mutedTextStyle}>
            {formatMoney(show.priceCents)} per seat ·{" "}
            {show.remaining === 0 ? "sold out" : `${show.remaining} left`}
          </p>
          <RateBadges property={rates} dense />
        </div>
      </div>

      <div style={{ display: "grid", gap: 6 }}>
        <p style={eyebrowStyle}>Seats</p>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "48px 1fr 48px",
            alignItems: "center",
            gap: 8,
            padding: "6px 0",
            borderTop: `1px solid ${color.lineSoft}`,
            borderBottom: `1px solid ${color.lineSoft}`,
          }}
        >
          <ShadcnButton
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Remove a seat"
            onClick={() => setSeats((current) => Math.max(1, current - 1))}
            disabled={maxSeats === 0 || seats <= 1 || pending}
          >
            <Icon name="minus" size={20} />
          </ShadcnButton>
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
          <ShadcnButton
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Add a seat"
            onClick={() => setSeats((current) => Math.min(maxSeats, current + 1))}
            disabled={maxSeats === 0 || seats >= maxSeats || pending}
          >
            <Icon name="plus" size={20} />
          </ShadcnButton>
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
          <EarnBreakdown quote={quote} rates={rates} />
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
          message={describeBookingError(error)}
          action={
            <ShadcnButton type="button" variant="ghost" size="sm" onClick={onDismissError}>
              Dismiss
            </ShadcnButton>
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
        <ShadcnButton
          type="button"
          onClick={() => onBook(show, seats)}
          disabled={bookingDisabled}
          style={{ width: "100%", minHeight: 52 }}
        >
          {buttonLabel}
        </ShadcnButton>
      </div>
    </div>
  );
}

function ConfirmationBody({
  confirmation,
  rates,
  onDone,
}: {
  confirmation: BookingConfirmation;
  rates: PropertyRates | null;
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
          <Badge variant="orange" className="hd-ui-pill">
            ×{formatMultiplier(booking.earn.multiplierBps)}
          </Badge>
        ) : null}
      </p>

      <div
        style={{
          display: "grid",
          gap: 6,
          paddingTop: 12,
          borderTop: `1px solid ${color.lineSoft}`,
        }}
      >
        <p style={eyebrowStyle}>Earned at check-in</p>
        <EarnBreakdown quote={booking.earn} rates={rates} />
      </div>

      <p style={mutedTextStyle}>Saved to Offline passes. Show this pass at the door.</p>

      <ShadcnButton
        type="button"
        variant="ghost"
        onClick={onDone}
        style={{ width: "100%", minHeight: 48 }}
      >
        Done
      </ShadcnButton>
    </div>
  );
}

export function ShowsWidget(props: ShowsWidgetProps = {}) {
  const queryClient = useQueryClient();
  const online = useOnlineStatus();
  const { passes, savePass, removePass } = useOfflinePasses();
  const [segment, setSegment] = useState<BookSegment>(() =>
    initialSegment(props.tab, workspaceFor(props.role ?? null)),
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
    queryKey: queryKeys.propertiesWithRates,
    queryFn: fetchProperties,
    retry: 1,
    staleTime: 60_000,
  });

  const properties = propertiesQuery.data ?? [];

  // Staff are pinned to their assigned property; admins follow the shell's
  // selection and guests fall back to the demo property.
  const scopedPropertyId = props.propertyId ?? meQuery.data?.propertyId ?? null;

  const selectedProperty = useMemo(() => {
    if (scopedPropertyId) {
      return properties.find((property) => property.id === scopedPropertyId) ?? null;
    }
    if (props.propertySlug) {
      const bySlug = properties.find((property) => property.slug === props.propertySlug);
      if (bySlug) return bySlug;
    }
    return properties.find((property) => property.slug === "marina-bay") ?? properties[0] ?? null;
  }, [properties, scopedPropertyId, props.propertySlug]);

  const propertyId = scopedPropertyId ?? selectedProperty?.id ?? null;
  const propertyName = props.propertyName ?? selectedProperty?.name ?? null;
  const role = props.role ?? meQuery.data?.role ?? null;
  const workspace = workspaceFor(role);
  const authenticated = meQuery.data != null || props.accountId != null || props.role != null;
  const sessionPending = meQuery.isPending && props.role == null && props.accountId == null;
  const signedOut = meQuery.isSuccess && meQuery.data === null && !authenticated;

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
    // Staff never see guest bookings; their desk reads `propertyReservations`.
    enabled: authenticated && workspace !== "staff",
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

  // Hash navigation and profile switches move the shell between destinations;
  // the widget follows the workspace it is handed.
  useEffect(() => {
    setSegment(initialSegment(props.tab, workspace));
  }, [props.tab, workspace]);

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

  const segments: ReadonlyArray<SegmentOption> =
    workspace === "staff"
      ? [
          { id: "desk", label: "Desk" },
          { id: "events", label: "Events" },
        ]
      : workspace === "admin"
        ? [
            { id: "tonight", label: "Tonight" },
            {
              id: "bookings",
              label: "Bookings",
              count: authenticated ? activeReservations : undefined,
            },
            { id: "desk", label: "Desk" },
            { id: "events", label: "Events" },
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

  const activeSegment = segments.some((option) => option.id === segment)
    ? segment
    : initialSegment(props.tab, workspace);

  const filteredShows = filter === "ALL" ? shows : shows.filter((show) => show.kind === filter);
  const filterLabel =
    VENUE_FILTERS.find((chip) => chip.id === filter)?.label.toLowerCase() ?? "venues";

  const heading =
    activeSegment === "desk" ? "Desk" : activeSegment === "events" ? "Events" : "Book";
  const subtitle =
    activeSegment === "desk"
      ? "Scan passes and check guests in at the door."
      : activeSegment === "events"
        ? "Host events and check guests in."
        : "Tonight at the resort. Points are quoted before you pay.";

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
      <header style={{ display: "grid", gap: 3, paddingBottom: 12, borderBottom: accentHairline }}>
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
          {heading}
        </h2>
        <p style={{ ...mutedTextStyle, fontSize: 13 }}>{subtitle}</p>
        {heading === "Book" ? (
          <div style={{ marginTop: 4 }}>
            <RateBadges property={selectedProperty} />
          </div>
        ) : null}
      </header>

      <WorkspaceTabs options={segments} value={activeSegment} onChange={setSegment} />

      {!online ? (
        <Notice
          tone="yellow"
          title="Offline"
          message={
            workspace === "guest"
              ? "Live venues need a connection. Saved passes still open."
              : "The desk and events tools need a connection."
          }
        />
      ) : null}

      {showSignIn && workspace === "guest" && activeSegment !== "passes" ? <SignInCard /> : null}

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
                  <ShadcnButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void propertiesQuery.refetch()}
                    disabled={propertiesQuery.isFetching}
                  >
                    {propertiesQuery.isFetching ? "Retrying…" : "Retry"}
                  </ShadcnButton>
                }
              />
            ) : propertiesQuery.isSuccess && properties.length === 0 ? (
              <Notice
                tone="red"
                title="No property configured"
                message="No resort property is available to book."
              />
            ) : (
              <VenueListSkeleton label="Resolving property…" count={2} />
            )
          ) : showsQuery.isPending ? (
            <VenueListSkeleton />
          ) : showsQuery.isError && !isUnauthorizedError(showsQuery.error) ? (
            <Notice
              tone="red"
              title="Venues unavailable"
              message={describeError(showsQuery.error)}
              action={
                <ShadcnButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void showsQuery.refetch()}
                  disabled={showsQuery.isFetching}
                >
                  {showsQuery.isFetching ? "Retrying…" : "Retry"}
                </ShadcnButton>
              }
            />
          ) : shows.length === 0 ? (
            <p style={mutedTextStyle}>No venues tonight. Check back tomorrow.</p>
          ) : filteredShows.length === 0 ? (
            <div style={{ display: "grid", gap: 8, justifyItems: "start" }}>
              <p style={mutedTextStyle}>No {filterLabel} tonight.</p>
              <ShadcnButton type="button" variant="ghost" size="sm" onClick={() => setFilter("ALL")}>
                Show all venues
              </ShadcnButton>
            </div>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr",
                gap: 0,
              }}
            >
              {filteredShows.map((show) => (
                <VenueCard
                  key={show.id}
                  show={show}
                  propertyId={propertyId}
                  rates={selectedProperty}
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
                <ShadcnButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => cancelMutation.reset()}
                >
                  Dismiss
                </ShadcnButton>
              }
            />
          ) : null}
        </div>
      ) : null}

      {activeSegment === "passes" ? (
        <>
          <OfflinePasses passes={passes} online={online} onRemove={removePass} />
          <PerkVouchers enabled={authenticated} />
        </>
      ) : null}

      {activeSegment === "desk" && workspace !== "guest" ? (
        <StaffCheckIn propertyId={propertyId} propertyName={propertyName} />
      ) : null}

      {activeSegment === "events" && workspace !== "guest" ? (
        propertyId ? (
          <StaffEventsPanel propertyId={propertyId} propertyName={propertyName} />
        ) : (
          <Notice
            tone="yellow"
            title="No property in scope"
            message="Ask a group admin to assign you to a property to host events."
          />
        )
      ) : null}

      {activeShow || confirmation ? (
        <Sheet
          open
          title={confirmation ? "Reservation confirmed" : (activeShow?.title ?? "Venue")}
          onClose={closeSheet}
        >
          {confirmation ? (
            <ConfirmationBody
              confirmation={confirmation}
              rates={selectedProperty}
              onDone={closeSheet}
            />
          ) : activeShow && propertyId != null ? (
            <BookingBody
              key={activeShow.id}
              show={activeShow}
              propertyId={propertyId}
              rates={selectedProperty}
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
