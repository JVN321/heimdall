import type {
  EarnCategory,
  EntryType,
  LedgerSource,
  PropertyStatus,
} from "@resort/contracts";

import { graphqlRequest } from "./graphql.js";

/**
 * Response types mirror `apps/bff-web/src/graphql/schema.ts`. The server is the
 * contract owner; keep these in sync with the BFF, never invent fields.
 */

export type Wallet = {
  points: number;
  /** A configured tier name (`SILVER`, `RUBY`, …), not a closed union. */
  tier: string;
  tierCredits: number;
  version: number;
};

/** Mirrors the BFF `LoyaltyTier`; only `name`/`minTierCredits` feed the ladder. */
export type LoyaltyTier = {
  id: string;
  name: string;
  minTierCredits: number;
  memberCount: number;
};

export type LedgerEntry = {
  id: string;
  points: number;
  source: LedgerSource;
  entryType: EntryType;
  multiplierBps: number;
  moneyCents: number | null;
  createdAt: string;
};

export type Perk = {
  id: string;
  propertyId: string | null;
  name: string;
  description: string;
  category: EarnCategory;
  pointCost: number;
  active: boolean;
};

export type Property = {
  id: string;
  slug: string;
  name: string;
  timezone: string;
  currency: string;
  status: PropertyStatus;
  offerTitle: string | null;
  occupancyPct: number | null;
  /** Base non-gaming coins per ₹1 at this property. */
  baseCoinsPerDollar: number;
  /** Live occupancy boost; 1 means the base rate is paying. */
  boostMultiplier: number;
  /** `baseCoinsPerDollar × boostMultiplier`. */
  effectiveCoinsPerDollar: number;
};

/** `setOccupancy` only echoes the profile, not the earn ladder. */
export type PropertyOccupancy = Pick<Property, "id" | "slug" | "name" | "occupancyPct">;

/** Mirrors `AccountRole` / `AccountStatus` / `VenueKind` in the BFF schema. */
export type TeamRole = "GUEST" | "STAFF" | "PROPERTY_ADMIN" | "GROUP_ADMIN";
export type TeamMemberStatus = "ACTIVE" | "SUSPENDED" | "DELETED";
export type CreatableTeamRole = "STAFF" | "PROPERTY_ADMIN";
export type VenueKind = "SHOW" | "DINING" | "CABANA" | "TABLE";

export type TeamMember = {
  id: string;
  email: string;
  displayName: string;
  role: TeamRole;
  propertyId: string | null;
  status: TeamMemberStatus;
  createdAt: string;
};

export type Show = {
  id: string;
  title: string;
  kind: VenueKind;
  startsAt: string;
  capacity: number;
  remaining: number;
  priceCents: number;
};

export type CreateTeamMemberInput = {
  email: string;
  password: string;
  displayName: string;
  role: CreatableTeamRole;
  propertyId: string;
};

export type CreateVenueInput = {
  propertyId: string;
  title: string;
  kind: VenueKind;
  startsAt: string;
  capacity: number;
  priceCents: number;
};

/** Omitted fields keep their stored value; a blank password is never sent. */
export type UpdateTeamMemberInput = {
  accountId: string;
  displayName?: string;
  role?: CreatableTeamRole;
  password?: string;
};

export type UpdateVenueInput = {
  venueId: string;
  title?: string;
  kind?: VenueKind;
  startsAt?: string;
  capacity?: number;
  priceCents?: number;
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

export type RedeemResult = {
  perk: { id: string; name: string; pointCost: number };
  wallet: Wallet;
  pointsSpent: number;
};

/** Root-level keys so the shell's SSE listener can invalidate the same caches. */
export const loyaltyQueryKeys = {
  wallet: ["wallet"] as const,
  tiers: ["tiers"] as const,
  ledger: ["ledger"] as const,
  perks: (propertyId: string | null | undefined) => ["perks", propertyId ?? "all"] as const,
  /**
   * Not fetched here: the shows remote owns the voucher document. `redeemPerk`
   * invalidates this root key so Passes opens on the freshly issued voucher.
   */
  perkVouchers: ["perkvouchers"] as const,
  properties: ["properties"] as const,
  team: (propertyId: string | null | undefined) => ["team", propertyId ?? "all"] as const,
  shows: (propertyId: string | null | undefined) => ["shows", propertyId ?? "all"] as const,
};

export const LEDGER_LIMIT = 10;

const WALLET_QUERY = `query LoyaltyWallet {
  wallet { points tier tierCredits version }
}`;

const TIERS_QUERY = `query LoyaltyTiers {
  loyaltyTiers { id name minTierCredits memberCount }
}`;

const LEDGER_QUERY = `query LoyaltyLedger($limit: Int) {
  ledger(limit: $limit) {
    id
    points
    source
    entryType
    multiplierBps
    moneyCents
    createdAt
  }
}`;

const PERKS_QUERY = `query LoyaltyPerks($propertyId: ID) {
  perks(propertyId: $propertyId) {
    id
    propertyId
    name
    description
    category
    pointCost
    active
  }
}`;

const PROPERTIES_QUERY = `query LoyaltyProperties {
  properties {
    id
    slug
    name
    timezone
    currency
    status
    offerTitle
    occupancyPct
    baseCoinsPerDollar
    boostMultiplier
    effectiveCoinsPerDollar
  }
}`;

const REDEEM_PERK_MUTATION = `mutation RedeemPerk($perkId: ID!) {
  redeemPerk(perkId: $perkId) {
    pointsSpent
    perk { id name pointCost }
    wallet { points tier tierCredits version }
  }
}`;

const SET_OCCUPANCY_MUTATION = `mutation SetOccupancy($propertyId: ID!, $occupancyPct: Float!) {
  setOccupancy(propertyId: $propertyId, occupancyPct: $occupancyPct) {
    id
    slug
    name
    occupancyPct
  }
}`;

const EARN_PREVIEW_QUERY = `query EarnPreview($propertyId: ID!, $category: EarnCategory!, $amountCents: Int!) {
  earnPreview(propertyId: $propertyId, category: $category, amountCents: $amountCents) {
    basePoints
    tierBonusPoints
    boostPoints
    thresholdBonus
    totalPoints
    multiplierBps
    boostLabel
    boostExhausted
    occupancyPct
  }
}`;

const TEAM_QUERY = `query Team($propertyId: ID) {
  team(propertyId: $propertyId) {
    id
    email
    displayName
    role
    propertyId
    status
    createdAt
  }
}`;

const SHOWS_QUERY = `query Shows($propertyId: ID!) {
  shows(propertyId: $propertyId) {
    id
    title
    kind
    startsAt
    capacity
    remaining
    priceCents
  }
}`;

const CREATE_TEAM_MEMBER_MUTATION = `mutation CreateTeamMember(
  $email: String!
  $password: String!
  $displayName: String!
  $role: AccountRole!
  $propertyId: ID
) {
  createTeamMember(
    email: $email
    password: $password
    displayName: $displayName
    role: $role
    propertyId: $propertyId
  ) {
    id
    email
    displayName
    role
    propertyId
    status
    createdAt
  }
}`;

const SET_TEAM_MEMBER_ACTIVE_MUTATION = `mutation SetTeamMemberActive($accountId: ID!, $active: Boolean!) {
  setTeamMemberActive(accountId: $accountId, active: $active) {
    id
    status
  }
}`;

const DELETE_TEAM_MEMBER_MUTATION = `mutation DeleteTeamMember($accountId: ID!) {
  deleteTeamMember(accountId: $accountId)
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
  ) {
    id
    title
    kind
    startsAt
    capacity
    remaining
    priceCents
    propertyId
  }
}`;

const UPDATE_TEAM_MEMBER_MUTATION = `mutation UpdateTeamMember(
  $accountId: ID!
  $displayName: String
  $role: AccountRole
  $password: String
) {
  updateTeamMember(
    accountId: $accountId
    displayName: $displayName
    role: $role
    password: $password
  ) {
    id
    email
    displayName
    role
    propertyId
    status
    createdAt
  }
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
  ) {
    id
    title
    kind
    startsAt
    capacity
    remaining
    priceCents
    propertyId
  }
}`;

const DELETE_VENUE_MUTATION = `mutation DeleteVenue($venueId: ID!) {
  deleteVenue(venueId: $venueId)
}`;

export async function fetchWallet(signal?: AbortSignal): Promise<Wallet> {
  const data = await graphqlRequest<{ wallet: Wallet }>(WALLET_QUERY, undefined, { signal });
  return data.wallet;
}

/** Group-scoped configuration; the widget falls back to the seed when it fails. */
export async function fetchLoyaltyTiers(signal?: AbortSignal): Promise<LoyaltyTier[]> {
  const data = await graphqlRequest<{ loyaltyTiers: LoyaltyTier[] }>(TIERS_QUERY, undefined, {
    signal,
  });
  return data.loyaltyTiers;
}

export async function fetchLedger(signal?: AbortSignal): Promise<LedgerEntry[]> {
  const data = await graphqlRequest<{ ledger: LedgerEntry[] }>(
    LEDGER_QUERY,
    { limit: LEDGER_LIMIT },
    { signal },
  );
  return data.ledger;
}

export async function fetchPerks(
  propertyId: string | null | undefined,
  signal?: AbortSignal,
): Promise<Perk[]> {
  const data = await graphqlRequest<{ perks: Perk[] }>(
    PERKS_QUERY,
    { propertyId: propertyId ?? null },
    { signal },
  );
  return data.perks;
}

export async function fetchProperties(signal?: AbortSignal): Promise<Property[]> {
  const data = await graphqlRequest<{ properties: Property[] }>(PROPERTIES_QUERY, undefined, {
    signal,
  });
  return data.properties;
}

export async function redeemPerk(perkId: string, idempotencyKey: string): Promise<RedeemResult> {
  const data = await graphqlRequest<{ redeemPerk: RedeemResult }>(
    REDEEM_PERK_MUTATION,
    { perkId },
    { idempotencyKey },
  );
  return data.redeemPerk;
}

export async function setOccupancy(
  propertyId: string,
  occupancyPct: number,
): Promise<PropertyOccupancy> {
  const data = await graphqlRequest<{ setOccupancy: PropertyOccupancy }>(SET_OCCUPANCY_MUTATION, {
    propertyId,
    occupancyPct,
  });
  return data.setOccupancy;
}

export async function fetchEarnPreview(
  propertyId: string,
  category: EarnCategory,
  amountCents: number,
  signal?: AbortSignal,
): Promise<EarnQuote> {
  const data = await graphqlRequest<{ earnPreview: EarnQuote }>(
    EARN_PREVIEW_QUERY,
    { propertyId, category, amountCents },
    { signal },
  );
  return data.earnPreview;
}

/**
 * Team scope is server-enforced: a PROPERTY_ADMIN always receives its own
 * property regardless of the argument; GROUP_ADMIN uses the picker value.
 */
export async function fetchTeam(
  propertyId: string | null | undefined,
  signal?: AbortSignal,
): Promise<TeamMember[]> {
  const data = await graphqlRequest<{ team: TeamMember[] }>(
    TEAM_QUERY,
    { propertyId: propertyId ?? null },
    { signal },
  );
  return data.team;
}

export async function createTeamMember(
  input: CreateTeamMemberInput,
  idempotencyKey?: string,
): Promise<TeamMember> {
  const data = await graphqlRequest<{ createTeamMember: TeamMember }>(
    CREATE_TEAM_MEMBER_MUTATION,
    {
      email: input.email,
      password: input.password,
      displayName: input.displayName,
      role: input.role,
      propertyId: input.propertyId,
    },
    { idempotencyKey },
  );
  return data.createTeamMember;
}

export async function setTeamMemberActive(
  accountId: string,
  active: boolean,
): Promise<{ id: string; status: TeamMemberStatus }> {
  const data = await graphqlRequest<{
    setTeamMemberActive: { id: string; status: TeamMemberStatus };
  }>(SET_TEAM_MEMBER_ACTIVE_MUTATION, { accountId, active });
  return data.setTeamMemberActive;
}

/** Soft-deletes a member; the roster drops it on the next team query. */
export async function deleteTeamMember(accountId: string): Promise<boolean> {
  const data = await graphqlRequest<{ deleteTeamMember: boolean }>(DELETE_TEAM_MEMBER_MUTATION, {
    accountId,
  });
  return data.deleteTeamMember;
}

export async function updateTeamMember(
  input: UpdateTeamMemberInput,
  idempotencyKey?: string,
): Promise<TeamMember> {
  const data = await graphqlRequest<{ updateTeamMember: TeamMember }>(
    UPDATE_TEAM_MEMBER_MUTATION,
    {
      accountId: input.accountId,
      displayName: input.displayName,
      role: input.role,
      password: input.password && input.password.length > 0 ? input.password : undefined,
    },
    { idempotencyKey },
  );
  return data.updateTeamMember;
}

export async function fetchShows(propertyId: string, signal?: AbortSignal): Promise<Show[]> {
  const data = await graphqlRequest<{ shows: Show[] }>(
    SHOWS_QUERY,
    { propertyId },
    { signal },
  );
  return data.shows;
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
    title: input.title,
    kind: input.kind,
    startsAt: input.startsAt,
    capacity: input.capacity,
    priceCents: input.priceCents,
  });
  return data.updateVenue;
}

/** Resolves false when the server declined without an error envelope. */
export async function deleteVenue(venueId: string): Promise<boolean> {
  const data = await graphqlRequest<{ deleteVenue: boolean }>(DELETE_VENUE_MUTATION, { venueId });
  return data.deleteVenue;
}
