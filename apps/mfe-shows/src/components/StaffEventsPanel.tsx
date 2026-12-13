import { useId, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  ShadcnButton,
  Input,
  Label,
  Select,
  Skeleton,
  SkeletonCard,
  color,
  font,
} from "@resort/ui";
import type { BadgeProps } from "@resort/ui";

import {
  checkInReservation,
  createVenue,
  fetchPropertyReservations,
  fetchShows,
  queryKeys,
  updateVenue,
  type CreateVenueInput,
  type PropertyReservation,
  type ReservationStatus,
  type UpdateVenueInput,
  type VenueKind,
} from "../lib/api.js";
import { describeError, isUnauthorizedError } from "../lib/graphql.js";
import {
  formatDateTime,
  formatMoney,
  formatPoints,
  formatSeats,
  toDateTimeLocal,
  venueKindLabel,
} from "../lib/format.js";
import {
  eyebrowStyle,
  mutedTextStyle,
  noticeSurface,
  sectionHeadingStyle,
  srOnlyStyle,
} from "../lib/theme.js";

const VENUE_KINDS: ReadonlyArray<{ value: VenueKind; label: string }> = [
  { value: "SHOW", label: "Show" },
  { value: "DINING", label: "Dining" },
  { value: "CABANA", label: "Cabana" },
  { value: "TABLE", label: "Table" },
];

const ATTENDEE_STATUS: Record<ReservationStatus, { label: string; tone: BadgeProps["variant"] }> = {
  HELD: { label: "Held", tone: "yellow" },
  CONFIRMED: { label: "Confirmed", tone: "orange" },
  CHECKED_IN: { label: "Checked in", tone: "success" },
  CANCELLED: { label: "Cancelled", tone: "quiet" },
};

type EventDraft = {
  title: string;
  kind: VenueKind;
  startsAt: string;
  capacity: string;
  price: string;
};

type EventSubmission = {
  title: string;
  kind: VenueKind;
  startsAtIso: string;
  capacity: number;
  priceCents: number;
};

const EMPTY_DRAFT: EventDraft = {
  title: "",
  kind: "SHOW",
  startsAt: "",
  capacity: "",
  price: "",
};

function FieldError({ message }: { message: string }) {
  return <span style={{ fontSize: 11.5, color: color.red }}>{message}</span>;
}

/**
 * One form serves hosting and editing: the fields, validation and copy must not
 * drift between the two paths, and a capacity below the seats already sold is
 * refused by the server either way.
 */
function EventForm({
  initial,
  submitLabel,
  pendingLabel,
  pending,
  error,
  requireFuture = true,
  onSubmit,
  onCancel,
}: {
  initial: EventDraft;
  submitLabel: string;
  pendingLabel: string;
  pending: boolean;
  error: string | null;
  /** New events start in the future; an existing event may still be edited. */
  requireFuture?: boolean;
  onSubmit: (values: EventSubmission) => void;
  onCancel?: () => void;
}) {
  const formId = useId();
  const [values, setValues] = useState<EventDraft>(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof EventDraft, string>>>({});

  const updateField = (patch: Partial<EventDraft>): void => {
    setValues((current) => ({ ...current, ...patch }));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const next: Partial<Record<keyof EventDraft, string>> = {};

    const title = values.title.trim();
    if (title.length < 2) next.title = "Enter an event title.";

    const start = values.startsAt ? new Date(values.startsAt) : null;
    if (!start || Number.isNaN(start.getTime())) {
      next.startsAt = "Pick a date and time.";
    } else if (requireFuture && start.getTime() < Date.now() - 60_000) {
      next.startsAt = "Choose a future date and time.";
    }

    const capacity = Number(values.capacity);
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 1_000) {
      next.capacity = "Use a whole number from 1 to 1,000.";
    }

    const price = Number(values.price);
    const priceCents = Math.round(price * 100);
    if (values.price.trim() === "" || !Number.isFinite(price) || price < 0) {
      next.price = "Enter a price of 0 or more.";
    }

    setErrors(next);
    if (Object.keys(next).length > 0 || !start) return;

    onSubmit({ title, kind: values.kind, startsAtIso: start.toISOString(), capacity, priceCents });
  };

  return (
    <form onSubmit={handleSubmit} style={{ display: "grid", gap: 10 }}>
      <div style={{ display: "grid", gap: 4 }}>
        <Label htmlFor={`${formId}-title`}>Title</Label>
        <Input
          id={`${formId}-title`}
          value={values.title}
          onChange={(event) => updateField({ title: event.target.value })}
          placeholder="Sunset Terrace Session"
          maxLength={120}
        />
        {errors.title ? <FieldError message={errors.title} /> : null}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
          gap: 10,
        }}
      >
        <div style={{ display: "grid", gap: 4 }}>
          <Label htmlFor={`${formId}-kind`}>Venue type</Label>
          <Select
            id={`${formId}-kind`}
            value={values.kind}
            onChange={(event) => updateField({ kind: event.target.value as VenueKind })}
          >
            {VENUE_KINDS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>

        <div style={{ display: "grid", gap: 4, gridColumn: "1 / -1" }}>
          <Label htmlFor={`${formId}-starts`}>Starts</Label>
          <Input
            id={`${formId}-starts`}
            type="datetime-local"
            value={values.startsAt}
            onChange={(event) => updateField({ startsAt: event.target.value })}
          />
          {errors.startsAt ? <FieldError message={errors.startsAt} /> : null}
        </div>

        <div style={{ display: "grid", gap: 4 }}>
          <Label htmlFor={`${formId}-capacity`}>Capacity</Label>
          <Input
            id={`${formId}-capacity`}
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            value={values.capacity}
            onChange={(event) => updateField({ capacity: event.target.value })}
            placeholder="40"
          />
          {errors.capacity ? <FieldError message={errors.capacity} /> : null}
        </div>

        <div style={{ display: "grid", gap: 4 }}>
          <Label htmlFor={`${formId}-price`}>Price per seat</Label>
          <Input
            id={`${formId}-price`}
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            value={values.price}
            onChange={(event) => updateField({ price: event.target.value })}
            placeholder="0.00"
          />
          {errors.price ? <FieldError message={errors.price} /> : null}
        </div>
      </div>

      {error ? (
        <Alert
          style={{
            ...noticeSurface(color.red),
          }}
        >
          <div className="hd-ui-alert-body">
            <AlertTitle>Event not saved</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </div>
        </Alert>
      ) : null}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <ShadcnButton type="submit" disabled={pending}>
          {pending ? pendingLabel : submitLabel}
        </ShadcnButton>
        {onCancel ? (
          <ShadcnButton type="button" variant="quiet" onClick={onCancel} disabled={pending}>
            Cancel
          </ShadcnButton>
        ) : null}
      </div>
    </form>
  );
}

function AttendeeRow({
  reservation,
  pending,
  onCheckIn,
}: {
  reservation: PropertyReservation;
  pending: boolean;
  onCheckIn: (id: string) => void;
}) {
  const status = ATTENDEE_STATUS[reservation.status];
  const checkedIn = reservation.status === "CHECKED_IN";
  const canCheckIn = reservation.status === "HELD" || reservation.status === "CONFIRMED";
  const points = reservation.pointsEarned ?? reservation.pointsQuoted;

  return (
    <li
      style={{
        listStyle: "none",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: 10,
        padding: "10px 0",
        borderBottom: `1px solid ${color.lineSoft}`,
        opacity: reservation.status === "CANCELLED" ? 0.6 : 1,
      }}
    >
      <div style={{ display: "grid", gap: 2, minWidth: 0, flex: "1 1 200px" }}>
        <span style={{ fontSize: 14, fontWeight: 600 }}>{reservation.guestName}</span>
        <span style={{ fontSize: 11.5, color: color.ink400 }}>{reservation.guestEmail}</span>
        <span className="hd-tabular" style={{ fontSize: 11.5, color: color.ink600 }}>
          {formatSeats(reservation.seats)} · {formatMoney(reservation.amountCents)}
          {points != null ? ` · ${checkedIn ? "earned" : "quoted"} ${formatPoints(points)} pts` : ""}
        </span>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <Badge variant={status.tone}>{status.label}</Badge>
        {canCheckIn ? (
          <ShadcnButton
            type="button"
            size="sm"
            onClick={() => onCheckIn(reservation.id)}
            disabled={pending}
          >
            {pending ? "Checking in…" : "Check in"}
          </ShadcnButton>
        ) : null}
        {checkedIn && reservation.checkedInAt ? (
          <span style={{ fontSize: 11, color: color.ink400 }}>
            {formatDateTime(reservation.checkedInAt)}
          </span>
        ) : null}
      </div>
    </li>
  );
}

export function StaffEventsPanel({
  propertyId,
  propertyName,
}: {
  propertyId: string;
  propertyName: string | null;
}) {
  const queryClient = useQueryClient();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [hostFormSeq, setHostFormSeq] = useState(0);

  const showsQuery = useQuery({
    queryKey: queryKeys.shows(propertyId),
    queryFn: () => fetchShows(propertyId),
    staleTime: 15_000,
    retry: 1,
  });

  const rosterQuery = useQuery({
    queryKey: queryKeys.propertyReservations(propertyId),
    queryFn: () => fetchPropertyReservations(propertyId),
    staleTime: 10_000,
    refetchInterval: 30_000,
    retry: 1,
  });

  const shows = useMemo(
    () =>
      [...(showsQuery.data ?? [])].sort(
        (left, right) => new Date(left.startsAt).getTime() - new Date(right.startsAt).getTime(),
      ),
    [showsQuery.data],
  );

  const bookingsByShow = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of rosterQuery.data ?? []) {
      if (row.status === "CANCELLED") continue;
      map.set(row.showId, (map.get(row.showId) ?? 0) + 1);
    }
    return map;
  }, [rosterQuery.data]);

  const invalidateEvents = (): void => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.showsRoot });
    void queryClient.invalidateQueries({ queryKey: queryKeys.staffReservationsRoot });
  };

  const createMutation = useMutation({
    mutationFn: (input: CreateVenueInput) => createVenue(input),
    retry: 0,
    onSuccess: (show) => {
      setNotice(`${show.title} scheduled for ${formatDateTime(show.startsAt)}.`);
      setHostFormSeq((current) => current + 1);
      invalidateEvents();
    },
  });

  const updateMutation = useMutation({
    mutationFn: (input: UpdateVenueInput) => updateVenue(input),
    retry: 0,
    onSuccess: (show) => {
      setEditingId(null);
      setNotice(`${show.title} updated.`);
      invalidateEvents();
    },
  });

  const checkInMutation = useMutation({
    mutationFn: (id: string) => checkInReservation(id),
    retry: 0,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.staffReservationsRoot });
      void queryClient.invalidateQueries({ queryKey: queryKeys.reservations });
      void queryClient.invalidateQueries({ queryKey: queryKeys.wallet });
    },
  });

  const attendeesQuery = useQuery({
    queryKey: queryKeys.propertyReservations(propertyId, viewingId ?? "none"),
    queryFn: () => fetchPropertyReservations(propertyId, viewingId ?? undefined),
    enabled: viewingId != null,
    staleTime: 10_000,
    retry: 1,
  });

  const attendees = useMemo(
    () =>
      [...(attendeesQuery.data ?? [])].sort((left, right) => {
        if (left.status === right.status) return left.guestName.localeCompare(right.guestName);
        if (left.status === "CANCELLED") return 1;
        if (right.status === "CANCELLED") return -1;
        return left.status === "CHECKED_IN" ? 1 : -1;
      }),
    [attendeesQuery.data],
  );

  return (
    <div style={{ display: "grid", gap: 14, minWidth: 0 }}>
      <div>
        <p style={eyebrowStyle}>Staff · {propertyName ?? "Assigned property"}</p>
        <h2 style={{ ...sectionHeadingStyle, marginTop: 2, fontSize: 24 }}>Events</h2>
        <p style={{ ...mutedTextStyle, marginTop: 4 }}>
          Host, schedule and staff your property&apos;s events.
        </p>
      </div>

      {notice ? (
        <Alert
          role="status"
          style={{
            ...noticeSurface(color.green),
          }}
        >
          <AlertDescription style={{ flex: 1 }}>{notice}</AlertDescription>
          <ShadcnButton type="button" variant="quiet" size="sm" onClick={() => setNotice(null)}>
            Dismiss
          </ShadcnButton>
        </Alert>
      ) : null}

      <section style={{ minWidth: 0 }}>
        <h3 style={{ ...sectionHeadingStyle, marginTop: 0, fontSize: 17 }}>Host event</h3>
        <div style={{ marginTop: 12 }}>
          <EventForm
            key={`host-${hostFormSeq}`}
            initial={EMPTY_DRAFT}
            submitLabel="Publish event"
            pendingLabel="Publishing…"
            pending={createMutation.isPending}
            error={createMutation.isError ? describeError(createMutation.error) : null}
            onSubmit={(values) =>
              createMutation.mutate({
                propertyId,
                title: values.title,
                kind: values.kind,
                startsAt: values.startsAtIso,
                capacity: values.capacity,
                priceCents: values.priceCents,
              })
            }
          />
        </div>
      </section>

      <section
        style={{
          minWidth: 0,
          paddingTop: 16,
          borderTop: `1px solid ${color.lineSoft}`,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            justifyContent: "space-between",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <h3 style={{ ...sectionHeadingStyle, marginTop: 0, fontSize: 17 }}>Scheduled events</h3>
          <Badge variant="secondary">
            {shows.length} {shows.length === 1 ? "event" : "events"}
          </Badge>
        </div>

        {showsQuery.isError && !isUnauthorizedError(showsQuery.error) ? (
          <Alert
            style={{
              marginTop: 10,
              ...noticeSurface(color.red),
            }}
          >
            <div className="hd-ui-alert-body" style={{ flex: 1 }}>
              <AlertTitle>Events unavailable</AlertTitle>
              <AlertDescription>{describeError(showsQuery.error)}</AlertDescription>
            </div>
            <ShadcnButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void showsQuery.refetch()}
              disabled={showsQuery.isFetching}
            >
              {showsQuery.isFetching ? "Retrying…" : "Retry"}
            </ShadcnButton>
          </Alert>
        ) : showsQuery.isPending ? (
          <div aria-busy="true" style={{ marginTop: 10, display: "grid", gap: 10 }}>
            <span role="status" style={srOnlyStyle}>
              Loading events…
            </span>
            {[0, 1, 2].map((index) => (
              <SkeletonCard key={index} lines={2} titleHeight={14} />
            ))}
          </div>
        ) : shows.length === 0 ? (
          <p style={{ ...mutedTextStyle, marginTop: 10 }}>No events yet.</p>
        ) : (
          <div style={{ marginTop: 10, display: "grid", gap: 0 }}>
            {shows.map((show) => {
              const bookings = bookingsByShow.get(show.id) ?? 0;
              const seatsSold = Math.max(0, show.capacity - show.remaining);
              const past = new Date(show.startsAt).getTime() < Date.now();
              const editing = editingId === show.id;
              const viewing = viewingId === show.id;

              return (
                <div
                  key={show.id}
                  style={{
                    padding: "14px 0",
                    display: "grid",
                    gap: 10,
                    borderBottom: `1px solid ${color.lineSoft}`,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "start", gap: 10, flexWrap: "wrap" }}>
                    <div style={{ display: "grid", gap: 4, minWidth: 0, flex: "1 1 220px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                        <Badge variant="secondary">{venueKindLabel(show.kind)}</Badge>
                        {past ? (
                          <Badge variant="quiet">Past</Badge>
                        ) : (
                          <Badge variant="orange">
                            {show.remaining === 0 ? "Sold out" : `${show.remaining} seats left`}
                          </Badge>
                        )}
                        <span
                          className="hd-tabular"
                          style={{ fontSize: 11.5, color: color.ink400 }}
                        >
                          {formatDateTime(show.startsAt)}
                        </span>
                      </div>
                      <span
                        style={{
                          fontFamily: font.display,
                          fontSize: 16,
                          fontWeight: 600,
                          lineHeight: 1.25,
                          letterSpacing: "-0.01em",
                        }}
                      >
                        {show.title}
                      </span>
                      <span
                        className="hd-tabular"
                        style={{ fontSize: 11.5, color: color.ink600 }}
                      >
                        {formatMoney(show.priceCents)} per seat · {seatsSold} of {show.capacity} seats
                        booked · {bookings} {bookings === 1 ? "booking" : "bookings"}
                      </span>
                    </div>

                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <ShadcnButton
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-expanded={viewing}
                        aria-controls={`event-guests-${show.id}`}
                        onClick={() => {
                          checkInMutation.reset();
                          setViewingId(viewing ? null : show.id);
                        }}
                      >
                        {viewing ? "Hide guests" : "Guests"}
                      </ShadcnButton>
                      <ShadcnButton
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          updateMutation.reset();
                          setEditingId(editing ? null : show.id);
                        }}
                      >
                        {editing ? "Close" : "Edit"}
                      </ShadcnButton>
                    </div>
                  </div>

                  {editing ? (
                    <div style={{ paddingTop: 10, borderTop: `1px solid ${color.lineSoft}` }}>
                      <EventForm
                        key={show.id}
                        initial={{
                          title: show.title,
                          kind: show.kind,
                          startsAt: toDateTimeLocal(show.startsAt),
                          capacity: String(show.capacity),
                          price: (show.priceCents / 100).toFixed(2),
                        }}
                        submitLabel="Save changes"
                        pendingLabel="Saving…"
                        pending={updateMutation.isPending}
                        requireFuture={false}
                        error={
                          updateMutation.isError ? describeError(updateMutation.error) : null
                        }
                        onSubmit={(values) =>
                          updateMutation.mutate({
                            venueId: show.id,
                            title: values.title,
                            kind: values.kind,
                            startsAt: values.startsAtIso,
                            capacity: values.capacity,
                            priceCents: values.priceCents,
                          })
                        }
                        onCancel={() => setEditingId(null)}
                      />
                    </div>
                  ) : null}

                  {viewing ? (
                    <div
                      id={`event-guests-${show.id}`}
                      style={{
                        paddingTop: 10,
                        borderTop: `1px solid ${color.lineSoft}`,
                        display: "grid",
                        gap: 6,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "baseline",
                          justifyContent: "space-between",
                          gap: 8,
                        }}
                      >
                        <p style={eyebrowStyle}>Guest list</p>
                        {attendeesQuery.isPending ? (
                          <Skeleton width={54} height={10} />
                        ) : (
                          <span style={{ fontSize: 11.5, color: color.ink400 }}>
                            {`${attendees.length} ${attendees.length === 1 ? "guest" : "guests"}`}
                          </span>
                        )}
                      </div>

                      {attendeesQuery.isError ? (
                        <Alert
                          style={{
                            ...noticeSurface(color.red),
                          }}
                        >
                          <div className="hd-ui-alert-body" style={{ flex: 1 }}>
                            <AlertTitle>Guests unavailable</AlertTitle>
                            <AlertDescription>{describeError(attendeesQuery.error)}</AlertDescription>
                          </div>
                          <ShadcnButton
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => void attendeesQuery.refetch()}
                            disabled={attendeesQuery.isFetching}
                          >
                            {attendeesQuery.isFetching ? "Retrying…" : "Retry"}
                          </ShadcnButton>
                        </Alert>
                      ) : attendeesQuery.isPending ? (
                        <div aria-busy="true" style={{ display: "grid", gap: 0 }}>
                          <span role="status" style={srOnlyStyle}>
                            Loading guests…
                          </span>
                          {[0, 1, 2].map((index) => (
                            <div
                              key={index}
                              aria-hidden="true"
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 10,
                                padding: "10px 0",
                                borderBottom: `1px solid ${color.lineSoft}`,
                              }}
                            >
                              <div style={{ display: "grid", gap: 6, flex: "1 1 180px" }}>
                                <Skeleton width={`${44 + index * 7}%`} height={12} />
                                <Skeleton width="56%" height={8} />
                              </div>
                              <Skeleton width={92} height={22} radius={999} />
                            </div>
                          ))}
                        </div>
                      ) : attendees.length === 0 ? (
                        <p style={{ ...mutedTextStyle, margin: 0 }}>No guests yet.</p>
                      ) : (
                        <ul style={{ margin: 0, padding: 0 }}>
                          {attendees.map((reservation) => (
                            <AttendeeRow
                              key={reservation.id}
                              reservation={reservation}
                              pending={
                                checkInMutation.isPending &&
                                checkInMutation.variables === reservation.id
                              }
                              onCheckIn={(id) => checkInMutation.mutate(id)}
                            />
                          ))}
                        </ul>
                      )}

                      {checkInMutation.isError &&
                      !isUnauthorizedError(checkInMutation.error) ? (
                        <Alert
                          style={{
                            ...noticeSurface(color.red),
                          }}
                        >
                          <div className="hd-ui-alert-body" style={{ flex: 1 }}>
                            <AlertTitle>Check-in did not go through</AlertTitle>
                            <AlertDescription>
                              {describeError(checkInMutation.error)}
                            </AlertDescription>
                          </div>
                          <ShadcnButton
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => checkInMutation.reset()}
                          >
                            Dismiss
                          </ShadcnButton>
                        </Alert>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
