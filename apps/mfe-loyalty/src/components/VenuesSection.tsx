import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { CSSProperties, FormEvent, ReactNode } from "react";

import { Button, Pill } from "@resort/ui";

import { createVenue, deleteVenue, fetchShows, loyaltyQueryKeys, updateVenue } from "../lib/api.js";
import type {
  CreateVenueInput,
  Property,
  Show,
  UpdateVenueInput,
  VenueKind,
} from "../lib/api.js";
import { formatDateTime, formatMoney, toDateTimeLocal } from "../lib/format.js";
import { describeError } from "../lib/graphql.js";
import { border, color, font, inputStyle, radius, space, type } from "../theme.js";
import { Notice } from "./Notice.js";

export type VenuesSectionProps = {
  role: "PROPERTY_ADMIN" | "GROUP_ADMIN";
  propertyId?: string;
  properties: Property[];
};

type Feedback = { kind: "success" | "error"; message: string };

type FieldErrors = {
  title?: string;
  startsAt?: string;
  capacity?: string;
  price?: string;
};

/** The row currently open for editing, seeded from the venue list. */
type VenueEditState = {
  venueId: string;
  title: string;
  kind: VenueKind;
  /** `datetime-local` wall clock, no timezone suffix. */
  startsAt: string;
  capacity: string;
  price: string;
  /** `Show` has no capacity field, so only send one when the admin changed it. */
  capacityTouched: boolean;
};

const KINDS: { value: VenueKind; label: string }[] = [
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

const fieldStyle: CSSProperties = {
  ...inputStyle,
  maxWidth: "100%",
  minHeight: 48,
  padding: "0 12px",
  fontSize: 15,
};

/** `datetime-local` has no timezone; format the browser's wall clock for `min`. */
function localDateTimeMin(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(
    now.getHours(),
  )}:${pad(now.getMinutes())}`;
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <label htmlFor={id} style={{ display: "grid", gap: 5 }}>
      <span style={{ ...type.eyebrow, letterSpacing: "0.1em" }}>{label}</span>
      {children}
    </label>
  );
}

/**
 * Upcoming venues for the scoped property plus a create form. Prices are
 * collected in dollars and stored as integer cents, never float dollars.
 */
export function VenuesSection({ role, propertyId, properties }: VenuesSectionProps) {
  const queryClient = useQueryClient();
  const isGroupAdmin = role === "GROUP_ADMIN";

  const [scopePropertyId, setScopePropertyId] = useState<string>(propertyId ?? "");
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<VenueKind>("SHOW");
  const [startsAt, setStartsAt] = useState("");
  const [capacity, setCapacity] = useState("");
  const [price, setPrice] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [editing, setEditing] = useState<VenueEditState | null>(null);
  const [editErrors, setEditErrors] = useState<FieldErrors>({});
  const [editError, setEditError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [rowError, setRowError] = useState<{ venueId: string; message: string } | null>(null);

  useEffect(() => {
    if (!isGroupAdmin) return;
    if (scopePropertyId) return;
    const fallback = propertyId ?? properties[0]?.id;
    if (fallback) setScopePropertyId(fallback);
  }, [isGroupAdmin, scopePropertyId, propertyId, properties]);

  const scopedPropertyId = isGroupAdmin ? scopePropertyId : propertyId;

  const showsQuery = useQuery({
    queryKey: loyaltyQueryKeys.shows(scopedPropertyId ?? null),
    queryFn: ({ signal }) => {
      if (!scopedPropertyId) throw new Error("No property in scope");
      return fetchShows(scopedPropertyId, signal);
    },
    enabled: Boolean(scopedPropertyId),
    retry: 1,
  });

  const shows = [...(showsQuery.data ?? [])]
    .filter((show) => new Date(show.startsAt).getTime() >= Date.now())
    .sort((left, right) => new Date(left.startsAt).getTime() - new Date(right.startsAt).getTime());

  const createMutation = useMutation({
    mutationFn: (input: CreateVenueInput) => createVenue(input),
    retry: 0,
    onSuccess: (show: Show) => {
      setFeedback({
        kind: "success",
        message: `${show.title} added for ${formatDateTime(show.startsAt)}.`,
      });
      setTitle("");
      setStartsAt("");
      setCapacity("");
      setPrice("");
      void queryClient.invalidateQueries({
        queryKey: loyaltyQueryKeys.shows(scopedPropertyId ?? null),
      });
    },
    onError: (error) => setFeedback({ kind: "error", message: describeError(error) }),
  });

  const updateMutation = useMutation({
    mutationFn: (input: UpdateVenueInput) => updateVenue(input),
    retry: 0,
    onSuccess: (show) => {
      setFeedback({
        kind: "success",
        message: `${show.title} updated for ${formatDateTime(show.startsAt)}.`,
      });
      setEditing(null);
      setEditErrors({});
      setEditError(null);
      void queryClient.invalidateQueries({
        queryKey: loyaltyQueryKeys.shows(scopedPropertyId ?? null),
      });
    },
    onError: (error) => setEditError(describeError(error)),
  });

  const deleteMutation = useMutation({
    mutationFn: (venueId: string) => deleteVenue(venueId),
    retry: 0,
    onSuccess: (deleted, venueId) => {
      if (deleted) {
        const venue = showsQuery.data?.find((row) => row.id === venueId);
        setFeedback({ kind: "success", message: `${venue?.title ?? "Venue"} deleted.` });
      } else {
        setRowError({ venueId, message: "The venue was not deleted." });
      }
      setConfirmDeleteId(null);
      void queryClient.invalidateQueries({
        queryKey: loyaltyQueryKeys.shows(scopedPropertyId ?? null),
      });
    },
    onError: (error, venueId) => {
      setRowError({ venueId, message: describeError(error) });
      setConfirmDeleteId(null);
    },
  });

  const startEdit = (show: Show) => {
    setEditing({
      venueId: show.id,
      title: show.title,
      kind: show.kind,
      startsAt: toDateTimeLocal(show.startsAt),
      // Real capacity, so an edit shows the true size; only submit it when the
      // admin changes it (an unchanged title edit never resizes the venue).
      capacity: String(show.capacity),
      price: (show.priceCents / 100).toFixed(2),
      capacityTouched: false,
    });
    setEditErrors({});
    setEditError(null);
    setConfirmDeleteId(null);
    setRowError(null);
    setFeedback(null);
  };

  const cancelEdit = () => {
    setEditing(null);
    setEditErrors({});
    setEditError(null);
  };

  const handleEditSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing) return;
    setEditError(null);

    const nextErrors: FieldErrors = {};
    const trimmedTitle = editing.title.trim();
    if (trimmedTitle.length < 2) nextErrors.title = "Enter a venue title.";

    const startDate = editing.startsAt ? new Date(editing.startsAt) : null;
    if (!startDate || Number.isNaN(startDate.getTime())) {
      nextErrors.startsAt = "Pick a date and time.";
    } else if (startDate.getTime() < Date.now() - 60_000) {
      nextErrors.startsAt = "Choose a future date and time.";
    }

    let capacityValue: number | null = null;
    if (editing.capacityTouched) {
      capacityValue = Number(editing.capacity);
      if (!Number.isInteger(capacityValue) || capacityValue < 1) {
        nextErrors.capacity = "Use a whole number of at least 1.";
      }
    }

    const priceValue = Number(editing.price);
    const priceCents = Math.round(priceValue * 100);
    if (editing.price.trim() === "" || !Number.isFinite(priceValue) || priceValue < 0) {
      nextErrors.price = "Enter a price of 0 or more.";
    }

    setEditErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || !startDate) return;

    const input: UpdateVenueInput = {
      venueId: editing.venueId,
      title: trimmedTitle,
      kind: editing.kind,
      startsAt: startDate.toISOString(),
      priceCents,
    };
    if (editing.capacityTouched && capacityValue !== null) input.capacity = capacityValue;
    updateMutation.mutate(input);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedback(null);

    const nextErrors: FieldErrors = {};
    const trimmedTitle = title.trim();

    if (trimmedTitle.length < 2) nextErrors.title = "Enter a venue title.";

    const startDate = startsAt ? new Date(startsAt) : null;
    if (!startDate || Number.isNaN(startDate.getTime())) {
      nextErrors.startsAt = "Pick a date and time.";
    } else if (startDate.getTime() < Date.now() - 60_000) {
      nextErrors.startsAt = "Choose a future date and time.";
    }

    const capacityValue = Number(capacity);
    if (!Number.isInteger(capacityValue) || capacityValue < 1) {
      nextErrors.capacity = "Use a whole number of at least 1.";
    }

    const priceValue = Number(price);
    const priceCents = Math.round(priceValue * 100);
    if (price.trim() === "" || !Number.isFinite(priceValue) || priceValue < 0) {
      nextErrors.price = "Enter a price of 0 or more.";
    }

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    if (!scopedPropertyId || !startDate) return;

    createMutation.mutate({
      propertyId: scopedPropertyId,
      title: trimmedTitle,
      kind,
      startsAt: startDate.toISOString(),
      capacity: capacityValue,
      priceCents,
    });
  };

  return (
    <section aria-labelledby="loyalty-venues-title" style={{ display: "grid", gap: space.md, minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: space.sm }}>
        <h3 id="loyalty-venues-title" style={type.sectionTitle}>
          Venues
        </h3>
        <Pill tone="quiet">{shows.length} upcoming</Pill>
      </div>

      {isGroupAdmin ? (
        <Field id="venue-property" label="Property">
          <select
            id="venue-property"
            value={scopePropertyId}
            onChange={(event) => setScopePropertyId(event.target.value)}
            style={fieldStyle}
          >
            {properties.map((property) => (
              <option key={property.id} value={property.id}>
                {property.name}
              </option>
            ))}
          </select>
        </Field>
      ) : null}

      {feedback ? (
        <Notice tone={feedback.kind} live>
          {feedback.message}
        </Notice>
      ) : null}

      {!scopedPropertyId ? (
        <Notice tone="error">No property in scope, so venues cannot be listed.</Notice>
      ) : null}

      {scopedPropertyId && showsQuery.isPending ? <p style={type.meta}>Loading venues…</p> : null}
      {showsQuery.isError ? (
        <Notice tone="error">{describeError(showsQuery.error)}</Notice>
      ) : null}
      {showsQuery.isSuccess && shows.length === 0 ? (
        <p style={type.meta}>No upcoming venues at this property.</p>
      ) : null}

      {shows.length > 0 ? (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: space.sm }}>
          {shows.map((show) => {
            const editTarget = editing && editing.venueId === show.id ? editing : null;
            const confirming = confirmDeleteId === show.id;
            const deleting = deleteMutation.isPending && deleteMutation.variables === show.id;
            return (
              <li
                key={show.id}
                style={{
                  display: "grid",
                  gap: 6,
                  border: border.hairline,
                  borderRadius: radius.soft,
                  background: "rgba(255, 255, 255, 0.035)",
                  padding: "12px 14px",
                  minWidth: 0,
                }}
              >
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: space.sm }}>
                  <strong style={{ fontFamily: font.body, fontSize: 14, fontWeight: 700, minWidth: 0 }}>
                    {show.title}
                  </strong>
                  <Pill tone={show.kind === "SHOW" ? "blue" : "quiet"}>{KIND_LABEL[show.kind]}</Pill>
                </div>
                <p style={{ ...type.meta, color: color.ink600 }}>
                  {formatDateTime(show.startsAt)} · {formatMoney(show.priceCents)} · {show.remaining}{" "}
                  seats left
                </p>

                {editTarget ? (
                  <form
                    onSubmit={handleEditSubmit}
                    noValidate
                    aria-label={`Edit ${show.title}`}
                    style={{ display: "grid", gap: 9, paddingTop: 4 }}
                  >
                    <Field id={`venue-edit-title-${show.id}`} label="Title">
                      <input
                        id={`venue-edit-title-${show.id}`}
                        type="text"
                        value={editTarget.title}
                        onChange={(event) =>
                          setEditing({ ...editTarget, title: event.target.value })
                        }
                        style={
                          editErrors.title ? { ...fieldStyle, borderColor: color.red } : fieldStyle
                        }
                      />
                      {editErrors.title ? (
                        <span role="alert" style={{ fontSize: 12, color: color.red }}>
                          {editErrors.title}
                        </span>
                      ) : null}
                    </Field>

                    <Field id={`venue-edit-kind-${show.id}`} label="Kind">
                      <select
                        id={`venue-edit-kind-${show.id}`}
                        value={editTarget.kind}
                        onChange={(event) =>
                          setEditing({ ...editTarget, kind: event.target.value as VenueKind })
                        }
                        style={fieldStyle}
                      >
                        {KINDS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </Field>

                    <Field id={`venue-edit-starts-${show.id}`} label="Starts at">
                      <input
                        id={`venue-edit-starts-${show.id}`}
                        type="datetime-local"
                        min={localDateTimeMin()}
                        value={editTarget.startsAt}
                        onChange={(event) =>
                          setEditing({ ...editTarget, startsAt: event.target.value })
                        }
                        style={
                          editErrors.startsAt
                            ? { ...fieldStyle, borderColor: color.red }
                            : fieldStyle
                        }
                      />
                      {editErrors.startsAt ? (
                        <span role="alert" style={{ fontSize: 12, color: color.red }}>
                          {editErrors.startsAt}
                        </span>
                      ) : null}
                    </Field>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: space.sm }}>
                      <Field id={`venue-edit-capacity-${show.id}`} label="Capacity">
                        <input
                          id={`venue-edit-capacity-${show.id}`}
                          type="number"
                          min={1}
                          step={1}
                          inputMode="numeric"
                          value={editTarget.capacity}
                          onChange={(event) =>
                            setEditing({
                              ...editTarget,
                              capacity: event.target.value,
                              capacityTouched: true,
                            })
                          }
                          style={
                            editErrors.capacity
                              ? { ...fieldStyle, borderColor: color.red }
                              : fieldStyle
                          }
                        />
                        {editErrors.capacity ? (
                          <span role="alert" style={{ fontSize: 12, color: color.red }}>
                            {editErrors.capacity}
                          </span>
                        ) : null}
                      </Field>

                      <Field id={`venue-edit-price-${show.id}`} label="Price (USD)">
                        <input
                          id={`venue-edit-price-${show.id}`}
                          type="number"
                          min={0}
                          step="0.01"
                          inputMode="decimal"
                          value={editTarget.price}
                          onChange={(event) =>
                            setEditing({ ...editTarget, price: event.target.value })
                          }
                          style={
                            editErrors.price ? { ...fieldStyle, borderColor: color.red } : fieldStyle
                          }
                        />
                        {editErrors.price ? (
                          <span role="alert" style={{ fontSize: 12, color: color.red }}>
                            {editErrors.price}
                          </span>
                        ) : null}
                      </Field>
                    </div>

                    <p style={{ ...type.meta, margin: 0 }}>
                      {show.remaining} seats left · capacity is only saved when you change it.
                    </p>

                    {editError ? <Notice tone="error">{editError}</Notice> : null}

                    <div style={{ display: "flex", flexWrap: "wrap", gap: space.sm }}>
                      <Button
                        type="submit"
                        disabled={updateMutation.isPending}
                        style={{ minHeight: 48 }}
                      >
                        {updateMutation.isPending ? "Saving…" : "Save venue"}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={updateMutation.isPending}
                        onClick={cancelEdit}
                        style={{ minHeight: 48 }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                ) : confirming ? (
                  <div
                    role="group"
                    aria-label={`Delete ${show.title}`}
                    style={{ display: "grid", gap: 8, paddingTop: 4 }}
                  >
                    <p style={{ ...type.meta, margin: 0, fontWeight: 700 }}>Delete venue?</p>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: space.sm }}>
                      <Button
                        type="button"
                        variant="danger"
                        disabled={deleting}
                        onClick={() => deleteMutation.mutate(show.id)}
                        style={{ minHeight: 48 }}
                      >
                        {deleting ? "Deleting…" : "Confirm delete"}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={deleting}
                        onClick={() => setConfirmDeleteId(null)}
                        style={{ minHeight: 48 }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      justifyContent: "flex-end",
                      gap: 4,
                    }}
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => startEdit(show)}
                      style={{ minHeight: 48 }}
                    >
                      Edit
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setConfirmDeleteId(show.id);
                        setRowError(null);
                        setFeedback(null);
                      }}
                      style={{ minHeight: 48, color: color.red }}
                    >
                      Delete
                    </Button>
                  </div>
                )}

                {rowError?.venueId === show.id && !confirming ? (
                  <Notice tone="error">{rowError.message}</Notice>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}

      <form
        onSubmit={handleSubmit}
        noValidate
        aria-label="Add venue"
        style={{
          display: "grid",
          gap: 9,
          borderTop: border.hairline,
          paddingTop: space.md,
        }}
      >
        <p style={{ ...type.eyebrow }}>Add a venue</p>

        <Field id="venue-title" label="Title">
          <input
            id="venue-title"
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            style={fieldErrors.title ? { ...fieldStyle, borderColor: color.red } : fieldStyle}
            placeholder="Sunset Jazz Night"
          />
          {fieldErrors.title ? (
            <span role="alert" style={{ fontSize: 12, color: color.red }}>
              {fieldErrors.title}
            </span>
          ) : null}
        </Field>

        <Field id="venue-kind" label="Kind">
          <select
            id="venue-kind"
            value={kind}
            onChange={(event) => setKind(event.target.value as VenueKind)}
            style={fieldStyle}
          >
            {KINDS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>

        <Field id="venue-starts" label="Starts at">
          <input
            id="venue-starts"
            type="datetime-local"
            min={localDateTimeMin()}
            value={startsAt}
            onChange={(event) => setStartsAt(event.target.value)}
            style={fieldErrors.startsAt ? { ...fieldStyle, borderColor: color.red } : fieldStyle}
          />
          {fieldErrors.startsAt ? (
            <span role="alert" style={{ fontSize: 12, color: color.red }}>
              {fieldErrors.startsAt}
            </span>
          ) : null}
        </Field>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: space.sm }}>
          <Field id="venue-capacity" label="Capacity">
            <input
              id="venue-capacity"
              type="number"
              min={1}
              step={1}
              inputMode="numeric"
              value={capacity}
              onChange={(event) => setCapacity(event.target.value)}
              style={fieldErrors.capacity ? { ...fieldStyle, borderColor: color.red } : fieldStyle}
              placeholder="60"
            />
            {fieldErrors.capacity ? (
              <span role="alert" style={{ fontSize: 12, color: color.red }}>
                {fieldErrors.capacity}
              </span>
            ) : null}
          </Field>

          <Field id="venue-price" label="Price (USD)">
            <input
              id="venue-price"
              type="number"
              min={0}
              step="0.01"
              inputMode="decimal"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              style={fieldErrors.price ? { ...fieldStyle, borderColor: color.red } : fieldStyle}
              placeholder="25.00"
            />
            {fieldErrors.price ? (
              <span role="alert" style={{ fontSize: 12, color: color.red }}>
                {fieldErrors.price}
              </span>
            ) : null}
          </Field>
        </div>

        <Button type="submit" disabled={createMutation.isPending} style={{ width: "100%", minHeight: 48 }}>
          {createMutation.isPending ? "Adding…" : "Add venue"}
        </Button>
      </form>
    </section>
  );
}
