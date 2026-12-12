import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";

import type { Db } from "../outbox/write.js";
import { writeOutbox } from "../outbox/write.js";
import { properties, reservations, shows } from "../db/schema.js";
import { InvalidStateError, NotFoundError } from "../booking/service.js";

export type VenueKind = "SHOW" | "DINING" | "CABANA" | "TABLE";

export type CreateVenueInput = {
  propertyId: string;
  title: string;
  kind: VenueKind;
  startsAt: Date;
  capacity: number;
  priceCents: number;
};

export type UpdateVenueInput = {
  propertyId: string;
  venueId: string;
  title?: string;
  kind?: VenueKind;
  startsAt?: Date;
  capacity?: number;
  priceCents?: number;
};

export type DeleteVenueInput = {
  propertyId: string;
  venueId: string;
};

const VENUE_KINDS: VenueKind[] = ["SHOW", "DINING", "CABANA", "TABLE"];
const SLUG_SUFFIX_LENGTH = 6;
const SLUG_BASE_MAX = 40;

function slugBase(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_BASE_MAX)
    .replace(/-+$/g, "");
  return base.length > 0 ? base : "venue";
}

function slugSuffix(): string {
  return randomUUID().replace(/-/g, "").slice(0, SLUG_SUFFIX_LENGTH);
}

function validateTitle(raw: string): string {
  const title = raw.trim();
  if (title.length < 2 || title.length > 120) {
    throw new InvalidStateError("Venue title must be between 2 and 120 characters");
  }
  return title;
}

function validateKind(kind: VenueKind): void {
  if (!VENUE_KINDS.includes(kind)) {
    throw new InvalidStateError("Unknown venue kind");
  }
}

function validateCapacity(capacity: number): void {
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 1_000) {
    throw new InvalidStateError("Capacity must be an integer between 1 and 1000");
  }
}

function validatePrice(priceCents: number): void {
  if (!Number.isInteger(priceCents) || priceCents < 0) {
    throw new InvalidStateError("Price must be a non-negative integer number of cents");
  }
}

function validateStartsAt(startsAt: Date): void {
  if (!(startsAt instanceof Date) || Number.isNaN(startsAt.getTime())) {
    throw new InvalidStateError("startsAt must be a valid ISO-8601 date-time");
  }
}

/**
 * Admin venue creation. `remaining` starts at `capacity`, the slug is unique
 * per property, and the show row plus its outbox event commit together.
 * Role and property scope are enforced by the GraphQL resolver before this.
 */
export async function createVenue(db: Db, input: CreateVenueInput) {
  const title = validateTitle(input.title);
  validateKind(input.kind);
  validateCapacity(input.capacity);
  validatePrice(input.priceCents);
  validateStartsAt(input.startsAt);

  return db.transaction(async (tx) => {
    const [property] = await tx
      .select({ id: properties.id })
      .from(properties)
      .where(eq(properties.id, input.propertyId));
    if (!property) throw new NotFoundError("Property");

    const base = slugBase(title);
    let slug = "";
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const candidate = `${base}-${slugSuffix()}`;
      const [existing] = await tx
        .select({ id: shows.id })
        .from(shows)
        .where(and(eq(shows.propertyId, input.propertyId), eq(shows.slug, candidate)));
      if (!existing) {
        slug = candidate;
        break;
      }
    }
    if (!slug) throw new Error("could not allocate a unique venue slug");

    const [show] = await tx
      .insert(shows)
      .values({
        propertyId: input.propertyId,
        slug,
        title,
        kind: input.kind,
        startsAt: input.startsAt,
        capacity: input.capacity,
        remaining: input.capacity,
        priceCents: input.priceCents,
      })
      .returning();
    if (!show) throw new Error("show insert returned nothing");

    await writeOutbox(tx, {
      aggregateType: "show",
      aggregateId: show.id,
      eventType: "show.created",
      payload: {
        showId: show.id,
        propertyId: show.propertyId,
        title: show.title,
        kind: show.kind,
        startsAt: show.startsAt.toISOString(),
        capacity: show.capacity,
        remaining: show.remaining,
        priceCents: show.priceCents,
      },
    });

    return show;
  });
}

/**
 * Edit a venue in place. The slug is intentionally frozen so shared links and
 * passes keep resolving; only the presented fields change. Shrinking capacity
 * below the seats already sold is refused — `remaining` is always recomputed
 * from the sold count so inventory can never be conjured back.
 */
export async function updateVenue(db: Db, input: UpdateVenueInput) {
  if (
    input.title === undefined &&
    input.kind === undefined &&
    input.startsAt === undefined &&
    input.capacity === undefined &&
    input.priceCents === undefined
  ) {
    throw new InvalidStateError("Nothing to update");
  }

  const title = input.title === undefined ? undefined : validateTitle(input.title);
  if (input.kind !== undefined) validateKind(input.kind);
  if (input.capacity !== undefined) validateCapacity(input.capacity);
  if (input.priceCents !== undefined) validatePrice(input.priceCents);
  if (input.startsAt !== undefined) validateStartsAt(input.startsAt);

  return db.transaction(async (tx) => {
    const [show] = await tx
      .select()
      .from(shows)
      .where(eq(shows.id, input.venueId))
      .for("update");
    if (!show || show.propertyId !== input.propertyId) throw new NotFoundError("Venue");

    const sold = show.capacity - show.remaining;
    let remaining = show.remaining;
    if (input.capacity !== undefined) {
      if (input.capacity < sold) {
        throw new InvalidStateError(
          `Capacity cannot be below the ${sold} seats already sold`,
        );
      }
      remaining = input.capacity - sold;
    }

    const [updated] = await tx
      .update(shows)
      .set({
        ...(title === undefined ? {} : { title }),
        ...(input.kind === undefined ? {} : { kind: input.kind }),
        ...(input.startsAt === undefined ? {} : { startsAt: input.startsAt }),
        ...(input.capacity === undefined ? {} : { capacity: input.capacity, remaining }),
        ...(input.priceCents === undefined ? {} : { priceCents: input.priceCents }),
      })
      .where(eq(shows.id, show.id))
      .returning();
    if (!updated) throw new Error("show update returned nothing");

    await writeOutbox(tx, {
      aggregateType: "show",
      aggregateId: updated.id,
      eventType: "show.updated",
      payload: {
        showId: updated.id,
        propertyId: updated.propertyId,
        slug: updated.slug,
        previous: {
          title: show.title,
          kind: show.kind,
          startsAt: show.startsAt.toISOString(),
          capacity: show.capacity,
          remaining: show.remaining,
          priceCents: show.priceCents,
        },
        title: updated.title,
        kind: updated.kind,
        startsAt: updated.startsAt.toISOString(),
        capacity: updated.capacity,
        remaining: updated.remaining,
        priceCents: updated.priceCents,
      },
    });

    return updated;
  });
}

/**
 * Delete a venue. Any reservation — even a cancelled one — keeps the show row
 * alive: deleting it would orphan a guest's history and the earn ledger trail.
 */
export async function deleteVenue(db: Db, input: DeleteVenueInput): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [show] = await tx
      .select()
      .from(shows)
      .where(eq(shows.id, input.venueId))
      .for("update");
    if (!show || show.propertyId !== input.propertyId) throw new NotFoundError("Venue");

    const [booking] = await tx
      .select({ id: reservations.id })
      .from(reservations)
      .where(eq(reservations.showId, show.id))
      .limit(1);
    if (booking) {
      throw new InvalidStateError("This venue has reservations and cannot be deleted");
    }

    await tx.delete(shows).where(eq(shows.id, show.id));

    await writeOutbox(tx, {
      aggregateType: "show",
      aggregateId: show.id,
      eventType: "show.deleted",
      payload: {
        showId: show.id,
        propertyId: show.propertyId,
        slug: show.slug,
        title: show.title,
        kind: show.kind,
        startsAt: show.startsAt.toISOString(),
      },
    });

    return true;
  });
}
