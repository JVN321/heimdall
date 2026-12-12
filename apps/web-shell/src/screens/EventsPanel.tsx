import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Icon,
  Input,
  Label,
  Select,
  Separator,
  ShadcnButton as Button,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  color,
} from "@resort/ui";

import {
  adminQueryKeys,
  checkInReservation,
  createVenue,
  deleteVenue,
  fetchPropertyReservations,
  fetchVenues,
  updateVenue,
  type PropertyReservation,
  type Venue,
  type VenueKind,
} from "../lib/admin.js";
import type { Property } from "../lib/auth.js";
import { describeError } from "../lib/graphql.js";
import { LoadingRegion, RowSkeletons } from "../components/Skeletons.js";
import {
  EmptyRow,
  PageHeader,
  moneyLabel,
  pointsLabel,
  timeLabel,
  toDateTimeLocal,
  whenLabel,
} from "./shared.js";

const KIND_OPTIONS: { value: VenueKind; label: string }[] = [
  { value: "SHOW", label: "Show" },
  { value: "DINING", label: "Dining" },
  { value: "CABANA", label: "Cabana" },
  { value: "TABLE", label: "Table" },
];

const KIND_LABEL: Record<VenueKind, string> = {
  SHOW: "Show",
  DINING: "Dining",
  CABANA: "Cabana",
  TABLE: "Table",
};

const STATUS_LABEL: Record<PropertyReservation["status"], string> = {
  HELD: "Held",
  CONFIRMED: "Confirmed",
  CHECKED_IN: "Checked in",
  CANCELLED: "Cancelled",
};

function VenueRow({
  venue,
  onDone,
}: {
  venue: Venue;
  onDone: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [title, setTitle] = useState(venue.title);
  const [kind, setKind] = useState<VenueKind>(venue.kind);
  const [startsAt, setStartsAt] = useState(toDateTimeLocal(venue.startsAt));
  const [capacity, setCapacity] = useState(String(venue.capacity));
  const [price, setPrice] = useState((venue.priceCents / 100).toFixed(2));

  const saveMutation = useMutation({
    mutationFn: updateVenue,
    onSuccess: () => {
      setEditing(false);
      onDone();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteVenue,
    onSuccess: onDone,
  });

  const parsedCapacity = Number(capacity);
  const parsedPrice = Number(price);
  const saveValid =
    title.trim().length > 0 &&
    startsAt.length > 0 &&
    Number.isFinite(parsedCapacity) &&
    parsedCapacity > 0 &&
    Number.isFinite(parsedPrice) &&
    parsedPrice >= 0;

  return (
    <li
      style={{
        display: "grid",
        gap: 8,
        padding: "12px 0",
        borderBottom: "1px solid var(--hd-hairline)",
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span style={{ fontWeight: 700, fontSize: 14 }}>{venue.title}</span>
            <Badge variant="quiet">{KIND_LABEL[venue.kind]}</Badge>
            {venue.remaining === 0 ? <Badge variant="red">Sold out</Badge> : null}
          </span>
          <span style={{ fontSize: 12, color: color.ink400 }}>
            {whenLabel(venue.startsAt)} · {pointsLabel(venue.remaining)} of{" "}
            {pointsLabel(venue.capacity)} seats · {moneyLabel(venue.priceCents)}
          </span>
        </div>

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setConfirmDelete(false);
              setEditing((next) => !next);
            }}
          >
            <Icon name="edit" size={14} />
            {editing ? "Cancel" : "Edit"}
          </Button>
          {confirmDelete ? (
            <Button
              variant="destructive"
              size="sm"
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate(venue.id)}
            >
              {deleteMutation.isPending ? "Deleting…" : "Confirm delete"}
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Delete ${venue.title}`}
              onClick={() => setConfirmDelete(true)}
            >
              <Icon name="trash" size={14} />
              Delete
            </Button>
          )}
        </div>
      </div>

      {editing ? (
        <div style={{ display: "grid", gap: 10 }}>
          <div className="hd-form-grid">
            <div style={{ display: "grid", gap: 4 }}>
              <Label htmlFor={`venue-edit-title-${venue.id}`}>Title</Label>
              <Input
                id={`venue-edit-title-${venue.id}`}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            </div>
            <div style={{ display: "grid", gap: 4 }}>
              <Label htmlFor={`venue-edit-kind-${venue.id}`}>Kind</Label>
              <Select
                id={`venue-edit-kind-${venue.id}`}
                value={kind}
                onChange={(event) => setKind(event.target.value as VenueKind)}
              >
                {KIND_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="hd-form-span-2" style={{ display: "grid", gap: 4 }}>
              <Label htmlFor={`venue-edit-starts-${venue.id}`}>Starts</Label>
              <Input
                id={`venue-edit-starts-${venue.id}`}
                type="datetime-local"
                value={startsAt}
                onChange={(event) => setStartsAt(event.target.value)}
              />
            </div>
            <div style={{ display: "grid", gap: 4 }}>
              <Label htmlFor={`venue-edit-capacity-${venue.id}`}>Capacity</Label>
              <Input
                id={`venue-edit-capacity-${venue.id}`}
                type="number"
                min={1}
                value={capacity}
                onChange={(event) => setCapacity(event.target.value)}
              />
            </div>
            <div style={{ display: "grid", gap: 4 }}>
              <Label htmlFor={`venue-edit-price-${venue.id}`}>Price</Label>
              <Input
                id={`venue-edit-price-${venue.id}`}
                type="number"
                min={0}
                step="0.01"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
              />
            </div>
            <Button
              variant="secondary"
              disabled={!saveValid || saveMutation.isPending}
              onClick={() =>
                saveMutation.mutate({
                  venueId: venue.id,
                  title: title.trim(),
                  kind,
                  startsAt: new Date(startsAt).toISOString(),
                  capacity: parsedCapacity,
                  priceCents: Math.round(parsedPrice * 100),
                })
              }
            >
              {saveMutation.isPending ? "Saving…" : "Save venue"}
            </Button>
          </div>
        </div>
      ) : null}

      {saveMutation.isError || deleteMutation.isError ? (
        <p role="alert" style={{ margin: 0, fontSize: 12, color: color.red }}>
          {describeError(saveMutation.error ?? deleteMutation.error)}
        </p>
      ) : null}
    </li>
  );
}

function AttendeesPanel({ propertyId }: { propertyId: string }) {
  const queryClient = useQueryClient();

  const reservationsQuery = useQuery({
    queryKey: adminQueryKeys.propertyReservations(propertyId),
    queryFn: () => fetchPropertyReservations(propertyId),
    staleTime: 10_000,
  });

  const checkInMutation = useMutation({
    mutationFn: checkInReservation,
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.propertyReservations(propertyId),
      });
      void queryClient.invalidateQueries({ queryKey: ["reservations"] });
    },
  });

  const reservations = reservationsQuery.data ?? [];
  const open = reservations.filter(
    (reservation) => reservation.status === "HELD" || reservation.status === "CONFIRMED",
  );
  const settled = reservations.filter(
    (reservation) => reservation.status === "CHECKED_IN" || reservation.status === "CANCELLED",
  );

  const row = (reservation: PropertyReservation) => {
    const canCheckIn =
      reservation.status === "HELD" || reservation.status === "CONFIRMED";
    return (
      <li
        key={reservation.id}
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          padding: "10px 0",
          borderBottom: "1px solid var(--hd-hairline)",
        }}
      >
        <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
          <span style={{ fontWeight: 600, fontSize: 13.5 }}>
            {reservation.guestName}{" "}
            <span style={{ color: color.ink400, fontWeight: 400 }}>
              · {reservation.seats} {reservation.seats === 1 ? "seat" : "seats"}
            </span>
          </span>
          <span style={{ fontSize: 11.5, color: color.ink400 }}>
            {reservation.showTitle} · {timeLabel(reservation.startsAt)} ·{" "}
            {moneyLabel(reservation.amountCents)}
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Badge
            variant={
              reservation.status === "CHECKED_IN"
                ? "success"
                : reservation.status === "CANCELLED"
                  ? "red"
                  : "quiet"
            }
          >
            {STATUS_LABEL[reservation.status]}
          </Badge>
          {canCheckIn ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={checkInMutation.isPending && checkInMutation.variables === reservation.id}
              onClick={() => checkInMutation.mutate(reservation.id)}
            >
              <Icon name="check" size={14} />
              {checkInMutation.isPending && checkInMutation.variables === reservation.id
                ? "Checking in…"
                : "Check in"}
            </Button>
          ) : reservation.checkedInAt ? (
            <span style={{ fontSize: 11.5, color: color.ink400 }}>
              {timeLabel(reservation.checkedInAt)}
            </span>
          ) : null}
        </div>
      </li>
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Attendees</CardTitle>
      </CardHeader>
      <CardContent style={{ paddingTop: 4 }}>
        {checkInMutation.isError ? (
          <p role="alert" style={{ margin: "0 0 8px", fontSize: 12.5, color: color.red }}>
            {describeError(checkInMutation.error)}
          </p>
        ) : null}
        {checkInMutation.isSuccess ? (
          <p role="status" style={{ margin: "0 0 8px", fontSize: 12.5, color: color.green }}>
            {checkInMutation.data.alreadyCheckedIn
              ? "Already checked in."
              : `Checked in · ${pointsLabel(checkInMutation.data.credited)} points credited`}
          </p>
        ) : null}

        {reservationsQuery.isPending ? (
          <LoadingRegion label="Loading attendees">
            <RowSkeletons rows={3} />
          </LoadingRegion>
        ) : null}
        {reservationsQuery.isError ? (
          <EmptyRow>{describeError(reservationsQuery.error)}</EmptyRow>
        ) : null}

        {open.length > 0 ? (
          <section style={{ display: "grid", gap: 4 }}>
            <p style={{ margin: "6px 0 0", fontSize: 10, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: color.ink400 }}>
              Awaiting check-in
            </p>
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>{open.map(row)}</ul>
          </section>
        ) : null}

        {settled.length > 0 ? (
          <section style={{ display: "grid", gap: 4, marginTop: 10 }}>
            <p style={{ margin: "6px 0 0", fontSize: 10, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: color.ink400 }}>
              Recent
            </p>
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>{settled.map(row)}</ul>
          </section>
        ) : null}

        {reservationsQuery.isSuccess && reservations.length === 0 ? (
          <EmptyRow>No reservations yet.</EmptyRow>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function EventsPanel({ property }: { property: Property | null }) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"venues" | "attendees">("venues");
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<VenueKind>("SHOW");
  const [startsAt, setStartsAt] = useState("");
  const [capacity, setCapacity] = useState("40");
  const [price, setPrice] = useState("2500");
  const propertyId = property?.id ?? null;

  const venuesQuery = useQuery({
    queryKey: adminQueryKeys.venues(propertyId ?? "none"),
    queryFn: () => fetchVenues(propertyId ?? ""),
    enabled: propertyId !== null,
    staleTime: 15_000,
  });

  const createMutation = useMutation({
    mutationFn: createVenue,
    onSuccess: () => {
      setTitle("");
      setStartsAt("");
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.venues(propertyId ?? "none"),
      });
      void queryClient.invalidateQueries({ queryKey: ["shows"] });
    },
  });

  const parsedCapacity = Number(capacity);
  const parsedPrice = Number(price);
  const valid =
    propertyId !== null &&
    title.trim().length > 0 &&
    startsAt.length > 0 &&
    Number.isFinite(parsedCapacity) &&
    parsedCapacity > 0 &&
    Number.isFinite(parsedPrice) &&
    parsedPrice >= 0;

  const submit = (): void => {
    if (!valid || propertyId === null) return;
    createMutation.mutate({
      propertyId,
      title: title.trim(),
      kind,
      startsAt: new Date(startsAt).toISOString(),
      capacity: parsedCapacity,
      priceCents: Math.round(parsedPrice * 100),
    });
  };

  const refresh = (): void => {
    void queryClient.invalidateQueries({ queryKey: adminQueryKeys.venues(propertyId ?? "none") });
    void queryClient.invalidateQueries({ queryKey: ["shows"] });
  };

  return (
    <div className="hd-grid">
      <PageHeader
        eyebrow="Events"
        title={property ? `Events at ${property.name}` : "Events"}
        description="Venues, seats and guest check-in."
      />

      <Tabs value={tab} onValueChange={(value) => setTab(value as "venues" | "attendees")}>
        <TabsList>
          <TabsTrigger value="venues">Venues</TabsTrigger>
          <TabsTrigger value="attendees">Attendees</TabsTrigger>
        </TabsList>

        <TabsContent value="venues" style={{ display: "grid", gap: 16, marginTop: 14 }}>
          <Card>
            <CardHeader>
              <CardTitle>Add venue</CardTitle>
            </CardHeader>
            <CardContent style={{ display: "grid", gap: 12 }}>
              <div className="hd-form-grid">
                <div style={{ display: "grid", gap: 4 }}>
                  <Label htmlFor="venue-title">Title</Label>
                  <Input
                    id="venue-title"
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder="Sunset Ragas"
                  />
                </div>
                <div style={{ display: "grid", gap: 4 }}>
                  <Label htmlFor="venue-kind">Kind</Label>
                  <Select
                    id="venue-kind"
                    value={kind}
                    onChange={(event) => setKind(event.target.value as VenueKind)}
                  >
                    {KIND_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="hd-form-span-2" style={{ display: "grid", gap: 4 }}>
                  <Label htmlFor="venue-starts">Starts</Label>
                  <Input
                    id="venue-starts"
                    type="datetime-local"
                    value={startsAt}
                    onChange={(event) => setStartsAt(event.target.value)}
                  />
                </div>
                <div style={{ display: "grid", gap: 4 }}>
                  <Label htmlFor="venue-capacity">Capacity</Label>
                  <Input
                    id="venue-capacity"
                    type="number"
                    min={1}
                    value={capacity}
                    onChange={(event) => setCapacity(event.target.value)}
                  />
                </div>
                <div style={{ display: "grid", gap: 4 }}>
                  <Label htmlFor="venue-price">Price</Label>
                  <Input
                    id="venue-price"
                    type="number"
                    min={0}
                    step="0.01"
                    value={price}
                    onChange={(event) => setPrice(event.target.value)}
                  />
                </div>
                <Button
                  className="hd-form-span-2"
                  variant="primary"
                  disabled={!valid || createMutation.isPending}
                  onClick={submit}
                >
                  <Icon name="plus" size={16} />
                  {createMutation.isPending ? "Adding…" : "Add venue"}
                </Button>
              </div>
              {createMutation.isError ? (
                <p role="alert" style={{ margin: 0, fontSize: 12.5, color: color.red }}>
                  {describeError(createMutation.error)}
                </p>
              ) : null}
              {createMutation.isSuccess ? (
                <p role="status" style={{ margin: 0, fontSize: 12.5, color: color.green }}>
                  Venue added.
                </p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Venues</CardTitle>
            </CardHeader>
            <CardContent style={{ paddingTop: 4 }}>
              <Separator />
              {propertyId === null ? <EmptyRow>Select a property first.</EmptyRow> : null}
              {venuesQuery.isPending && propertyId !== null ? (
                <LoadingRegion label="Loading venues">
                  <RowSkeletons rows={4} />
                </LoadingRegion>
              ) : null}
              {venuesQuery.isError ? <EmptyRow>{describeError(venuesQuery.error)}</EmptyRow> : null}
              {venuesQuery.isSuccess && venuesQuery.data.length === 0 ? (
                <EmptyRow>No venues yet.</EmptyRow>
              ) : null}
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {venuesQuery.data?.map((venue) => (
                  <VenueRow key={venue.id} venue={venue} onDone={refresh} />
                ))}
              </ul>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="attendees" style={{ marginTop: 14 }}>
          {propertyId === null ? (
            <Card>
              <CardContent>
                <EmptyRow>Select a property first.</EmptyRow>
              </CardContent>
            </Card>
          ) : (
            <AttendeesPanel propertyId={propertyId} />
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
