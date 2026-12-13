import type { EarnCategory } from "@resort/contracts";

import {
  GraphQLRequestError,
  describeError,
  graphqlRequest,
  isUnauthorizedError,
} from "./graphql.js";
import type { ShellScope } from "./scope.js";

export type AccountRole = NonNullable<ShellScope["role"]>;

export type Account = {
  id: string;
  email: string;
  displayName: string;
  role: AccountRole;
  propertyId: string | null;
};

/**
 * Headline earn configuration for one property: the base non-gaming coins per
 * dollar plus the live boost. `effectiveCoinsPerDollar` is what the guest
 * actually earns right now, so the Book header can quote one honest number.
 */
export type Property = {
  id: string;
  slug: string;
  name: string;
  occupancyPct: number | null;
  offerTitle: string | null;
  baseCoinsPerDollar: number;
  boostMultiplier: number;
  effectiveCoinsPerDollar: number;
};

/** Mirrors the `VenueKind` enum in the web BFF schema. */
export type VenueKind = "SHOW" | "DINING" | "CABANA" | "TABLE";

export type Show = {
  id: string;
  propertyId: string;
  title: string;
  kind: VenueKind;
  startsAt: string;
  capacity: number;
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

export type PerkVoucherStatus = "ISSUED" | "REDEEMED";

/**
 * One awaited perk voucher as the desk validates it. `token` is the signed
 * `hp1:` payload the guest shows; `id` is the redemption the desk reports.
 */
export type PerkVoucher = {
  id: string;
  perkId: string;
  perkName: string;
  description: string;
  category: EarnCategory;
  pointCost: number;
  propertyId: string | null;
  propertyName: string | null;
  memberName: string;
  token: string;
  expiresAt: string;
  status: PerkVoucherStatus;
  redeemedAt: string | null;
};

export type RedeemPerkVoucherResult = {
  voucher: PerkVoucher;
  /** True on a replay: the voucher was already spent, no second debit landed. */
  alreadyRedeemed: boolean;
};

/** Guest and venue detail joined for the staff desk and event attendee lists. */
export type PropertyReservation = {
  id: string;
  propertyId: string;
  showId: string;
  showTitle: string;
  showKind: VenueKind;
  startsAt: string;
  accountId: string;
  guestName: string;
  guestEmail: string;
  seats: number;
  amountCents: number;
  status: ReservationStatus;
  pointsQuoted: number | null;
  pointsEarned: number | null;
  createdAt: string;
  checkedInAt: string | null;
};

/**
 * One guest's play-limit state for the staff desk. `memberLocks` only returns
 * rows that are currently locked; the spend fields are what Support needs to
 * decide whether an unlock is legitimate.
 */
export type MemberLock = {
  accountId: string;
  displayName: string;
  email: string;
  propertyId: string | null;
  propertyName: string | null;
  locked: boolean;
  lockedAt: string | null;
  spentTodayCents: number;
  dailyCapCents: number | null;
};

export type CreateVenueInput = {
  propertyId: string;
  title: string;
  kind: VenueKind;
  startsAt: string;
  capacity: number;
  priceCents: number;
};

export type UpdateVenueInput = {
  venueId: string;
  title?: string;
  kind?: VenueKind;
  startsAt?: string;
  capacity?: number;
  priceCents?: number;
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

const PROPERTY_RESERVATION_FIELDS = `
  id
  propertyId
  showId
  showTitle
  showKind
  startsAt
  accountId
  guestName
  guestEmail
  seats
  amountCents
  status
  pointsQuoted
  pointsEarned
  createdAt
  checkedInAt
`;

const MEMBER_LOCK_FIELDS = `
  accountId
  displayName
  email
  propertyId
  propertyName
  locked
  lockedAt
  spentTodayCents
  dailyCapCents
`;

const SHOW_FIELDS = `
  id
  propertyId
  title
  kind
  startsAt
  capacity
  remaining
  priceCents
`;

const PROPERTIES_QUERY = `query Properties {
  properties {
    id
    slug
    name
    occupancyPct
    offerTitle
    baseCoinsPerDollar
    boostMultiplier
    effectiveCoinsPerDollar
  }
}`;

// Same document shape as the shell's fetchMe so both observers share one cache entry.
const ME_QUERY = `query Me {
  me { id email displayName role propertyId }
}`;

const SHOWS_QUERY = `query Shows($propertyId: ID!) {
  shows(propertyId: $propertyId) { ${SHOW_FIELDS} }
}`;

const PROPERTY_RESERVATIONS_QUERY = `query PropertyReservations($propertyId: ID, $showId: ID) {
  propertyReservations(propertyId: $propertyId, showId: $showId) {
    ${PROPERTY_RESERVATION_FIELDS}
  }
}`;

const EARN_PREVIEW_QUERY = `query EarnPreview($propertyId: ID!, $category: EarnCategory!, $amountCents: Int!) {
  earnPreview(propertyId: $propertyId, category: $category, amountCents: $amountCents) {
    ${EARN_FIELDS}
  }
}`;

const MEMBER_LOCKS_QUERY = `query MemberLocks($search: String) {
  memberLocks(search: $search) { ${MEMBER_LOCK_FIELDS} }
}`;

const UNLOCK_MEMBER_MUTATION = `mutation UnlockMember($accountId: ID!) {
  unlockMember(accountId: $accountId) { ${MEMBER_LOCK_FIELDS} }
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

const PERK_VOUCHER_FIELDS = `
  id
  perkId
  perkName
  description
  category
  pointCost
  propertyId
  propertyName
  memberName
  token
  expiresAt
  status
  redeemedAt
`;

const REDEEM_PERK_VOUCHER_MUTATION = `mutation RedeemPerkVoucher($token: String!) {
  redeemPerkVoucher(token: $token) {
    voucher { ${PERK_VOUCHER_FIELDS} }
    alreadyRedeemed
  }
}`;

const CREATE_VENUE_MUTATION = `mutation CreateVenue(
  $propertyId: ID!
  $title: String!
  $kind: VenueKind!
  $startsAt: DateTime!
  $capacity: Int!
  $priceCents: Int!
) {
  createVenue(
    propertyId: $propertyId
    title: $title
    kind: $kind
    startsAt: $startsAt
    capacity: $capacity
    priceCents: $priceCents
  ) { ${SHOW_FIELDS} }
}`;

const UPDATE_VENUE_MUTATION = `mutation UpdateVenue(
  $venueId: ID!
  $title: String
  $kind: VenueKind
  $startsAt: DateTime
  $capacity: Int
  $priceCents: Int
) {
  updateVenue(
    venueId: $venueId
    title: $title
    kind: $kind
    startsAt: $startsAt
    capacity: $capacity
    priceCents: $priceCents
  ) { ${SHOW_FIELDS} }
}`;

export const queryKeys = {
  // Root "shell" keys are shared with the host so one fetch serves both.
  me: ["shell", "me"] as const,
  /**
   * A dedicated key: the shell caches the four-field property document under
   * `["shell","properties"]`, and React Query would hand that smaller payload
   * to any observer of the same key. The Book header needs the rate fields, so
   * it owns its own entry rather than racing the shell's document.
   */
  propertiesWithRates: ["shows", "properties", "rates"] as const,
  wallet: ["wallet"] as const,
  /**
   * Guest Passes and the staff desk share this root: validating a voucher in
   * the lobby must retire it in the member's wallet without a reload.
   */
  perkVouchersRoot: ["perkvouchers"] as const,
  showsRoot: ["shows"] as const,
  shows: (propertyId: string) => ["shows", propertyId] as const,
  reservations: ["reservations"] as const,
  earnPreview: (propertyId: string, category: EarnCategory, amountCents: number) =>
    ["earnPreview", propertyId, category, amountCents] as const,
  staffReservationsRoot: ["staff", "reservations"] as const,
  propertyReservations: (propertyId: string, showId?: string) =>
    ["staff", "reservations", propertyId, showId ?? "all"] as const,
  memberLocksRoot: ["staff", "memberLocks"] as const,
  memberLocks: (search: string) =>
    ["staff", "memberLocks", normalizeMemberLockSearch(search) ?? "all"] as const,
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

export async function fetchPropertyReservations(
  propertyId: string,
  showId?: string,
): Promise<PropertyReservation[]> {
  const data = await graphqlRequest<{ propertyReservations: PropertyReservation[] }>(
    PROPERTY_RESERVATIONS_QUERY,
    { propertyId, showId: showId ?? null },
  );
  return data.propertyReservations;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readCount(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * The member-locks payload is plain JSON, so it is narrowed here instead of
 * trusting the generic: a renamed or missing field must fail loudly at the
 * boundary rather than render "undefined" beside a guest's name.
 */
export function parseMemberLock(value: unknown): MemberLock {
  const row: Record<string, unknown> = isRecord(value) ? value : {};
  const accountId = readText(row.accountId);
  if (!accountId) {
    throw new GraphQLRequestError("The server returned an unreadable member lock.", {
      code: "malformed_response",
    });
  }
  const email = readText(row.email) ?? "";
  return {
    accountId,
    displayName: readText(row.displayName) ?? (email.length > 0 ? email : accountId),
    email,
    propertyId: readText(row.propertyId),
    propertyName: readText(row.propertyName),
    locked: row.locked === true,
    lockedAt: readText(row.lockedAt),
    spentTodayCents: readCount(row.spentTodayCents) ?? 0,
    dailyCapCents: readCount(row.dailyCapCents),
  };
}

export function parseMemberLocks(value: unknown): MemberLock[] {
  if (!Array.isArray(value)) {
    throw new GraphQLRequestError("The server returned an unreadable member lock list.", {
      code: "malformed_response",
    });
  }
  const rows: readonly unknown[] = value;
  return rows.map((row) => parseMemberLock(row));
}

/** Trimmed search term, or `null` so an empty box and an all-whitespace box share one cache entry. */
export function normalizeMemberLockSearch(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export async function fetchMemberLocks(search?: string): Promise<MemberLock[]> {
  const data = await graphqlRequest<{ memberLocks: unknown }>(MEMBER_LOCKS_QUERY, {
    search: normalizeMemberLockSearch(search ?? ""),
  });
  return parseMemberLocks(data.memberLocks);
}

/**
 * Clears the lock and today's spend for one member. The returned row is already
 * unlocked; callers still invalidate the list because the server is the source
 * of truth for who remains locked.
 */
export async function unlockMember(accountId: string): Promise<MemberLock> {
  const data = await graphqlRequest<{ unlockMember: unknown }>(UNLOCK_MEMBER_MUTATION, {
    accountId,
  });
  return parseMemberLock(data.unlockMember);
}

const EARN_CATEGORIES: readonly EarnCategory[] = [
  "ROOM",
  "DINING",
  "SHOW",
  "TABLE",
  "SPA",
  "GAMING",
  "PROMO",
  "COMP",
];

function isEarnCategory(value: unknown): value is EarnCategory {
  return typeof value === "string" && EARN_CATEGORIES.some((category) => category === value);
}

/**
 * Narrows one voucher instead of trusting the generic. Only the redemption id
 * is mandatory — without it the desk cannot report what it validated — while
 * display fields degrade to empty text rather than throwing the verdict away.
 */
export function parsePerkVoucher(value: unknown): PerkVoucher {
  const row: Record<string, unknown> = isRecord(value) ? value : {};
  const id = readText(row.id);
  if (!id) {
    throw new GraphQLRequestError("The server returned an unreadable perk voucher.", {
      code: "malformed_response",
    });
  }
  return {
    id,
    perkId: readText(row.perkId) ?? "",
    perkName: readText(row.perkName) ?? "",
    description: readText(row.description) ?? "",
    // A perk payout is itself a comp, so COMP is the honest fallback for a
    // category the desk never renders.
    category: isEarnCategory(row.category) ? row.category : "COMP",
    pointCost: readCount(row.pointCost) ?? 0,
    propertyId: readText(row.propertyId),
    propertyName: readText(row.propertyName),
    memberName: readText(row.memberName) ?? "",
    token: readText(row.token) ?? "",
    expiresAt: readText(row.expiresAt) ?? "",
    status: row.status === "REDEEMED" ? "REDEEMED" : "ISSUED",
    redeemedAt: readText(row.redeemedAt),
  };
}

export function parseRedeemPerkVoucherResult(value: unknown): RedeemPerkVoucherResult {
  const row: Record<string, unknown> = isRecord(value) ? value : {};
  if (!isRecord(row.voucher)) {
    throw new GraphQLRequestError("The server returned an unreadable perk voucher.", {
      code: "malformed_response",
    });
  }
  return {
    voucher: parsePerkVoucher(row.voucher),
    alreadyRedeemed: row.alreadyRedeemed === true,
  };
}

/**
 * Desk copy for a failed voucher validation. Each server code has one honest
 * next step, so they are mapped here instead of surfacing raw messages: an
 * expired token must be reissued in Wallet, a tampered one must not retry, and
 * a property-scoped voucher can only be honoured at its own venue.
 */
export function describePerkVoucherError(error: unknown): { title: string; detail: string } {
  if (error instanceof GraphQLRequestError) {
    switch (error.code) {
      case "perk_expired":
        return {
          title: "Voucher expired",
          detail: "Voucher expired — ask the guest to redeem again in Wallet.",
        };
      case "perk_invalid":
        return { title: "Voucher rejected", detail: "That voucher is not valid." };
      case "forbidden":
        return {
          title: "Wrong property",
          detail: "This voucher belongs to another property.",
        };
      case "unauthorized":
        return {
          title: "Session expired",
          detail: "Sign in again through the resort shell, then scan the voucher.",
        };
      default:
        break;
    }
  }
  if (isUnauthorizedError(error)) {
    return {
      title: "Session expired",
      detail: "Sign in again through the resort shell, then scan the voucher.",
    };
  }
  return { title: "Voucher check failed", detail: describeError(error) };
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
 * Validates a signed `hp1:` voucher at the desk. The server is the only
 * verifier: a replay resolves with `alreadyRedeemed` and never debits twice.
 */
export async function redeemPerkVoucher(token: string): Promise<RedeemPerkVoucherResult> {
  const data = await graphqlRequest<{ redeemPerkVoucher: unknown }>(REDEEM_PERK_VOUCHER_MUTATION, {
    token,
  });
  return parseRedeemPerkVoucherResult(data.redeemPerkVoucher);
}

export async function createVenue(input: CreateVenueInput): Promise<Show> {
  const data = await graphqlRequest<{ createVenue: Show }>(CREATE_VENUE_MUTATION, {
    propertyId: input.propertyId,
    title: input.title,
    kind: input.kind,
    startsAt: input.startsAt,
    capacity: input.capacity,
    priceCents: input.priceCents,
  });
  return data.createVenue;
}

export async function updateVenue(input: UpdateVenueInput): Promise<Show> {
  const data = await graphqlRequest<{ updateVenue: Show }>(UPDATE_VENUE_MUTATION, {
    venueId: input.venueId,
    title: input.title ?? null,
    kind: input.kind ?? null,
    startsAt: input.startsAt ?? null,
    capacity: input.capacity ?? null,
    priceCents: input.priceCents ?? null,
  });
  return data.updateVenue;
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
