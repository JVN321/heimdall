import { randomUUID } from "node:crypto";

import type { Db, Sql } from "@resort/core";
import { createDb, createTeamMember, hashPassword, schema } from "@resort/core";
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "./app.js";
import { verifyPassToken } from "./graphql/pass-token.js";

type GraphQLBody<T> = {
  data?: T | null;
  errors?: Array<{ message: string; extensions?: { code?: string } }>;
};

type GraphQLResult<T> = {
  status: number;
  response: Response;
  body: GraphQLBody<T>;
};

type TeamMemberView = {
  id: string;
  email: string;
  displayName: string;
  role: string;
  propertyId: string | null;
  status: string;
  createdAt: string;
};

const suffix = randomUUID().replace(/-/g, "").slice(0, 10);
const password = "demo-pass-1";

let sql: Sql;
let db: Db;
let server: ReturnType<typeof createApp>;

let groupId = "";
let propertyA = "";
let propertyB = "";
let secondGroupAdminId = "";
let propertyAdminId = "";
let staffAId = "";
let staffBId = "";
let guestId = "";
let passwordStaffId = "";
let passwordStaffEmail = "";

let groupAdminCookie = "";
let propertyAdminCookie = "";
let guestCookie = "";
let staffCookie = "";

const accountIds: string[] = [];
const showIds: string[] = [];
const mutationPropertyIds: string[] = [];

function email(label: string): string {
  return `${label}-${suffix}@example.test`;
}

const LOGIN = `mutation Login($email: String!, $password: String!) {
  login(email: $email, password: $password) { id email role propertyId }
}`;

const ME = `query Me { me { id email displayName role propertyId } }`;

const WALLET = `query Wallet { wallet { points tier } }`;

const TEAM = `query Team($propertyId: ID) {
  team(propertyId: $propertyId) { id email displayName role propertyId status createdAt }
}`;

const SIGN_UP = `mutation SignUp($email: String!, $password: String!, $displayName: String!) {
  signUp(email: $email, password: $password, displayName: $displayName) {
    id email displayName role propertyId
  }
}`;

const CREATE_TEAM_MEMBER = `mutation CreateTeamMember(
  $email: String!, $password: String!, $displayName: String!, $role: AccountRole!, $propertyId: ID
) {
  createTeamMember(
    email: $email, password: $password, displayName: $displayName, role: $role, propertyId: $propertyId
  ) { id email role propertyId status }
}`;

const SET_ACTIVE = `mutation SetActive($accountId: ID!, $active: Boolean!) {
  setTeamMemberActive(accountId: $accountId, active: $active) { id status }
}`;

const CREATE_VENUE = `mutation CreateVenue(
  $propertyId: ID!, $title: String!, $kind: VenueKind!, $startsAt: DateTime!,
  $capacity: Int!, $priceCents: Int!
) {
  createVenue(
    propertyId: $propertyId, title: $title, kind: $kind, startsAt: $startsAt,
    capacity: $capacity, priceCents: $priceCents
  ) { id propertyId title kind startsAt remaining priceCents }
}`;

const SHOWS = `query Shows($propertyId: ID!) {
  shows(propertyId: $propertyId) { id title kind remaining priceCents }
}`;

const UPDATE_TEAM_MEMBER = `mutation UpdateTeamMember(
  $accountId: ID!, $displayName: String, $role: AccountRole, $password: String
) {
  updateTeamMember(
    accountId: $accountId, displayName: $displayName, role: $role, password: $password
  ) { id email displayName role propertyId status }
}`;

const CHANGE_PASSWORD = `mutation ChangePassword($currentPassword: String!, $newPassword: String!) {
  changePassword(currentPassword: $currentPassword, newPassword: $newPassword)
}`;

const UPDATE_PROFILE = `mutation UpdateProfile($displayName: String!) {
  updateProfile(displayName: $displayName) { id email displayName role propertyId }
}`;

const UPDATE_VENUE = `mutation UpdateVenue(
  $venueId: ID!, $title: String, $kind: VenueKind, $startsAt: DateTime,
  $capacity: Int, $priceCents: Int
) {
  updateVenue(
    venueId: $venueId, title: $title, kind: $kind, startsAt: $startsAt,
    capacity: $capacity, priceCents: $priceCents
  ) { id propertyId title kind startsAt remaining priceCents }
}`;

const DELETE_VENUE = `mutation DeleteVenue($venueId: ID!) {
  deleteVenue(venueId: $venueId)
}`;

const RESERVATIONS = `query Reservations {
  reservations { id status passToken passExpiresAt expiredPassToken }
}`;

const PROPERTIES = `query Properties($includeArchived: Boolean) {
  properties(includeArchived: $includeArchived) {
    id slug name status occupancyPct baseCoinsPerDollar boostMultiplier effectiveCoinsPerDollar
  }
}`;

const DELETE_TEAM_MEMBER = `mutation DeleteTeamMember($accountId: ID!) {
  deleteTeamMember(accountId: $accountId)
}`;

const CREATE_PROPERTY = `mutation CreateProperty(
  $name: String!, $slug: String, $timezone: String, $currency: String,
  $occupancyPct: Float, $baseCoinsPerDollar: Float
) {
  createProperty(
    name: $name, slug: $slug, timezone: $timezone, currency: $currency,
    occupancyPct: $occupancyPct, baseCoinsPerDollar: $baseCoinsPerDollar
  ) {
    id slug name timezone currency status offerTitle occupancyPct
    baseCoinsPerDollar boostMultiplier effectiveCoinsPerDollar
  }
}`;

const UPDATE_PROPERTY = `mutation UpdateProperty(
  $propertyId: ID!, $name: String, $timezone: String, $currency: String,
  $status: PropertyStatus, $occupancyPct: Float, $offerTitle: String
) {
  updateProperty(
    propertyId: $propertyId, name: $name, timezone: $timezone, currency: $currency,
    status: $status, occupancyPct: $occupancyPct, offerTitle: $offerTitle
  ) {
    id name timezone currency status offerTitle occupancyPct
    baseCoinsPerDollar boostMultiplier effectiveCoinsPerDollar
  }
}`;

const DELETE_PROPERTY = `mutation DeleteProperty($propertyId: ID!) {
  deleteProperty(propertyId: $propertyId)
}`;

const SET_COINS_OFFER = `mutation SetPropertyCoinsOffer(
  $propertyId: ID!, $coinsPerDollar: Float!, $boostMultiplier: Float, $offerTitle: String
) {
  setPropertyCoinsOffer(
    propertyId: $propertyId, coinsPerDollar: $coinsPerDollar,
    boostMultiplier: $boostMultiplier, offerTitle: $offerTitle
  ) {
    id baseCoinsPerDollar boostMultiplier effectiveCoinsPerDollar offerTitle
  }
}`;

const EARN_PREVIEW = `query EarnPreview($propertyId: ID!, $category: EarnCategory!, $amountCents: Int!) {
  earnPreview(propertyId: $propertyId, category: $category, amountCents: $amountCents) {
    basePoints tierBonusPoints boostPoints thresholdBonus totalPoints multiplierBps
  }
}`;

const PROPERTY_EARNINGS = `query PropertyEarnings($propertyId: ID!) {
  propertyEarnings(propertyId: $propertyId) {
    property { id slug }
    grossRevenueCents checkedInRevenueCents totalBookings checkedInCount
    pointsIssued pointsRedeemed activeStaffCount upcomingEventsCount
    revenueByKind { kind revenueCents bookings }
  }
}`;

const GROUP_DASHBOARD = `query GroupDashboard {
  groupDashboard {
    totalRevenueCents totalBookings totalPointsIssued totalActiveProperties averageRevenueCents
    properties {
      property { id slug }
      revenueCents checkedInRevenueCents bookings checkedInCount pointsIssued
      activeStaffCount upcomingEventsCount revenueSharePct isLowRevenue
    }
  }
}`;

const AUDIT_LOGS = `query AuditLogs($propertyId: ID, $limit: Int) {
  auditLogs(propertyId: $propertyId, limit: $limit) {
    id eventType aggregateType propertyId actorId summary createdAt
  }
}`;

const PROPERTY_RESERVATIONS = `query PropertyReservations($propertyId: ID, $showId: ID) {
  propertyReservations(propertyId: $propertyId, showId: $showId) {
    id propertyId showId showTitle showKind startsAt accountId guestName guestEmail
    seats amountCents status pointsQuoted pointsEarned createdAt checkedInAt
  }
}`;

async function gql<T>(
  query: string,
  variables: Record<string, unknown> = {},
  headers: Record<string, string> = {},
): Promise<GraphQLResult<T>> {
  const response = await server.request("/graphql", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify({ query, variables }),
  });
  return { status: response.status, response, body: (await response.json()) as GraphQLBody<T> };
}

async function login(address: string, secret = password): Promise<string> {
  const { response, body } = await gql<{ login: { id: string } }>(LOGIN, {
    email: address,
    password: secret,
  });
  if (body.errors) throw new Error(`login failed: ${body.errors[0]?.message}`);
  const setCookie = response.headers.get("set-cookie");
  if (!setCookie) throw new Error("login did not set a cookie");
  return setCookie.split(";")[0] ?? "";
}

async function insertAccount(input: {
  groupId: string;
  propertyId?: string | null;
  email: string;
  displayName: string;
  role: "GUEST" | "GROUP_ADMIN";
}): Promise<string> {
  const [account] = await db
    .insert(schema.accounts)
    .values({
      groupId: input.groupId,
      propertyId: input.propertyId ?? null,
      email: input.email,
      displayName: input.displayName,
      passwordHash: hashPassword(password),
      role: input.role,
      status: "ACTIVE",
    })
    .returning();
  if (!account) throw new Error("account insert failed");
  accountIds.push(account.id);
  await db.insert(schema.loyaltyWallets).values({ accountId: account.id, points: 0, tierCredits: 0 });
  return account.id;
}

beforeAll(async () => {
  const created = createDb();
  sql = created.sql;
  db = created.db;
  server = createApp({ db });

  const [group] = await db
    .insert(schema.resortGroups)
    .values({ name: `F1-F2-F3 GraphQL ${suffix}` })
    .returning();
  if (!group) throw new Error("group insert failed");
  groupId = group.id;

  const insertedProperties = await db
    .insert(schema.properties)
    .values([
      { groupId, slug: `gql-a-${suffix}`, name: "GraphQL Property A" },
      { groupId, slug: `gql-b-${suffix}`, name: "GraphQL Property B" },
    ])
    .returning();
  const [a, b] = insertedProperties;
  if (!a || !b) throw new Error("property insert failed");
  propertyA = a.id;
  propertyB = b.id;

  await insertAccount({
    groupId,
    email: email("group-admin"),
    displayName: "Group Admin",
    role: "GROUP_ADMIN",
  });
  secondGroupAdminId = await insertAccount({
    groupId,
    email: email("group-admin-2"),
    displayName: "Second Group Admin",
    role: "GROUP_ADMIN",
  });
  guestId = await insertAccount({
    groupId,
    email: email("guest"),
    displayName: "Group Guest",
    role: "GUEST",
  });

  const propertyAdmin = await createTeamMember(db, {
    groupId,
    propertyId: propertyA,
    email: email("property-admin"),
    password,
    displayName: "Property Admin A",
    role: "PROPERTY_ADMIN",
  });
  propertyAdminId = propertyAdmin.id;
  accountIds.push(propertyAdmin.id);

  const staffA = await createTeamMember(db, {
    groupId,
    propertyId: propertyA,
    email: email("staff-a"),
    password,
    displayName: "Staff A",
    role: "STAFF",
  });
  staffAId = staffA.id;
  accountIds.push(staffA.id);

  const staffB = await createTeamMember(db, {
    groupId,
    propertyId: propertyB,
    email: email("staff-b"),
    password,
    displayName: "Staff B",
    role: "STAFF",
  });
  staffBId = staffB.id;
  accountIds.push(staffB.id);

  passwordStaffEmail = email("password-staff");
  const passwordStaff = await createTeamMember(db, {
    groupId,
    propertyId: propertyA,
    email: passwordStaffEmail,
    password,
    displayName: "Password Staff",
    role: "STAFF",
  });
  passwordStaffId = passwordStaff.id;
  accountIds.push(passwordStaff.id);

  groupAdminCookie = await login(email("group-admin"));
  propertyAdminCookie = await login(email("property-admin"));
  guestCookie = await login(email("guest"));
  staffCookie = await login(email("staff-a"));
});

afterAll(async () => {
  // Ledger rows reference accounts and properties with RESTRICT, so they must
  // go before both.
  if (showIds.length > 0) {
    await db.delete(schema.reservations).where(inArray(schema.reservations.showId, showIds));
  }
  if (mutationPropertyIds.length > 0) {
    await db
      .delete(schema.reservations)
      .where(inArray(schema.reservations.propertyId, mutationPropertyIds));
    await db
      .delete(schema.loyaltyLedger)
      .where(inArray(schema.loyaltyLedger.propertyId, mutationPropertyIds));
  }
  // Ledger rows the analytics tests wrote against the baseline properties.
  await db
    .delete(schema.loyaltyLedger)
    .where(inArray(schema.loyaltyLedger.propertyId, [propertyA, propertyB]));

  if (accountIds.length > 0) {
    await db.delete(schema.loyaltyWallets).where(inArray(schema.loyaltyWallets.accountId, accountIds));
    await db.delete(schema.outbox).where(inArray(schema.outbox.aggregateId, accountIds));
    await db.delete(schema.accounts).where(inArray(schema.accounts.id, accountIds));
  }
  if (showIds.length > 0) {
    await db.delete(schema.outbox).where(inArray(schema.outbox.aggregateId, showIds));
  }
  if (mutationPropertyIds.length > 0) {
    await db.delete(schema.shows).where(inArray(schema.shows.propertyId, mutationPropertyIds));
    await db.delete(schema.outbox).where(inArray(schema.outbox.aggregateId, mutationPropertyIds));
    await db.delete(schema.properties).where(inArray(schema.properties.id, mutationPropertyIds));
  }
  await db.delete(schema.shows).where(inArray(schema.shows.propertyId, [propertyA, propertyB]));
  await db.delete(schema.properties).where(inArray(schema.properties.id, [propertyA, propertyB]));
  await db.delete(schema.resortGroups).where(eq(schema.resortGroups.id, groupId));
  await sql.end();
});

describe("signUp", () => {
  it("creates a GUEST, sets the session cookie and starts with an empty wallet", async () => {
    const address = email("signup");
    const { response, body } = await gql<{
      signUp: { id: string; email: string; displayName: string; role: string; propertyId: null };
    }>(SIGN_UP, { email: ` ${address.toUpperCase()} `, password: "signup-pass-1", displayName: "New Signup" });

    expect(body.errors).toBeUndefined();
    expect(body.data?.signUp).toMatchObject({
      email: address,
      displayName: "New Signup",
      role: "GUEST",
      propertyId: null,
    });

    const setCookie = response.headers.get("set-cookie");
    expect(setCookie).toContain("session=");
    expect(setCookie).toContain("HttpOnly");

    const accountId = body.data?.signUp.id;
    if (!accountId) throw new Error("signUp returned no id");
    accountIds.push(accountId);

    const cookie = setCookie?.split(";")[0] ?? "";
    const me = await gql<{ me: { email: string } }>(ME, {}, { cookie });
    expect(me.body.data?.me.email).toBe(address);

    const wallet = await gql<{ wallet: { points: number; tier: string } }>(WALLET, {}, { cookie });
    expect(wallet.body.data?.wallet).toEqual({ points: 0, tier: "SILVER" });
  });

  it("rejects a duplicate email with invalid_state", async () => {
    const address = email("duplicate-signup");
    const first = await gql<{ signUp: { id: string } }>(SIGN_UP, {
      email: address,
      password: "signup-pass-1",
      displayName: "First Signup",
    });
    const accountId = first.body.data?.signUp.id;
    if (accountId) accountIds.push(accountId);

    const second = await gql(SIGN_UP, {
      email: address,
      password: "signup-pass-1",
      displayName: "Second Signup",
    });
    expect(second.body.errors?.[0]?.extensions?.code).toBe("invalid_state");
  });
});

describe("team scope policy", () => {
  it("lets a group admin see staff across properties but never guests", async () => {
    const { body } = await gql<{ team: TeamMemberView[] }>(TEAM, {}, { cookie: groupAdminCookie });
    expect(body.errors).toBeUndefined();

    const ids = body.data?.team.map((member) => member.id) ?? [];
    expect(ids).toEqual(expect.arrayContaining([propertyAdminId, staffAId, staffBId]));
    expect(ids).not.toContain(guestId);
    expect(body.data?.team.every((member) => member.role !== "GUEST")).toBe(true);
  });

  it("scopes a group admin to one property", async () => {
    const { body } = await gql<{ team: TeamMemberView[] }>(
      TEAM,
      { propertyId: propertyB },
      { cookie: groupAdminCookie },
    );
    expect(body.errors).toBeUndefined();
    const ids = body.data?.team.map((member) => member.id) ?? [];
    expect(ids).toEqual([staffBId]);
  });

  it("pins a property admin to its own property and rejects another scope", async () => {
    const own = await gql<{ team: TeamMemberView[] }>(TEAM, {}, { cookie: propertyAdminCookie });
    expect(own.body.errors).toBeUndefined();
    const ids = own.body.data?.team.map((member) => member.id) ?? [];
    expect(ids).toEqual(expect.arrayContaining([propertyAdminId, staffAId]));
    expect(ids).not.toContain(staffBId);

    const foreign = await gql(TEAM, { propertyId: propertyB }, { cookie: propertyAdminCookie });
    expect(foreign.body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });

  it("forbids guests from reading the roster", async () => {
    const { body } = await gql(TEAM, {}, { cookie: guestCookie });
    expect(body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });
});

describe("createTeamMember policy", () => {
  it("forbids a property admin from creating staff at another property", async () => {
    const { body } = await gql(
      CREATE_TEAM_MEMBER,
      {
        email: email("cross-property"),
        password,
        displayName: "Cross Property",
        role: "STAFF",
        propertyId: propertyB,
      },
      { cookie: propertyAdminCookie },
    );
    expect(body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });

  it("forbids a property admin from creating another PROPERTY_ADMIN", async () => {
    const { body } = await gql(
      CREATE_TEAM_MEMBER,
      {
        email: email("escalate-admin"),
        password,
        displayName: "Escalated Admin",
        role: "PROPERTY_ADMIN",
        propertyId: propertyA,
      },
      { cookie: propertyAdminCookie },
    );
    expect(body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });

  it("never creates GUEST or GROUP_ADMIN through the mutation", async () => {
    for (const role of ["GUEST", "GROUP_ADMIN"] as const) {
      const { body } = await gql(
        CREATE_TEAM_MEMBER,
        {
          email: email(`blocked-${role.toLowerCase()}`),
          password,
          displayName: "Blocked Role",
          role,
          propertyId: propertyA,
        },
        { cookie: groupAdminCookie },
      );
      expect(body.errors?.[0]?.extensions?.code).toBe("forbidden");
    }
  });

  it("lets a group admin create a PROPERTY_ADMIN at any property", async () => {
    const address = email("group-created-admin");
    const { body } = await gql<{ createTeamMember: TeamMemberView }>(
      CREATE_TEAM_MEMBER,
      {
        email: address,
        password,
        displayName: "Property Admin B",
        role: "PROPERTY_ADMIN",
        propertyId: propertyB,
      },
      { cookie: groupAdminCookie },
    );
    expect(body.errors).toBeUndefined();
    expect(body.data?.createTeamMember).toMatchObject({
      email: address,
      role: "PROPERTY_ADMIN",
      propertyId: propertyB,
      status: "ACTIVE",
    });
    const id = body.data?.createTeamMember.id;
    if (id) accountIds.push(id);

    // The new admin can sign in with the password the group admin chose.
    const cookie = await login(address);
    const me = await gql<{ me: { email: string } }>(ME, {}, { cookie });
    expect(me.body.data?.me.email).toBe(address);
  });

  it("rejects a duplicate email with invalid_state", async () => {
    const { body } = await gql(
      CREATE_TEAM_MEMBER,
      {
        email: email("staff-a"),
        password,
        displayName: "Duplicate Staff",
        role: "STAFF",
        propertyId: propertyA,
      },
      { cookie: groupAdminCookie },
    );
    expect(body.errors?.[0]?.extensions?.code).toBe("invalid_state");
  });
});

describe("setTeamMemberActive policy", () => {
  it("stops an admin from deactivating themselves", async () => {
    const { body } = await gql(
      SET_ACTIVE,
      { accountId: propertyAdminId, active: false },
      { cookie: propertyAdminCookie },
    );
    expect(body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });

  it("stops a group admin from suspending another GROUP_ADMIN", async () => {
    const { body } = await gql(
      SET_ACTIVE,
      { accountId: secondGroupAdminId, active: false },
      { cookie: groupAdminCookie },
    );
    expect(body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });

  it("stops a property admin from touching another property's staff", async () => {
    const { body } = await gql(
      SET_ACTIVE,
      { accountId: staffBId, active: false },
      { cookie: propertyAdminCookie },
    );
    expect(body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });

  it("suspends and reactivates an in-scope staff member", async () => {
    const suspended = await gql<{ setTeamMemberActive: { id: string; status: string } }>(
      SET_ACTIVE,
      { accountId: staffAId, active: false },
      { cookie: propertyAdminCookie },
    );
    expect(suspended.body.errors).toBeUndefined();
    expect(suspended.body.data?.setTeamMemberActive).toMatchObject({
      id: staffAId,
      status: "SUSPENDED",
    });

    const active = await gql<{ setTeamMemberActive: { id: string; status: string } }>(
      SET_ACTIVE,
      { accountId: staffAId, active: true },
      { cookie: propertyAdminCookie },
    );
    expect(active.body.data?.setTeamMemberActive.status).toBe("ACTIVE");
  });

  it("ignores an already-issued cookie after the account is suspended", async () => {
    const suspendedLogin = await login(email("staff-a"));
    const { body: before } = await gql<{ me: { id: string } | null }>(ME, {}, {
      cookie: suspendedLogin,
    });
    expect(before.data?.me).not.toBeNull();

    const suspended = await gql(SET_ACTIVE, { accountId: staffAId, active: false }, {
      cookie: propertyAdminCookie,
    });
    expect(suspended.body.errors).toBeUndefined();

    const { body: after } = await gql<{ me: { id: string } | null }>(ME, {}, {
      cookie: suspendedLogin,
    });
    expect(after.data?.me).toBeNull();
    const wallet = await gql(WALLET, {}, { cookie: suspendedLogin });
    expect(wallet.body.errors?.[0]?.extensions?.code).toBe("unauthorized");

    const restored = await gql(SET_ACTIVE, { accountId: staffAId, active: true }, {
      cookie: propertyAdminCookie,
    });
    expect(restored.body.errors).toBeUndefined();
  });

  it("rejects malformed ids with a stable code instead of a masked error", async () => {
    const team = await gql(TEAM, { propertyId: "not-a-uuid" }, { cookie: groupAdminCookie });
    expect(team.body.errors?.[0]?.extensions?.code).toBe("invalid_state");
    const deactivate = await gql(
      SET_ACTIVE,
      { accountId: "not-a-uuid", active: false },
      { cookie: groupAdminCookie },
    );
    expect(deactivate.body.errors?.[0]?.extensions?.code).toBe("invalid_state");
  });

  it("forbids guests from suspending staff", async () => {
    const { body } = await gql(
      SET_ACTIVE,
      { accountId: staffAId, active: false },
      { cookie: guestCookie },
    );
    expect(body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });
});

describe("createVenue", () => {
  it("lets a property admin create a show at its own property and lands it in shows", async () => {
    const title = "Harbor Lights";
    const { body } = await gql<{
      createVenue: {
        id: string;
        propertyId: string;
        title: string;
        kind: string;
        remaining: number;
        priceCents: number;
      };
    }>(
      CREATE_VENUE,
      {
        propertyId: propertyA,
        title,
        kind: "SHOW",
        startsAt: new Date(Date.now() + 86_400_000).toISOString(),
        capacity: 25,
        priceCents: 4_000,
      },
      { cookie: propertyAdminCookie },
    );
    expect(body.errors).toBeUndefined();
    expect(body.data?.createVenue).toMatchObject({
      propertyId: propertyA,
      title,
      kind: "SHOW",
      remaining: 25,
      priceCents: 4_000,
    });
    const showId = body.data?.createVenue.id;
    if (!showId) throw new Error("createVenue returned no id");
    showIds.push(showId);

    const shows = await gql<{ shows: Array<{ id: string; title: string }> }>(
      SHOWS,
      { propertyId: propertyA },
      { cookie: propertyAdminCookie },
    );
    expect(shows.body.data?.shows.some((show) => show.id === showId)).toBe(true);

    const events = await db
      .select()
      .from(schema.outbox)
      .where(eq(schema.outbox.aggregateId, showId));
    expect(events).toHaveLength(1);
    expect(events[0]?.aggregateType).toBe("show");
    expect(events[0]?.eventType).toBe("show.created");
  });

  it("forbids a property admin from creating a venue at another property", async () => {
    const { body } = await gql(
      CREATE_VENUE,
      {
        propertyId: propertyB,
        title: "Cross Property Venue",
        kind: "DINING",
        startsAt: new Date(Date.now() + 86_400_000).toISOString(),
        capacity: 10,
        priceCents: 1_000,
      },
      { cookie: propertyAdminCookie },
    );
    expect(body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });

  it("lets a group admin create a venue at any property", async () => {
    const { body } = await gql<{ createVenue: { id: string; propertyId: string } }>(
      CREATE_VENUE,
      {
        propertyId: propertyB,
        title: "Group Pool Table",
        kind: "TABLE",
        startsAt: new Date(Date.now() + 86_400_000).toISOString(),
        capacity: 4,
        priceCents: 2_500,
      },
      { cookie: groupAdminCookie },
    );
    expect(body.errors).toBeUndefined();
    expect(body.data?.createVenue.propertyId).toBe(propertyB);
    const id = body.data?.createVenue.id;
    if (id) showIds.push(id);
  });

  it("validates capacity, price and title", async () => {
    const base = {
      propertyId: propertyA,
      title: "Valid Venue Title",
      kind: "SHOW",
      startsAt: new Date(Date.now() + 86_400_000).toISOString(),
      capacity: 10,
      priceCents: 1_000,
    };

    for (const variables of [
      { ...base, capacity: 0 },
      { ...base, capacity: 1_001 },
      { ...base, priceCents: -1 },
      { ...base, title: "x" },
    ]) {
      const { body } = await gql(CREATE_VENUE, variables, { cookie: groupAdminCookie });
      expect(body.errors?.[0]?.extensions?.code).toBe("invalid_state");
    }
  });

  it("forbids guests from creating venues", async () => {
    const { body } = await gql(
      CREATE_VENUE,
      {
        propertyId: propertyA,
        title: "Guest Venue",
        kind: "SHOW",
        startsAt: new Date(Date.now() + 86_400_000).toISOString(),
        capacity: 10,
        priceCents: 1_000,
      },
      { cookie: guestCookie },
    );
    expect(body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });
});

async function createVenueAs(
  cookie: string,
  propertyId: string,
  title: string,
  capacity = 10,
): Promise<{ id: string; propertyId: string }> {
  const { body } = await gql<{ createVenue: { id: string; propertyId: string } }>(
    CREATE_VENUE,
    {
      propertyId,
      title,
      kind: "SHOW",
      startsAt: new Date(Date.now() + 86_400_000).toISOString(),
      capacity,
      priceCents: 2_000,
    },
    { cookie },
  );
  const venue = body.data?.createVenue;
  if (!venue) throw new Error(`createVenue failed: ${body.errors?.[0]?.message ?? "no data"}`);
  showIds.push(venue.id);
  return venue;
}

describe("updateTeamMember policy", () => {
  it("lets a group admin edit name, role and password, and the new password signs in", async () => {
    const address = email("editable-staff");
    const target = await createTeamMember(db, {
      groupId,
      propertyId: propertyA,
      email: address,
      password,
      displayName: "Editable Staff",
      role: "STAFF",
    });
    accountIds.push(target.id);

    const { body } = await gql<{ updateTeamMember: TeamMemberView }>(
      UPDATE_TEAM_MEMBER,
      {
        accountId: target.id,
        displayName: "Promoted Staff",
        role: "PROPERTY_ADMIN",
        password: "edited-pass-1",
      },
      { cookie: groupAdminCookie },
    );
    expect(body.errors).toBeUndefined();
    expect(body.data?.updateTeamMember).toMatchObject({
      id: target.id,
      displayName: "Promoted Staff",
      role: "PROPERTY_ADMIN",
      propertyId: propertyA,
    });

    const cookie = await login(address, "edited-pass-1");
    const me = await gql<{ me: { displayName: string; role: string } }>(ME, {}, { cookie });
    expect(me.body.data?.me).toMatchObject({ displayName: "Promoted Staff", role: "PROPERTY_ADMIN" });

    const events = await db
      .select()
      .from(schema.outbox)
      .where(eq(schema.outbox.aggregateId, target.id));
    const updates = events.filter((event) => event.eventType === "account.updated");
    expect(updates).toHaveLength(1);
    expect(updates[0]?.payload).toMatchObject({ accountId: target.id, role: "PROPERTY_ADMIN" });
  });

  it("lets a property admin edit staff at its own property but never assign PROPERTY_ADMIN", async () => {
    const target = await createTeamMember(db, {
      groupId,
      propertyId: propertyA,
      email: email("property-editable"),
      password,
      displayName: "Property Editable",
      role: "STAFF",
    });
    accountIds.push(target.id);

    const rename = await gql<{ updateTeamMember: TeamMemberView }>(
      UPDATE_TEAM_MEMBER,
      { accountId: target.id, displayName: "Renamed By Property Admin" },
      { cookie: propertyAdminCookie },
    );
    expect(rename.body.errors).toBeUndefined();
    expect(rename.body.data?.updateTeamMember.displayName).toBe("Renamed By Property Admin");

    const promote = await gql(
      UPDATE_TEAM_MEMBER,
      { accountId: target.id, role: "PROPERTY_ADMIN" },
      { cookie: propertyAdminCookie },
    );
    expect(promote.body.errors?.[0]?.extensions?.code).toBe("forbidden");

    const reassign = await gql(
      UPDATE_TEAM_MEMBER,
      { accountId: target.id, role: "STAFF" },
      { cookie: propertyAdminCookie },
    );
    expect(reassign.body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });

  it("stops a property admin from editing another property's staff", async () => {
    const { body } = await gql(
      UPDATE_TEAM_MEMBER,
      { accountId: staffBId, displayName: "Cross Property Edit" },
      { cookie: propertyAdminCookie },
    );
    expect(body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });

  it("stops a property admin from editing or suspending a peer property admin", async () => {
    const peer = await createTeamMember(db, {
      groupId,
      propertyId: propertyA,
      email: email("peer-property-admin"),
      password,
      displayName: "Peer Property Admin",
      role: "PROPERTY_ADMIN",
    });
    accountIds.push(peer.id);

    const edit = await gql(
      UPDATE_TEAM_MEMBER,
      { accountId: peer.id, password: "peer-takeover-1" },
      { cookie: propertyAdminCookie },
    );
    expect(edit.body.errors?.[0]?.extensions?.code).toBe("forbidden");

    const suspend = await gql(
      SET_ACTIVE,
      { accountId: peer.id, active: false },
      { cookie: propertyAdminCookie },
    );
    expect(suspend.body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });

  it("refuses GUEST and GROUP_ADMIN targets", async () => {
    for (const accountId of [guestId, secondGroupAdminId]) {
      const { body } = await gql(
        UPDATE_TEAM_MEMBER,
        { accountId, displayName: "Nope" },
        { cookie: groupAdminCookie },
      );
      expect(body.errors?.[0]?.extensions?.code).toBe("forbidden");
    }
  });

  it("never assigns GUEST or GROUP_ADMIN", async () => {
    for (const role of ["GUEST", "GROUP_ADMIN"] as const) {
      const { body } = await gql(
        UPDATE_TEAM_MEMBER,
        { accountId: passwordStaffId, role },
        { cookie: groupAdminCookie },
      );
      expect(body.errors?.[0]?.extensions?.code).toBe("forbidden");
    }
  });

  it("validates the display name and forbids guests", async () => {
    const invalid = await gql(
      UPDATE_TEAM_MEMBER,
      { accountId: passwordStaffId, displayName: "A" },
      { cookie: groupAdminCookie },
    );
    expect(invalid.body.errors?.[0]?.extensions?.code).toBe("invalid_state");

    const guest = await gql(
      UPDATE_TEAM_MEMBER,
      { accountId: passwordStaffId, displayName: "Guest Edit" },
      { cookie: guestCookie },
    );
    expect(guest.body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });
});

describe("changePassword", () => {
  it("rejects a wrong current password", async () => {
    const { body } = await gql(
      CHANGE_PASSWORD,
      { currentPassword: "not-the-password", newPassword: "rotated-pass-1" },
      { cookie: await login(passwordStaffEmail) },
    );
    expect(body.errors?.[0]?.extensions?.code).toBe("invalid_state");
  });

  it("rejects a new password shorter than 8 characters", async () => {
    const { body } = await gql(
      CHANGE_PASSWORD,
      { currentPassword: password, newPassword: "short" },
      { cookie: await login(passwordStaffEmail) },
    );
    expect(body.errors?.[0]?.extensions?.code).toBe("invalid_state");
  });

  it("rotates the password, lets the new one sign in and refutes the old one", async () => {
    const cookie = await login(passwordStaffEmail);
    const { body } = await gql<{ changePassword: boolean }>(
      CHANGE_PASSWORD,
      { currentPassword: password, newPassword: "rotated-pass-1" },
      { cookie },
    );
    expect(body.errors).toBeUndefined();
    expect(body.data?.changePassword).toBe(true);

    const relogin = await login(passwordStaffEmail, "rotated-pass-1");
    const me = await gql<{ me: { id: string } }>(ME, {}, { cookie: relogin });
    expect(me.body.data?.me.id).toBe(passwordStaffId);

    const stale = await gql(LOGIN, { email: passwordStaffEmail, password });
    expect(stale.body.errors?.[0]?.extensions?.code).toBe("unauthorized");

    const events = await db
      .select()
      .from(schema.outbox)
      .where(eq(schema.outbox.aggregateId, passwordStaffId));
    expect(events.filter((event) => event.eventType === "account.password_changed")).toHaveLength(1);
  });

  it("requires a signed-in account", async () => {
    const { body } = await gql(CHANGE_PASSWORD, {
      currentPassword: password,
      newPassword: "rotated-pass-1",
    });
    expect(body.errors?.[0]?.extensions?.code).toBe("unauthorized");
  });
});

describe("updateProfile", () => {
  it("renames the signed-in account and writes account.profile_updated", async () => {
    const { body } = await gql<{ updateProfile: { id: string; displayName: string } }>(
      UPDATE_PROFILE,
      { displayName: "  Renamed Guest  " },
      { cookie: guestCookie },
    );
    expect(body.errors).toBeUndefined();
    expect(body.data?.updateProfile).toMatchObject({ id: guestId, displayName: "Renamed Guest" });

    const me = await gql<{ me: { displayName: string } }>(ME, {}, { cookie: guestCookie });
    expect(me.body.data?.me.displayName).toBe("Renamed Guest");

    const events = await db
      .select()
      .from(schema.outbox)
      .where(eq(schema.outbox.aggregateId, guestId));
    expect(events.filter((event) => event.eventType === "account.profile_updated")).toHaveLength(1);
  });

  it("validates the display name and requires a session", async () => {
    const invalid = await gql(UPDATE_PROFILE, { displayName: "A" }, { cookie: guestCookie });
    expect(invalid.body.errors?.[0]?.extensions?.code).toBe("invalid_state");

    const anonymous = await gql(UPDATE_PROFILE, { displayName: "Anonymous Rename" });
    expect(anonymous.body.errors?.[0]?.extensions?.code).toBe("unauthorized");
  });
});

describe("updateVenue policy", () => {
  it("lets a property admin edit its own venue and keeps the slug stable", async () => {
    const venue = await createVenueAs(propertyAdminCookie, propertyA, "Editable Venue", 20);
    const [before] = await db.select().from(schema.shows).where(eq(schema.shows.id, venue.id));

    const { body } = await gql<{
      updateVenue: {
        id: string;
        title: string;
        kind: string;
        remaining: number;
        priceCents: number;
      };
    }>(
      UPDATE_VENUE,
      { venueId: venue.id, title: "Edited Venue", kind: "DINING", priceCents: 4_200 },
      { cookie: propertyAdminCookie },
    );
    expect(body.errors).toBeUndefined();
    expect(body.data?.updateVenue).toMatchObject({
      id: venue.id,
      title: "Edited Venue",
      kind: "DINING",
      priceCents: 4_200,
      remaining: 20,
    });

    const [after] = await db.select().from(schema.shows).where(eq(schema.shows.id, venue.id));
    expect(after?.slug).toBe(before?.slug);

    const events = await db
      .select()
      .from(schema.outbox)
      .where(eq(schema.outbox.aggregateId, venue.id));
    expect(events.filter((event) => event.eventType === "show.updated")).toHaveLength(1);
  });

  it("stops a property admin from editing another property's venue", async () => {
    const venue = await createVenueAs(groupAdminCookie, propertyB, "Other Property Venue");
    const { body } = await gql(
      UPDATE_VENUE,
      { venueId: venue.id, title: "Cross Property Edit" },
      { cookie: propertyAdminCookie },
    );
    expect(body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });

  it("refuses capacity below the seats already sold", async () => {
    const venue = await createVenueAs(propertyAdminCookie, propertyA, "Sold Guard Venue", 10);
    await db.update(schema.shows).set({ remaining: 3 }).where(eq(schema.shows.id, venue.id));

    const tooSmall = await gql(
      UPDATE_VENUE,
      { venueId: venue.id, capacity: 5 },
      { cookie: propertyAdminCookie },
    );
    expect(tooSmall.body.errors?.[0]?.extensions?.code).toBe("invalid_state");

    const grown = await gql<{ updateVenue: { capacity: number; remaining: number } }>(
      UPDATE_VENUE,
      { venueId: venue.id, capacity: 12 },
      { cookie: propertyAdminCookie },
    );
    expect(grown.body.data?.updateVenue).toMatchObject({ remaining: 5 });
    const [row] = await db.select().from(schema.shows).where(eq(schema.shows.id, venue.id));
    expect(row).toMatchObject({ capacity: 12, remaining: 5 });
  });

  it("validates the patch and forbids guests", async () => {
    const venue = await createVenueAs(propertyAdminCookie, propertyA, "Validated Venue");
    const invalid = await gql(
      UPDATE_VENUE,
      { venueId: venue.id, capacity: 0 },
      { cookie: propertyAdminCookie },
    );
    expect(invalid.body.errors?.[0]?.extensions?.code).toBe("invalid_state");

    const guest = await gql(
      UPDATE_VENUE,
      { venueId: venue.id, title: "Guest Edit" },
      { cookie: guestCookie },
    );
    expect(guest.body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });
});

describe("deleteVenue policy", () => {
  it("refuses to delete a venue with reservations", async () => {
    const venue = await createVenueAs(propertyAdminCookie, propertyA, "Reserved Venue");
    await db.insert(schema.reservations).values({
      accountId: guestId,
      propertyId: propertyA,
      showId: venue.id,
      status: "CONFIRMED",
      seats: 1,
      amountCents: 2_000,
    });

    const { body } = await gql(DELETE_VENUE, { venueId: venue.id }, {
      cookie: propertyAdminCookie,
    });
    expect(body.errors?.[0]?.extensions?.code).toBe("invalid_state");

    const rows = await db.select().from(schema.shows).where(eq(schema.shows.id, venue.id));
    expect(rows).toHaveLength(1);
  });

  it("deletes an unreserved venue and writes show.deleted", async () => {
    const venue = await createVenueAs(propertyAdminCookie, propertyA, "Unreserved Venue");
    const { body } = await gql<{ deleteVenue: boolean }>(
      DELETE_VENUE,
      { venueId: venue.id },
      { cookie: propertyAdminCookie },
    );
    expect(body.errors).toBeUndefined();
    expect(body.data?.deleteVenue).toBe(true);

    const rows = await db.select().from(schema.shows).where(eq(schema.shows.id, venue.id));
    expect(rows).toHaveLength(0);

    const events = await db
      .select()
      .from(schema.outbox)
      .where(eq(schema.outbox.aggregateId, venue.id));
    expect(events.filter((event) => event.eventType === "show.deleted")).toHaveLength(1);
  });

  it("stops a property admin from deleting another property's venue", async () => {
    const venue = await createVenueAs(groupAdminCookie, propertyB, "Other Property Delete");
    const { body } = await gql(DELETE_VENUE, { venueId: venue.id }, {
      cookie: propertyAdminCookie,
    });
    expect(body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });
});

describe("Reservation.expiredPassToken", () => {
  it("issues an expired pass for a live reservation and nothing for a cancelled one", async () => {
    const venue = await createVenueAs(propertyAdminCookie, propertyA, "Pass Preview Venue", 5);

    const [live] = await db
      .insert(schema.reservations)
      .values({
        accountId: guestId,
        propertyId: propertyA,
        showId: venue.id,
        status: "CONFIRMED",
        seats: 1,
        amountCents: 2_000,
      })
      .returning();
    const [cancelled] = await db
      .insert(schema.reservations)
      .values({
        accountId: guestId,
        propertyId: propertyA,
        showId: venue.id,
        status: "CANCELLED",
        seats: 1,
        amountCents: 2_000,
      })
      .returning();
    if (!live || !cancelled) throw new Error("reservation insert failed");

    const { body } = await gql<{
      reservations: Array<{
        id: string;
        status: string;
        passToken: string | null;
        passExpiresAt: string | null;
        expiredPassToken: string | null;
      }>;
    }>(RESERVATIONS, {}, { cookie: guestCookie });
    expect(body.errors).toBeUndefined();

    const liveView = body.data?.reservations.find((row) => row.id === live.id);
    if (!liveView) throw new Error("live reservation missing from the list");
    expect(liveView.passToken).toBeTruthy();
    expect(liveView.expiredPassToken).toBeTruthy();

    const claims = { reservationId: live.id, accountId: guestId, propertyId: propertyA };
    expect(verifyPassToken(liveView.passToken ?? "", claims)).toMatchObject({ ok: true });
    expect(verifyPassToken(liveView.expiredPassToken ?? "", claims)).toMatchObject({
      ok: false,
      reason: "expired",
    });

    const cancelledView = body.data?.reservations.find((row) => row.id === cancelled.id);
    expect(cancelledView?.expiredPassToken ?? null).toBeNull();
    expect(cancelledView?.passToken ?? null).toBeNull();
  });
});

type PropertyView = {
  id: string;
  slug: string;
  name: string;
  timezone: string;
  currency: string;
  status: string;
  offerTitle: string | null;
  occupancyPct: number | null;
  baseCoinsPerDollar: number;
  boostMultiplier: number;
  effectiveCoinsPerDollar: number;
};

function slugFor(label: string): string {
  return `gql-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}-${suffix}`;
}

async function createPropertyAs(
  name: string,
  extra: Record<string, unknown> = {},
): Promise<PropertyView> {
  const { body } = await gql<{ createProperty: PropertyView }>(
    CREATE_PROPERTY,
    { name, slug: slugFor(name), ...extra },
    { cookie: groupAdminCookie },
  );
  const property = body.data?.createProperty;
  if (!property) throw new Error(`createProperty failed: ${body.errors?.[0]?.message ?? "no data"}`);
  mutationPropertyIds.push(property.id);
  return property;
}

describe("deleteTeamMember policy", () => {
  it("lets a property admin delete its own staff; the account leaves the roster and cannot sign in", async () => {
    const target = await createTeamMember(db, {
      groupId,
      propertyId: propertyA,
      email: email("deletable-staff"),
      password,
      displayName: "Deletable Staff",
      role: "STAFF",
    });
    accountIds.push(target.id);

    const { body } = await gql<{ deleteTeamMember: boolean }>(
      DELETE_TEAM_MEMBER,
      { accountId: target.id },
      { cookie: propertyAdminCookie },
    );
    expect(body.errors).toBeUndefined();
    expect(body.data?.deleteTeamMember).toBe(true);

    const team = await gql<{ team: Array<{ id: string }> }>(TEAM, {}, { cookie: propertyAdminCookie });
    expect(team.body.errors).toBeUndefined();
    expect(team.body.data?.team.map((member) => member.id)).not.toContain(target.id);

    const loginAttempt = await gql(LOGIN, { email: target.email, password });
    expect(loginAttempt.body.errors?.[0]?.extensions?.code).toBe("unauthorized");

    const events = await db
      .select()
      .from(schema.outbox)
      .where(eq(schema.outbox.aggregateId, target.id));
    expect(events.filter((event) => event.eventType === "account.deleted")).toHaveLength(1);
  });

  it("stops a property admin from deleting staff at another property", async () => {
    const { body } = await gql(
      DELETE_TEAM_MEMBER,
      { accountId: staffBId },
      { cookie: propertyAdminCookie },
    );
    expect(body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });

  it("stops a property admin from deleting a PROPERTY_ADMIN", async () => {
    const target = await createTeamMember(db, {
      groupId,
      propertyId: propertyA,
      email: email("second-padmin"),
      password,
      displayName: "Second Property Admin",
      role: "PROPERTY_ADMIN",
    });
    accountIds.push(target.id);

    const { body } = await gql(
      DELETE_TEAM_MEMBER,
      { accountId: target.id },
      { cookie: propertyAdminCookie },
    );
    expect(body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });

  it("lets a group admin delete STAFF and PROPERTY_ADMIN anywhere in the group", async () => {
    const staffTarget = await createTeamMember(db, {
      groupId,
      propertyId: propertyB,
      email: email("group-delete-staff"),
      password,
      displayName: "Group Delete Staff",
      role: "STAFF",
    });
    const adminTarget = await createTeamMember(db, {
      groupId,
      propertyId: propertyB,
      email: email("group-delete-admin"),
      password,
      displayName: "Group Delete Admin",
      role: "PROPERTY_ADMIN",
    });
    accountIds.push(staffTarget.id, adminTarget.id);

    for (const accountId of [staffTarget.id, adminTarget.id]) {
      const { body } = await gql<{ deleteTeamMember: boolean }>(
        DELETE_TEAM_MEMBER,
        { accountId },
        { cookie: groupAdminCookie },
      );
      expect(body.errors).toBeUndefined();
      expect(body.data?.deleteTeamMember).toBe(true);
    }

    const team = await gql<{ team: Array<{ id: string }> }>(TEAM, {}, { cookie: groupAdminCookie });
    const ids = team.body.data?.team.map((member) => member.id) ?? [];
    expect(ids).not.toContain(staffTarget.id);
    expect(ids).not.toContain(adminTarget.id);
  });

  it("never lets an admin delete themselves or another GROUP_ADMIN", async () => {
    const selfDelete = await gql(
      DELETE_TEAM_MEMBER,
      { accountId: propertyAdminId },
      { cookie: propertyAdminCookie },
    );
    expect(selfDelete.body.errors?.[0]?.extensions?.code).toBe("forbidden");

    const groupAdminDelete = await gql(
      DELETE_TEAM_MEMBER,
      { accountId: secondGroupAdminId },
      { cookie: groupAdminCookie },
    );
    expect(groupAdminDelete.body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });

  it("forbids guests and staff from deleting anyone", async () => {
    for (const cookie of [guestCookie, staffCookie]) {
      const { body } = await gql(
        DELETE_TEAM_MEMBER,
        { accountId: staffAId },
        { cookie },
      );
      expect(body.errors?.[0]?.extensions?.code).toBe("forbidden");
    }
  });
});

describe("property lifecycle", () => {
  it("lets a group admin create a property with the seeded earn ladder", async () => {
    const { body } = await gql<{ createProperty: PropertyView }>(
      CREATE_PROPERTY,
      {
        name: "GraphQL Resort C",
        slug: `gql-c-${suffix}`,
        timezone: "Asia/Kolkata",
        currency: "INR",
        occupancyPct: 80,
        baseCoinsPerDollar: 2,
      },
      { cookie: groupAdminCookie },
    );
    expect(body.errors).toBeUndefined();
    const property = body.data?.createProperty;
    if (!property) throw new Error("createProperty returned no data");
    mutationPropertyIds.push(property.id);

    expect(property).toMatchObject({
      slug: `gql-c-${suffix}`,
      name: "GraphQL Resort C",
      timezone: "Asia/Kolkata",
      currency: "INR",
      status: "ACTIVE",
      offerTitle: null,
      occupancyPct: 80,
      baseCoinsPerDollar: 2,
      boostMultiplier: 1,
      effectiveCoinsPerDollar: 2,
    });

    // The new property is visible in the guest catalog and quotes from the
    // seeded rules immediately.
    const catalog = await gql<{ properties: Array<{ id: string }> }>(
      PROPERTIES,
      {},
      { cookie: guestCookie },
    );
    expect(catalog.body.data?.properties.map((p) => p.id)).toContain(property.id);
  });

  it("forbids property admins, staff and guests from creating properties", async () => {
    for (const cookie of [propertyAdminCookie, staffCookie, guestCookie]) {
      const { body } = await gql(CREATE_PROPERTY, { name: "Blocked Property" }, { cookie });
      expect(body.errors?.[0]?.extensions?.code).toBe("forbidden");
    }
  });

  it("updates fields, status and occupancy, re-computing the boost band", async () => {
    const property = await createPropertyAs("Updatable Resort");
    const { body } = await gql<{ updateProperty: PropertyView }>(
      UPDATE_PROPERTY,
      {
        propertyId: property.id,
        name: "Updated Resort",
        timezone: "America/Chicago",
        status: "PAUSED",
        occupancyPct: 25,
        offerTitle: "Double coins this week",
      },
      { cookie: groupAdminCookie },
    );
    expect(body.errors).toBeUndefined();
    expect(body.data?.updateProperty).toMatchObject({
      name: "Updated Resort",
      timezone: "America/Chicago",
      status: "PAUSED",
      offerTitle: "Double coins this week",
      occupancyPct: 25,
      boostMultiplier: 3,
    });

    const events = await db
      .select()
      .from(schema.outbox)
      .where(eq(schema.outbox.aggregateId, property.id));
    expect(events.filter((event) => event.eventType === "property.updated")).toHaveLength(1);
  });

  it("archives a property: guests never see it, only a group admin opting in does", async () => {
    const property = await createPropertyAs("Archivable Resort");
    const archived = await gql(
      UPDATE_PROPERTY,
      { propertyId: property.id, status: "ARCHIVED" },
      { cookie: groupAdminCookie },
    );
    expect(archived.body.errors).toBeUndefined();

    // Non-group admins stay on the default filter even when they ask for
    // archived properties.
    for (const cookie of [guestCookie, propertyAdminCookie, staffCookie]) {
      const { body } = await gql<{ properties: Array<{ id: string }> }>(
        PROPERTIES,
        { includeArchived: true },
        { cookie },
      );
      expect(body.data?.properties.map((p) => p.id)).not.toContain(property.id);
    }

    const groupAdmin = await gql<{ properties: Array<{ id: string }> }>(
      PROPERTIES,
      { includeArchived: true },
      { cookie: groupAdminCookie },
    );
    expect(groupAdmin.body.data?.properties.map((p) => p.id)).toContain(property.id);

    const defaultView = await gql<{ properties: Array<{ id: string }> }>(
      PROPERTIES,
      {},
      { cookie: groupAdminCookie },
    );
    expect(defaultView.body.data?.properties.map((p) => p.id)).not.toContain(property.id);
  });

  it("deletes a property with no history and removes it from the catalog", async () => {
    const property = await createPropertyAs("Deletable Resort");
    const { body } = await gql<{ deleteProperty: boolean }>(
      DELETE_PROPERTY,
      { propertyId: property.id },
      { cookie: groupAdminCookie },
    );
    expect(body.errors).toBeUndefined();
    expect(body.data?.deleteProperty).toBe(true);

    const rows = await db
      .select()
      .from(schema.properties)
      .where(eq(schema.properties.id, property.id));
    expect(rows).toHaveLength(0);
    mutationPropertyIds.splice(mutationPropertyIds.indexOf(property.id), 1);
  });

  it("refuses to delete a property with reservation history", async () => {
    const property = await createPropertyAs("Guarded Resort");
    const venue = await createVenueAs(groupAdminCookie, property.id, "Guarded Venue");
    await db.insert(schema.reservations).values({
      accountId: guestId,
      propertyId: property.id,
      showId: venue.id,
      status: "CONFIRMED",
      seats: 1,
      amountCents: 1_000,
    });

    const { body } = await gql(
      DELETE_PROPERTY,
      { propertyId: property.id },
      { cookie: groupAdminCookie },
    );
    expect(body.errors?.[0]?.extensions?.code).toBe("invalid_state");

    const rows = await db
      .select()
      .from(schema.properties)
      .where(eq(schema.properties.id, property.id));
    expect(rows).toHaveLength(1);
  });

  it("forbids property admins, staff and guests from deleting properties", async () => {
    const property = await createPropertyAs("Forbidden Delete Resort");
    for (const cookie of [propertyAdminCookie, staffCookie, guestCookie]) {
      const { body } = await gql(
        DELETE_PROPERTY,
        { propertyId: property.id },
        { cookie },
      );
      expect(body.errors?.[0]?.extensions?.code).toBe("forbidden");
    }
  });
});

describe("setPropertyCoinsOffer", () => {
  it("sets the offer and the earn preview reflects the new rate", async () => {
    const property = await createPropertyAs("Offer Resort", { baseCoinsPerDollar: 1.5 });
    expect(property.baseCoinsPerDollar).toBe(1.5);

    const { body } = await gql<{ setPropertyCoinsOffer: PropertyView }>(
      SET_COINS_OFFER,
      {
        propertyId: property.id,
        coinsPerDollar: 2.5,
        boostMultiplier: 2,
        offerTitle: "5 coins per dollar",
      },
      { cookie: groupAdminCookie },
    );
    expect(body.errors).toBeUndefined();
    expect(body.data?.setPropertyCoinsOffer).toMatchObject({
      baseCoinsPerDollar: 2.5,
      boostMultiplier: 2,
      effectiveCoinsPerDollar: 5,
      offerTitle: "5 coins per dollar",
    });

    // $1,000 ROOM spend: 2.5 base coins/$ (2,500) doubled by the 2x promo
    // band (2,500) plus the $1,000 threshold bonus (750).
    const preview = await gql<{
      earnPreview: { basePoints: number; boostPoints: number; totalPoints: number };
    }>(
      EARN_PREVIEW,
      { propertyId: property.id, category: "ROOM", amountCents: 100_000 },
      { cookie: guestCookie },
    );
    expect(preview.body.errors).toBeUndefined();
    expect(preview.body.data?.earnPreview).toMatchObject({
      basePoints: 2_500,
      boostPoints: 2_500,
      totalPoints: 5_750,
    });
  });

  it("validates coinsPerDollar and boostMultiplier", async () => {
    const property = await createPropertyAs("Validated Offer Resort");
    for (const coinsPerDollar of [0.4, 25]) {
      const { body } = await gql(
        SET_COINS_OFFER,
        { propertyId: property.id, coinsPerDollar },
        { cookie: groupAdminCookie },
      );
      expect(body.errors?.[0]?.extensions?.code).toBe("invalid_state");
    }
    const badBoost = await gql(
      SET_COINS_OFFER,
      { propertyId: property.id, coinsPerDollar: 1, boostMultiplier: 4 },
      { cookie: groupAdminCookie },
    );
    expect(badBoost.body.errors?.[0]?.extensions?.code).toBe("invalid_state");
  });

  it("is group-admin only", async () => {
    const property = await createPropertyAs("Offer Roles Resort");
    for (const cookie of [propertyAdminCookie, staffCookie, guestCookie]) {
      const { body } = await gql(
        SET_COINS_OFFER,
        { propertyId: property.id, coinsPerDollar: 1 },
        { cookie },
      );
      expect(body.errors?.[0]?.extensions?.code).toBe("forbidden");
    }
  });
});

describe("propertyEarnings", () => {
  it("sums revenue, points, staff headcount and revenue by kind", async () => {
    const property = await createPropertyAs("Earnings Resort", { occupancyPct: 60 });
    const venue = await createVenueAs(groupAdminCookie, property.id, "Earnings Venue", 50);

    await db.insert(schema.reservations).values([
      {
        accountId: guestId,
        propertyId: property.id,
        showId: venue.id,
        status: "CONFIRMED",
        seats: 2,
        amountCents: 8_000,
      },
      {
        accountId: guestId,
        propertyId: property.id,
        showId: venue.id,
        status: "CHECKED_IN",
        seats: 1,
        amountCents: 4_000,
      },
      {
        accountId: guestId,
        propertyId: property.id,
        showId: venue.id,
        status: "CANCELLED",
        seats: 1,
        amountCents: 4_000,
      },
    ]);
    await db.insert(schema.loyaltyLedger).values([
      {
        accountId: guestId,
        propertyId: property.id,
        entryType: "CREDIT",
        source: "ROOM",
        points: 500,
        tierCredits: 500,
        multiplierBps: 10_000,
        idempotencyKey: `earnings-credit-${suffix}`,
      },
      {
        accountId: guestId,
        propertyId: property.id,
        entryType: "DEBIT",
        source: "COMP",
        points: 100,
        tierCredits: 0,
        multiplierBps: 10_000,
        idempotencyKey: `earnings-debit-${suffix}`,
      },
    ]);
    const staff = await createTeamMember(db, {
      groupId,
      propertyId: property.id,
      email: email("earnings-staff"),
      password,
      displayName: "Earnings Staff",
      role: "STAFF",
    });
    accountIds.push(staff.id);

    const { body } = await gql<{
      propertyEarnings: {
        property: { id: string; slug: string };
        grossRevenueCents: number;
        checkedInRevenueCents: number;
        totalBookings: number;
        checkedInCount: number;
        pointsIssued: number;
        pointsRedeemed: number;
        activeStaffCount: number;
        upcomingEventsCount: number;
        revenueByKind: Array<{ kind: string; revenueCents: number; bookings: number }>;
      };
    }>(PROPERTY_EARNINGS, { propertyId: property.id }, { cookie: groupAdminCookie });

    expect(body.errors).toBeUndefined();
    expect(body.data?.propertyEarnings).toMatchObject({
      grossRevenueCents: 12_000,
      checkedInRevenueCents: 4_000,
      totalBookings: 2,
      checkedInCount: 1,
      pointsIssued: 500,
      pointsRedeemed: 100,
      activeStaffCount: 1,
      upcomingEventsCount: 1,
    });
    expect(body.data?.propertyEarnings.property).toMatchObject({
      id: property.id,
      slug: property.slug,
    });
    const showKind = body.data?.propertyEarnings.revenueByKind.find((row) => row.kind === "SHOW");
    expect(showKind).toMatchObject({ revenueCents: 12_000, bookings: 2 });
  });

  it("pins a property admin to its own property and rejects foreign reads", async () => {
    const own = await gql<{ propertyEarnings: { property: { id: string } } }>(
      PROPERTY_EARNINGS,
      { propertyId: propertyA },
      { cookie: propertyAdminCookie },
    );
    expect(own.body.errors).toBeUndefined();
    expect(own.body.data?.propertyEarnings.property.id).toBe(propertyA);

    const foreign = await gql(PROPERTY_EARNINGS, { propertyId: propertyB }, {
      cookie: propertyAdminCookie,
    });
    expect(foreign.body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });

  it("forbids staff and guests", async () => {
    for (const cookie of [staffCookie, guestCookie]) {
      const { body } = await gql(PROPERTY_EARNINGS, { propertyId: propertyA }, { cookie });
      expect(body.errors?.[0]?.extensions?.code).toBe("forbidden");
    }
  });
});

describe("groupDashboard", () => {
  it("rolls up the group and flags a low-revenue property", async () => {
    const venue = await createVenueAs(groupAdminCookie, propertyA, "Dashboard Venue", 20);
    await db.insert(schema.reservations).values([
      {
        accountId: guestId,
        propertyId: propertyA,
        showId: venue.id,
        status: "CONFIRMED",
        seats: 2,
        amountCents: 20_000,
      },
      {
        accountId: guestId,
        propertyId: propertyA,
        showId: venue.id,
        status: "CHECKED_IN",
        seats: 1,
        amountCents: 10_000,
      },
    ]);

    const { body } = await gql<{
      groupDashboard: {
        totalRevenueCents: number;
        totalBookings: number;
        totalActiveProperties: number;
        properties: Array<{
          property: { id: string };
          revenueCents: number;
          checkedInRevenueCents: number;
          bookings: number;
          checkedInCount: number;
          revenueSharePct: number;
          isLowRevenue: boolean;
        }>;
      };
    }>(GROUP_DASHBOARD, {}, { cookie: groupAdminCookie });

    expect(body.errors).toBeUndefined();
    const dashboard = body.data?.groupDashboard;
    if (!dashboard) throw new Error("groupDashboard returned no data");

    expect(dashboard.totalBookings).toBeGreaterThanOrEqual(2);
    expect(dashboard.totalRevenueCents).toBeGreaterThanOrEqual(30_000);
    expect(dashboard.totalActiveProperties).toBeGreaterThanOrEqual(2);

    const propertyARow = dashboard.properties.find((row) => row.property.id === propertyA);
    if (!propertyARow) throw new Error("property A missing from the dashboard");
    expect(propertyARow.isLowRevenue).toBe(false);
    expect(propertyARow.revenueCents).toBeGreaterThanOrEqual(30_000);
    expect(propertyARow.bookings).toBeGreaterThanOrEqual(2);
    expect(propertyARow.checkedInCount).toBeGreaterThanOrEqual(1);
    expect(propertyARow.revenueSharePct).toBeGreaterThan(0);

    const propertyBRow = dashboard.properties.find((row) => row.property.id === propertyB);
    if (!propertyBRow) throw new Error("property B missing from the dashboard");
    expect(propertyBRow.isLowRevenue).toBe(true);
  });

  it("is group-admin only", async () => {
    for (const cookie of [propertyAdminCookie, staffCookie, guestCookie]) {
      const { body } = await gql(GROUP_DASHBOARD, {}, { cookie });
      expect(body.errors?.[0]?.extensions?.code).toBe("forbidden");
    }
  });
});

describe("auditLogs", () => {
  it("scopes a property admin strictly to its own property", async () => {
    await createVenueAs(propertyAdminCookie, propertyA, "Audit Venue A");
    await createVenueAs(groupAdminCookie, propertyB, "Audit Venue B");

    const own = await gql<{
      auditLogs: Array<{ id: string; eventType: string; propertyId: string | null }>;
    }>(AUDIT_LOGS, { limit: 200 }, { cookie: propertyAdminCookie });
    expect(own.body.errors).toBeUndefined();
    const entries = own.body.data?.auditLogs ?? [];
    expect(entries.length).toBeGreaterThan(0);
    expect(entries.some((entry) => entry.eventType === "show.created")).toBe(true);
    for (const entry of entries) {
      expect(entry.propertyId === null || entry.propertyId === propertyA).toBe(true);
    }

    const foreign = await gql(AUDIT_LOGS, { propertyId: propertyB }, {
      cookie: propertyAdminCookie,
    });
    expect(foreign.body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });

  it("lets a group admin filter by property or read the whole group", async () => {
    const scoped = await gql<{
      auditLogs: Array<{ eventType: string; propertyId: string | null }>;
    }>(AUDIT_LOGS, { propertyId: propertyB, limit: 200 }, { cookie: groupAdminCookie });
    expect(scoped.body.errors).toBeUndefined();
    const entries = scoped.body.data?.auditLogs ?? [];
    expect(entries.length).toBeGreaterThan(0);
    expect(entries.some((entry) => entry.eventType === "show.created")).toBe(true);
    for (const entry of entries) {
      expect(entry.propertyId).toBe(propertyB);
    }

    const whole = await gql<{ auditLogs: Array<{ id: string }> }>(
      AUDIT_LOGS,
      {},
      { cookie: groupAdminCookie },
    );
    expect(whole.body.errors).toBeUndefined();
    expect(whole.body.data?.auditLogs.length).toBeGreaterThan(0);
  });

  it("forbids staff and guests", async () => {
    for (const cookie of [staffCookie, guestCookie]) {
      const { body } = await gql(AUDIT_LOGS, {}, { cookie });
      expect(body.errors?.[0]?.extensions?.code).toBe("forbidden");
    }
  });
});

describe("propertyReservations", () => {
  it("lists a property's reservations with guest and venue detail", async () => {
    const venue = await createVenueAs(groupAdminCookie, propertyA, "Reservation List Venue", 20);
    const [created] = await db
      .insert(schema.reservations)
      .values({
        accountId: guestId,
        propertyId: propertyA,
        showId: venue.id,
        status: "CONFIRMED",
        seats: 2,
        amountCents: 6_000,
      })
      .returning();
    if (!created) throw new Error("reservation insert failed");

    const { body } = await gql<{
      propertyReservations: Array<{
        id: string;
        propertyId: string;
        showId: string;
        showTitle: string;
        showKind: string;
        startsAt: string;
        accountId: string;
        guestName: string;
        guestEmail: string;
        seats: number;
        amountCents: number;
        status: string;
        pointsQuoted: number | null;
        pointsEarned: number | null;
        createdAt: string;
        checkedInAt: string | null;
      }>;
    }>(PROPERTY_RESERVATIONS, {}, { cookie: staffCookie });

    expect(body.errors).toBeUndefined();
    const rows = body.data?.propertyReservations ?? [];
    expect(rows.length).toBeGreaterThan(0);

    const row = rows.find((candidate) => candidate.id === created.id);
    if (!row) throw new Error("inserted reservation missing from the list");
    expect(row).toMatchObject({
      propertyId: propertyA,
      showId: venue.id,
      showTitle: "Reservation List Venue",
      showKind: "SHOW",
      accountId: guestId,
      guestEmail: email("guest"),
      seats: 2,
      amountCents: 6_000,
      status: "CONFIRMED",
      pointsQuoted: null,
      pointsEarned: null,
      checkedInAt: null,
    });
    expect(row.guestName.length).toBeGreaterThan(0);
    expect(row.startsAt).toBeTruthy();
    expect(row.createdAt).toBeTruthy();
  });

  it("filters to a single show", async () => {
    const venue = await createVenueAs(groupAdminCookie, propertyA, "Filtered Show Venue", 10);
    const [created] = await db
      .insert(schema.reservations)
      .values({
        accountId: guestId,
        propertyId: propertyA,
        showId: venue.id,
        status: "CONFIRMED",
        seats: 1,
        amountCents: 2_000,
      })
      .returning();
    if (!created) throw new Error("reservation insert failed");

    const { body } = await gql<{
      propertyReservations: Array<{ id: string; showId: string }>;
    }>(
      PROPERTY_RESERVATIONS,
      { propertyId: propertyA, showId: venue.id },
      { cookie: propertyAdminCookie },
    );
    expect(body.errors).toBeUndefined();
    const rows = body.data?.propertyReservations ?? [];
    expect(rows.some((row) => row.id === created.id)).toBe(true);
    for (const row of rows) {
      expect(row.showId).toBe(venue.id);
    }
  });

  it("pins staff to their own property and forbids guests", async () => {
    const foreign = await gql(
      PROPERTY_RESERVATIONS,
      { propertyId: propertyB },
      { cookie: staffCookie },
    );
    expect(foreign.body.errors?.[0]?.extensions?.code).toBe("forbidden");

    const guest = await gql(PROPERTY_RESERVATIONS, {}, { cookie: guestCookie });
    expect(guest.body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });

  it("lets a group admin target any property or default to the group's first", async () => {
    const scoped = await gql<{
      propertyReservations: Array<{ id: string; propertyId: string }>;
    }>(PROPERTY_RESERVATIONS, { propertyId: propertyB }, { cookie: groupAdminCookie });
    expect(scoped.body.errors).toBeUndefined();
    for (const row of scoped.body.data?.propertyReservations ?? []) {
      expect(row.propertyId).toBe(propertyB);
    }

    const byDefault = await gql<{
      propertyReservations: Array<{ id: string; propertyId: string }>;
    }>(PROPERTY_RESERVATIONS, {}, { cookie: groupAdminCookie });
    expect(byDefault.body.errors).toBeUndefined();
    const defaultPropertyIds = new Set(
      (byDefault.body.data?.propertyReservations ?? []).map((row) => row.propertyId),
    );
    expect(defaultPropertyIds.size).toBeLessThanOrEqual(1);
  });
});

describe("staff venue hosting", () => {
  it("lets staff create and update events at their own property", async () => {
    const { body } = await gql<{
      createVenue: { id: string; propertyId: string; title: string; remaining: number };
    }>(
      CREATE_VENUE,
      {
        propertyId: propertyA,
        title: "Staff Hosted Show",
        kind: "SHOW",
        startsAt: new Date(Date.now() + 86_400_000).toISOString(),
        capacity: 12,
        priceCents: 1_500,
      },
      { cookie: staffCookie },
    );
    expect(body.errors).toBeUndefined();
    const venue = body.data?.createVenue;
    if (!venue) throw new Error("staff createVenue returned no data");
    expect(venue).toMatchObject({ propertyId: propertyA, title: "Staff Hosted Show", remaining: 12 });
    showIds.push(venue.id);

    const updated = await gql<{ updateVenue: { title: string } }>(
      UPDATE_VENUE,
      { venueId: venue.id, title: "Staff Edited Show" },
      { cookie: staffCookie },
    );
    expect(updated.body.errors).toBeUndefined();
    expect(updated.body.data?.updateVenue.title).toBe("Staff Edited Show");
  });

  it("forbids staff from creating events at another property", async () => {
    const { body } = await gql(
      CREATE_VENUE,
      {
        propertyId: propertyB,
        title: "Cross Property Staff Show",
        kind: "SHOW",
        startsAt: new Date(Date.now() + 86_400_000).toISOString(),
        capacity: 5,
        priceCents: 500,
      },
      { cookie: staffCookie },
    );
    expect(body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });

  it("forbids staff from editing another property's venue", async () => {
    const venue = await createVenueAs(groupAdminCookie, propertyB, "Staff Foreign Venue");
    const { body } = await gql(
      UPDATE_VENUE,
      { venueId: venue.id, title: "Staff Cross Edit" },
      { cookie: staffCookie },
    );
    expect(body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });

  it("keeps deleteVenue admin-only for staff", async () => {
    const venue = await createVenueAs(staffCookie, propertyA, "Staff Delete Attempt");
    const { body } = await gql(DELETE_VENUE, { venueId: venue.id }, { cookie: staffCookie });
    expect(body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });
});
