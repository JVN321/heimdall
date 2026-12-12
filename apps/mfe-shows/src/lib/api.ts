import type { EarnCategory } from "@resort/contracts";

import { graphqlRequest } from "./graphql.js";
import type { ShellScope } from "./scope.js";

export type AccountRole = NonNullable<ShellScope["role"]>;

export type Account = {
  id: string;
  email: string;
  displayName: string;
  role: AccountRole;
  propertyId: string | null;
};

export type Property = {
  id: string;
  slug: string;
  name: string;
  occupancyPct: number | null;
};

/** Mirrors the `VenueKind` enum in the web BFF schema. */
export type VenueKind = "SHOW" | "DINING" | "CABANA" | "TABLE";

export type Show = {
  id: string;
  title: string;
  kind: VenueKind;
  startsAt: string;
  remaining: number;
  priceCents: number;
};

export type EarnQuote = {
  basePoints: number;
  tierBonusPoints: number;
  boostPoints: number;
  thresholdBonus: number;
  totalPoints: number;
  multiplierBps: number;
  boostLabel: string | null;
  boostExhausted: boolean;
  occupancyPct: number | null;
};

export type ReservationStatus = "HELD" | "CONFIRMED" | "CHECKED_IN" | "CANCELLED";

export type Reservation = {
  id: string;
  propertyId: string;
  showId: string;
  status: ReservationStatus;
  seats: number;
  amountCents: number;
  pointsQuoted: number | null;
  pointsEarned: number | null;
  earnMultiplierBps: number;
  createdAt: string;
  checkedInAt: string | null;
  /** Signed one-time QR payload; null after check-in or cancellation. */
  passToken: string | null;
  passExpiresAt: string | null;
  /** Dev/demo preview: a genuinely expired signed token, rejected by the server. */
  expiredPassToken: string | null;
};

export type BookingResult = {
  reservation: Reservation;
  earn: EarnQuote;
};

export type CheckInResult = {
  reservation: Reservation;
  credited: number;
  alreadyCheckedIn: boolean;
};

/** Seat ceiling enforced by `createReservation` in packages/core. */
export const MAX_SEATS_PER_BOOKING = 8;

const EARN_FIELDS = `
  basePoints
  tierBonusPoints
  boostPoints
  thresholdBonus
  totalPoints
  multiplierBps
  boostLabel
  boostExhausted
  occupancyPct
`;

const RESERVATION_FIELDS = `
  id
  propertyId
  showId
  status
  seats
  amountCents
  pointsQuoted
  pointsEarned
  earnMultiplierBps
  createdAt
  checkedInAt
  passToken
  passExpiresAt
  expiredPassToken
`;

const PROPERTIES_QUERY = `query Properties {
  properties { id slug name occupancyPct }
}`;

// Same document shape as the shell's fetchMe so both observers share one cache entry.
const ME_QUERY = `query Me {
  me { id email displayName role propertyId }
}`;

const SHOWS_QUERY = `query Shows($propertyId: ID!) {
  shows(propertyId: $propertyId) {
    id
    title
    kind
    startsAt
    remaining
    priceCents
  }
}`;

const EARN_PREVIEW_QUERY = `query EarnPreview($propertyId: ID!, $category: EarnCategory!, $amountCents: Int!) {
  earnPreview(propertyId: $propertyId, category: $category, amountCents: $amountCents) {
    ${EARN_FIELDS}
  }
}`;

const RESERVATIONS_QUERY = `query Reservations {
  reservations { ${RESERVATION_FIELDS} }
}`;

const BOOK_SHOW_MUTATION = `mutation BookShow($showId: ID!, $seats: Int!) {
  bookShow(showId: $showId, seats: $seats) {
    reservation { ${RESERVATION_FIELDS} }
    earn { ${EARN_FIELDS} }
  }
}`;

const CANCEL_RESERVATION_MUTATION = `mutation CancelReservation($id: ID!) {
  cancelReservation(id: $id) { ${RESERVATION_FIELDS} }
}`;

const CHECK_IN_MUTATION = `mutation CheckInReservation($id: ID!, $passToken: String) {
  checkInReservation(id: $id, passToken: $passToken) {
    reservation { ${RESERVATION_FIELDS} }
    credited
    alreadyCheckedIn
  }
}`;

export const queryKeys = {
  // Root "shell" keys are shared with the host so one fetch serves both.
  me: ["shell", "me"] as const,
  properties: ["shell", "properties"] as const,
  wallet: ["wallet"] as const,
  showsRoot: ["shows"] as const,
  shows: (propertyId: string) => ["shows", propertyId] as const,
  reservations: ["reservations"] as const,
  earnPreview: (propertyId: string, category: EarnCategory, amountCents: number) =>
    ["earnPreview", propertyId, category, amountCents] as const,
};

export async function fetchProperties(): Promise<Property[]> {
  const data = await graphqlRequest<{ properties: Property[] }>(PROPERTIES_QUERY);
  return data.properties;
}

export async function fetchMe(): Promise<Account | null> {
  const data = await graphqlRequest<{ me: Account | null }>(ME_QUERY);
  return data.me;
}

export async function fetchShows(propertyId: string): Promise<Show[]> {
  const data = await graphqlRequest<{ shows: Show[] }>(SHOWS_QUERY, { propertyId });
  return data.shows;
}

export async function fetchEarnPreview(
  propertyId: string,
  category: EarnCategory,
  amountCents: number,
): Promise<EarnQuote> {
  const data = await graphqlRequest<{ earnPreview: EarnQuote }>(EARN_PREVIEW_QUERY, {
    propertyId,
    category,
    amountCents,
  });
  return data.earnPreview;
}

export async function fetchReservations(): Promise<Reservation[]> {
  const data = await graphqlRequest<{ reservations: Reservation[] }>(RESERVATIONS_QUERY);
  return data.reservations;
}

export async function bookShow(
  showId: string,
  seats: number,
  idempotencyKey: string,
): Promise<BookingResult> {
  const data = await graphqlRequest<{ bookShow: BookingResult }>(
    BOOK_SHOW_MUTATION,
    { showId, seats },
    { idempotencyKey },
  );
  return data.bookShow;
}

export async function cancelReservation(id: string): Promise<Reservation> {
  const data = await graphqlRequest<{ cancelReservation: Reservation }>(
    CANCEL_RESERVATION_MUTATION,
    { id },
  );
  return data.cancelReservation;
}

export async function checkInReservation(
  id: string,
  passToken?: string,
): Promise<CheckInResult> {
  const data = await graphqlRequest<{ checkInReservation: CheckInResult }>(
    CHECK_IN_MUTATION,
    { id, passToken: passToken ?? null },
  );
  return data.checkInReservation;
}

/**
 * The BFF has no `CABANA` earn category: cabanas settle under `SHOW` in
 * `createReservation`, so the preview uses the same bucket here.
 */
export function earnCategoryForKind(kind: VenueKind): EarnCategory {
  switch (kind) {
    case "DINING":
      return "DINING";
    case "TABLE":
      return "TABLE";
    case "CABANA":
      return "SHOW";
    case "SHOW":
      return "SHOW";
  }
}
