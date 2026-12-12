import { PROPERTY_FIELDS, type AccountRole, type Property } from "./auth.js";
import { graphqlRequest } from "./graphql.js";

/**
 * Admin console transport.
 *
 * Every document here is authored against the web BFF schema: the server owns
 * authorization (property admins are pinned to their own property, group admins
 * see the group), so the UI only shapes the request and renders the verdict.
 */

export type AccountStatus = "ACTIVE" | "SUSPENDED" | "DELETED";
export type VenueKind = "SHOW" | "DINING" | "CABANA" | "TABLE";
export type ReservationStatus = "HELD" | "CONFIRMED" | "CHECKED_IN" | "CANCELLED";

export type TeamMember = {
  id: string;
  email: string;
  displayName: string;
  role: AccountRole;
  propertyId: string | null;
  status: AccountStatus;
  createdAt: string;
};

export type Venue = {
  id: string;
  propertyId: string;
  title: string;
  kind: VenueKind;
  startsAt: string;
  capacity: number;
  remaining: number;
  priceCents: number;
};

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

export type AuditLogEntry = {
  id: string;
  eventType: string;
  aggregateType: string;
  aggregateId: string | null;
  propertyId: string | null;
  actorId: string | null;
  summary: string;
  payload: unknown;
  createdAt: string;
};

export type RevenueByKind = { kind: VenueKind; revenueCents: number; bookings: number };

export type PropertyEarnings = {
  property: Property | null;
  grossRevenueCents: number;
  checkedInRevenueCents: number;
  totalBookings: number;
  checkedInCount: number;
  pointsIssued: number;
  pointsRedeemed: number;
  activeStaffCount: number;
  upcomingEventsCount: number;
  revenueByKind: RevenueByKind[];
};

export type PropertyDashboard = {
  property: Property | null;
  revenueCents: number;
  checkedInRevenueCents: number;
  bookings: number;
  checkedInCount: number;
  pointsIssued: number;
  activeStaffCount: number;
  upcomingEventsCount: number;
  revenueSharePct: number;
  isLowRevenue: boolean;
};

export type GroupDashboard = {
  totalRevenueCents: number;
  totalBookings: number;
  totalPointsIssued: number;
  totalActiveProperties: number;
  averageRevenueCents: number;
  properties: PropertyDashboard[];
};

/** Root keys match `INVALIDATED_ROOTS` in `events.ts` (lowercased). */
export const adminQueryKeys = {
  propertyEarnings: (propertyId: string) => ["propertyEarnings", propertyId] as const,
  team: (propertyId: string | null) => ["team", propertyId ?? "group"] as const,
  venues: (propertyId: string) => ["shows", propertyId] as const,
  propertyReservations: (propertyId: string) => ["propertyreservations", propertyId] as const,
  auditLogs: (propertyId: string | null) => ["auditlogs", propertyId ?? "group"] as const,
  groupDashboard: ["groupdashboard"] as const,
  properties: ["properties", "include-archived"] as const,
};

const TEAM_FIELDS = "id email displayName role propertyId status createdAt";
const VENUE_FIELDS = "id propertyId title kind startsAt capacity remaining priceCents";
const RESERVATION_FIELDS =
  "id propertyId showId showTitle showKind startsAt accountId guestName guestEmail seats amountCents status pointsQuoted pointsEarned createdAt checkedInAt";
const AUDIT_FIELDS =
  "id eventType aggregateType aggregateId propertyId actorId summary payload createdAt";
const EARNINGS_FIELDS = `property { ${PROPERTY_FIELDS} }
  grossRevenueCents checkedInRevenueCents totalBookings checkedInCount
  pointsIssued pointsRedeemed activeStaffCount upcomingEventsCount
  revenueByKind { kind revenueCents bookings }`;
const DASHBOARD_PROPERTY_FIELDS = `property { ${PROPERTY_FIELDS} }
  revenueCents checkedInRevenueCents bookings checkedInCount pointsIssued
  activeStaffCount upcomingEventsCount revenueSharePct isLowRevenue`;

const PROPERTY_EARNINGS_QUERY = `query PropertyEarnings($propertyId: ID) {
  propertyEarnings(propertyId: $propertyId) { ${EARNINGS_FIELDS} }
}`;

const GROUP_DASHBOARD_QUERY = `query GroupDashboard {
  groupDashboard {
    totalRevenueCents totalBookings totalPointsIssued totalActiveProperties averageRevenueCents
    properties { ${DASHBOARD_PROPERTY_FIELDS} }
  }
}`;

const AUDIT_LOGS_QUERY = `query AuditLogs($propertyId: ID, $limit: Int) {
  auditLogs(propertyId: $propertyId, limit: $limit) { ${AUDIT_FIELDS} }
}`;

const TEAM_QUERY = `query Team($propertyId: ID) { team(propertyId: $propertyId) { ${TEAM_FIELDS} } }`;

const VENUES_QUERY = `query Venues($propertyId: ID!) {
  shows(propertyId: $propertyId) { ${VENUE_FIELDS} }
}`;

const PROPERTY_RESERVATIONS_QUERY = `query PropertyReservations($propertyId: ID) {
  propertyReservations(propertyId: $propertyId) { ${RESERVATION_FIELDS} }
}`;

const PROPERTIES_QUERY = `query AdminProperties { properties(includeArchived: true) { ${PROPERTY_FIELDS} } }`;

const CREATE_TEAM_MEMBER_MUTATION = `mutation CreateTeamMember($email: String!, $password: String!, $displayName: String!, $role: AccountRole!, $propertyId: ID) {
  createTeamMember(email: $email, password: $password, displayName: $displayName, role: $role, propertyId: $propertyId) { ${TEAM_FIELDS} }
}`;

const UPDATE_TEAM_MEMBER_MUTATION = `mutation UpdateTeamMember($accountId: ID!, $displayName: String, $role: AccountRole, $password: String) {
  updateTeamMember(accountId: $accountId, displayName: $displayName, role: $role, password: $password) { ${TEAM_FIELDS} }
}`;

const SET_TEAM_MEMBER_ACTIVE_MUTATION = `mutation SetTeamMemberActive($accountId: ID!, $active: Boolean!) {
  setTeamMemberActive(accountId: $accountId, active: $active) { ${TEAM_FIELDS} }
}`;

const DELETE_TEAM_MEMBER_MUTATION = `mutation DeleteTeamMember($accountId: ID!) {
  deleteTeamMember(accountId: $accountId)
}`;

const CREATE_VENUE_MUTATION = `mutation CreateVenue($propertyId: ID!, $title: String!, $kind: VenueKind!, $startsAt: DateTime!, $capacity: Int!, $priceCents: Int!) {
  createVenue(propertyId: $propertyId, title: $title, kind: $kind, startsAt: $startsAt, capacity: $capacity, priceCents: $priceCents) { ${VENUE_FIELDS} }
}`;

const UPDATE_VENUE_MUTATION = `mutation UpdateVenue($venueId: ID!, $title: String, $kind: VenueKind, $startsAt: DateTime, $capacity: Int, $priceCents: Int) {
  updateVenue(venueId: $venueId, title: $title, kind: $kind, startsAt: $startsAt, capacity: $capacity, priceCents: $priceCents) { ${VENUE_FIELDS} }
}`;

const DELETE_VENUE_MUTATION = `mutation DeleteVenue($venueId: ID!) { deleteVenue(venueId: $venueId) }`;

const CHECK_IN_MUTATION = `mutation CheckInReservation($id: ID!, $passToken: String) {
  checkInReservation(id: $id, passToken: $passToken) {
    reservation { id status checkedInAt }
    credited
    alreadyCheckedIn
  }
}`;

const SET_OCCUPANCY_MUTATION = `mutation SetOccupancy($propertyId: ID!, $occupancyPct: Float!) {
  setOccupancy(propertyId: $propertyId, occupancyPct: $occupancyPct) { ${PROPERTY_FIELDS} }
}`;

const CREATE_PROPERTY_MUTATION = `mutation CreateProperty($name: String!, $slug: String, $timezone: String, $currency: String, $occupancyPct: Float, $baseCoinsPerDollar: Float) {
  createProperty(name: $name, slug: $slug, timezone: $timezone, currency: $currency, occupancyPct: $occupancyPct, baseCoinsPerDollar: $baseCoinsPerDollar) { ${PROPERTY_FIELDS} }
}`;

const UPDATE_PROPERTY_MUTATION = `mutation UpdateProperty($propertyId: ID!, $name: String, $timezone: String, $currency: String, $status: PropertyStatus, $occupancyPct: Float, $offerTitle: String) {
  updateProperty(propertyId: $propertyId, name: $name, timezone: $timezone, currency: $currency, status: $status, occupancyPct: $occupancyPct, offerTitle: $offerTitle) { ${PROPERTY_FIELDS} }
}`;

const DELETE_PROPERTY_MUTATION = `mutation DeleteProperty($propertyId: ID!) {
  deleteProperty(propertyId: $propertyId)
}`;

const SET_PROPERTY_COINS_OFFER_MUTATION = `mutation SetPropertyCoinsOffer($propertyId: ID!, $coinsPerDollar: Float!, $boostMultiplier: Float, $offerTitle: String) {
  setPropertyCoinsOffer(propertyId: $propertyId, coinsPerDollar: $coinsPerDollar, boostMultiplier: $boostMultiplier, offerTitle: $offerTitle) { ${PROPERTY_FIELDS} }
}`;

export async function fetchPropertyEarnings(propertyId: string | null): Promise<PropertyEarnings> {
  const data = await graphqlRequest<{ propertyEarnings: PropertyEarnings }>(
    PROPERTY_EARNINGS_QUERY,
    propertyId === null ? {} : { propertyId },
  );
  return data.propertyEarnings;
}

export async function fetchGroupDashboard(): Promise<GroupDashboard> {
  const data = await graphqlRequest<{ groupDashboard: GroupDashboard }>(GROUP_DASHBOARD_QUERY);
  return data.groupDashboard;
}

export async function fetchAuditLogs(
  propertyId: string | null,
  limit: number,
): Promise<AuditLogEntry[]> {
  const data = await graphqlRequest<{ auditLogs: AuditLogEntry[] }>(AUDIT_LOGS_QUERY, {
    ...(propertyId === null ? {} : { propertyId }),
    limit,
  });
  return data.auditLogs;
}

export async function fetchTeam(propertyId: string | null): Promise<TeamMember[]> {
  const data = await graphqlRequest<{ team: TeamMember[] }>(
    TEAM_QUERY,
    propertyId === null ? {} : { propertyId },
  );
  return data.team;
}

export async function fetchVenues(propertyId: string): Promise<Venue[]> {
  const data = await graphqlRequest<{ shows: Venue[] }>(VENUES_QUERY, { propertyId });
  return data.shows;
}

export async function fetchPropertyReservations(
  propertyId: string | null,
): Promise<PropertyReservation[]> {
  const data = await graphqlRequest<{ propertyReservations: PropertyReservation[] }>(
    PROPERTY_RESERVATIONS_QUERY,
    propertyId === null ? {} : { propertyId },
  );
  return data.propertyReservations;
}

export async function fetchAllProperties(): Promise<Property[]> {
  const data = await graphqlRequest<{ properties: Property[] }>(PROPERTIES_QUERY);
  return data.properties;
}

export async function createTeamMember(input: {
  email: string;
  password: string;
  displayName: string;
  role: "STAFF" | "PROPERTY_ADMIN";
  propertyId: string;
}): Promise<TeamMember> {
  const data = await graphqlRequest<{ createTeamMember: TeamMember }>(
    CREATE_TEAM_MEMBER_MUTATION,
    input,
  );
  return data.createTeamMember;
}

export async function updateTeamMember(input: {
  accountId: string;
  displayName?: string;
  role?: "STAFF" | "PROPERTY_ADMIN";
  password?: string;
}): Promise<TeamMember> {
  const data = await graphqlRequest<{ updateTeamMember: TeamMember }>(
    UPDATE_TEAM_MEMBER_MUTATION,
    input,
  );
  return data.updateTeamMember;
}

export async function setTeamMemberActive(input: {
  accountId: string;
  active: boolean;
}): Promise<TeamMember> {
  const data = await graphqlRequest<{ setTeamMemberActive: TeamMember }>(
    SET_TEAM_MEMBER_ACTIVE_MUTATION,
    input,
  );
  return data.setTeamMemberActive;
}

export async function deleteTeamMember(accountId: string): Promise<boolean> {
  const data = await graphqlRequest<{ deleteTeamMember: boolean }>(
    DELETE_TEAM_MEMBER_MUTATION,
    { accountId },
  );
  return data.deleteTeamMember;
}

export async function createVenue(input: {
  propertyId: string;
  title: string;
  kind: VenueKind;
  startsAt: string;
  capacity: number;
  priceCents: number;
}): Promise<Venue> {
  const data = await graphqlRequest<{ createVenue: Venue }>(CREATE_VENUE_MUTATION, input);
  return data.createVenue;
}

export async function updateVenue(input: {
  venueId: string;
  title?: string;
  kind?: VenueKind;
  startsAt?: string;
  capacity?: number;
  priceCents?: number;
}): Promise<Venue> {
  const data = await graphqlRequest<{ updateVenue: Venue }>(UPDATE_VENUE_MUTATION, input);
  return data.updateVenue;
}

export async function deleteVenue(venueId: string): Promise<boolean> {
  const data = await graphqlRequest<{ deleteVenue: boolean }>(DELETE_VENUE_MUTATION, { venueId });
  return data.deleteVenue;
}

export type CheckInOutcome = {
  reservation: { id: string; status: ReservationStatus; checkedInAt: string | null };
  credited: number;
  alreadyCheckedIn: boolean;
};

export async function checkInReservation(id: string): Promise<CheckInOutcome> {
  const data = await graphqlRequest<{ checkInReservation: CheckInOutcome }>(CHECK_IN_MUTATION, {
    id,
  });
  return data.checkInReservation;
}

export async function setOccupancy(input: {
  propertyId: string;
  occupancyPct: number;
}): Promise<Property> {
  const data = await graphqlRequest<{ setOccupancy: Property }>(SET_OCCUPANCY_MUTATION, input);
  return data.setOccupancy;
}

export async function createProperty(input: {
  name: string;
  slug?: string;
  timezone?: string;
  currency?: string;
  occupancyPct?: number;
  baseCoinsPerDollar?: number;
}): Promise<Property> {
  const data = await graphqlRequest<{ createProperty: Property }>(
    CREATE_PROPERTY_MUTATION,
    input,
  );
  return data.createProperty;
}

export async function updateProperty(input: {
  propertyId: string;
  name?: string;
  timezone?: string;
  currency?: string;
  status?: Property["status"];
  occupancyPct?: number;
  offerTitle?: string;
}): Promise<Property> {
  const data = await graphqlRequest<{ updateProperty: Property }>(
    UPDATE_PROPERTY_MUTATION,
    input,
  );
  return data.updateProperty;
}

export async function deleteProperty(propertyId: string): Promise<boolean> {
  const data = await graphqlRequest<{ deleteProperty: boolean }>(DELETE_PROPERTY_MUTATION, {
    propertyId,
  });
  return data.deleteProperty;
}

export async function setPropertyCoinsOffer(input: {
  propertyId: string;
  coinsPerDollar: number;
  boostMultiplier?: number;
  offerTitle?: string;
}): Promise<Property> {
  const data = await graphqlRequest<{ setPropertyCoinsOffer: Property }>(
    SET_PROPERTY_COINS_OFFER_MUTATION,
    input,
  );
  return data.setPropertyCoinsOffer;
}
