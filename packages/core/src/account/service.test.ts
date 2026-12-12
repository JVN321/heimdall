import { randomUUID } from "node:crypto";

import { asc, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  InvalidStateError,
  NotFoundError,
  changePassword,
  createDb,
  createTeamMember,
  createVenue,
  deleteTeamMember,
  deleteVenue,
  listTeam,
  registerGuest,
  schema,
  setTeamMemberActive,
  updateProfile,
  updateTeamMember,
  updateVenue,
  verifyPassword,
} from "../index.js";

/**
 * Integration proof for F1/F2/F3 against real Postgres. The account service is
 * role-agnostic; GraphQL enforces who may call it, and those policy checks live
 * in the bff-web test.
 */
const { sql, db } = createDb();
const suffix = randomUUID().replace(/-/g, "").slice(0, 10);

let demoGroupId = "";
let groupId = "";
let propertyA = "";
let propertyB = "";
let demoPropertyId = "";
let groupAdminId = "";
let propertyAdminId = "";
let staffAId = "";
let staffBId = "";
let guestId = "";

const accountIds: string[] = [];
const showIds: string[] = [];

function email(label: string): string {
  return `${label}-${suffix}@example.test`;
}

async function insertAccount(input: {
  groupId: string;
  propertyId?: string | null;
  email: string;
  displayName: string;
  role: "GUEST" | "GROUP_ADMIN" | "STAFF" | "PROPERTY_ADMIN";
}) {
  const [account] = await db
    .insert(schema.accounts)
    .values({
      groupId: input.groupId,
      propertyId: input.propertyId ?? null,
      email: input.email,
      displayName: input.displayName,
      passwordHash: "scrypt$deadbeef$deadbeef",
      role: input.role,
      status: "ACTIVE",
    })
    .returning();
  if (!account) throw new Error("account insert failed");
  accountIds.push(account.id);
  await db.insert(schema.loyaltyWallets).values({ accountId: account.id, points: 0, tierCredits: 0 });
  return account;
}

beforeAll(async () => {
  // registerGuest always targets the first (demo) group; capture its id so the
  // sign-up assertion does not depend on the group name.
  const [firstGroup] = await db
    .select({ id: schema.resortGroups.id })
    .from(schema.resortGroups)
    .orderBy(asc(schema.resortGroups.createdAt))
    .limit(1);
  if (!firstGroup) throw new Error("no resort group — run db:seed first");
  demoGroupId = firstGroup.id;

  const [outsideProperty] = await db
    .select({ id: schema.properties.id })
    .from(schema.properties)
    .where(eq(schema.properties.groupId, demoGroupId))
    .limit(1);
  demoPropertyId = outsideProperty?.id ?? "";

  const [group] = await db
    .insert(schema.resortGroups)
    .values({ name: `F1 Group ${suffix}` })
    .returning();
  if (!group) throw new Error("group insert failed");
  groupId = group.id;

  const insertedProperties = await db
    .insert(schema.properties)
    .values([
      { groupId, slug: `f1-a-${suffix}`, name: "F1 Property A" },
      { groupId, slug: `f1-b-${suffix}`, name: "F1 Property B" },
    ])
    .returning();
  const [a, b] = insertedProperties;
  if (!a || !b) throw new Error("property insert failed");
  propertyA = a.id;
  propertyB = b.id;

  const groupAdmin = await insertAccount({
    groupId,
    email: email("group-admin"),
    displayName: "Group Admin",
    role: "GROUP_ADMIN",
  });
  groupAdminId = groupAdmin.id;

  const propertyAdmin = await createTeamMember(db, {
    groupId,
    propertyId: propertyA,
    email: email("property-admin"),
    password: "admin-pass-1",
    displayName: "Property Admin A",
    role: "PROPERTY_ADMIN",
  });
  propertyAdminId = propertyAdmin.id;
  accountIds.push(propertyAdmin.id);

  const staffA = await createTeamMember(db, {
    groupId,
    propertyId: propertyA,
    email: email("staff-a"),
    password: "staff-pass-1",
    displayName: "Staff A",
    role: "STAFF",
  });
  staffAId = staffA.id;
  accountIds.push(staffA.id);

  const staffB = await createTeamMember(db, {
    groupId,
    propertyId: propertyB,
    email: email("staff-b"),
    password: "staff-pass-1",
    displayName: "Staff B",
    role: "STAFF",
  });
  staffBId = staffB.id;
  accountIds.push(staffB.id);

  const guest = await insertAccount({
    groupId,
    email: email("guest"),
    displayName: "Group Guest",
    role: "GUEST",
  });
  guestId = guest.id;
});

afterAll(async () => {
  if (showIds.length > 0) {
    await db.delete(schema.reservations).where(inArray(schema.reservations.showId, showIds));
  }
  if (accountIds.length > 0) {
    await db.delete(schema.loyaltyWallets).where(inArray(schema.loyaltyWallets.accountId, accountIds));
    await db.delete(schema.outbox).where(inArray(schema.outbox.aggregateId, accountIds));
    await db.delete(schema.accounts).where(inArray(schema.accounts.id, accountIds));
  }
  if (showIds.length > 0) {
    await db.delete(schema.outbox).where(inArray(schema.outbox.aggregateId, showIds));
  }
  await db.delete(schema.shows).where(inArray(schema.shows.propertyId, [propertyA, propertyB]));
  await db.delete(schema.properties).where(inArray(schema.properties.id, [propertyA, propertyB]));
  await db.delete(schema.resortGroups).where(eq(schema.resortGroups.id, groupId));
  await sql.end();
});

describe("registerGuest", () => {
  it("creates a GUEST with an empty wallet, a hashed password and one account.created event", async () => {
    const address = email("signup");
    const account = await registerGuest(db, {
      email: `  ${address.toUpperCase()}  `,
      password: "hunter2hunter2",
      displayName: "  New Guest  ",
    });
    accountIds.push(account.id);

    expect(account.email).toBe(address);
    expect(account.displayName).toBe("New Guest");
    expect(account.role).toBe("GUEST");
    expect(account.propertyId).toBeNull();
    expect(account.groupId).toBe(demoGroupId);

    const [stored] = await db
      .select()
      .from(schema.accounts)
      .where(eq(schema.accounts.id, account.id));
    expect(stored?.passwordHash).toMatch(/^scrypt\$/);
    expect(stored?.passwordHash).not.toContain("hunter2hunter2");
    expect(verifyPassword("hunter2hunter2", stored?.passwordHash ?? "")).toBe(true);
    expect(stored?.status).toBe("ACTIVE");

    const [wallet] = await db
      .select()
      .from(schema.loyaltyWallets)
      .where(eq(schema.loyaltyWallets.accountId, account.id));
    expect(wallet).toMatchObject({ points: 0, tierCredits: 0, tier: "SILVER" });

    const events = await db
      .select()
      .from(schema.outbox)
      .where(eq(schema.outbox.aggregateId, account.id));
    expect(events).toHaveLength(1);
    expect(events[0]?.aggregateType).toBe("account");
    expect(events[0]?.eventType).toBe("account.created");
    expect(events[0]?.payload).toMatchObject({ accountId: account.id, role: "GUEST" });
  });

  it("rejects a duplicate email with invalid_state", async () => {
    const address = email("duplicate-signup");
    const first = await registerGuest(db, {
      email: address,
      password: "hunter2hunter2",
      displayName: "First",
    });
    accountIds.push(first.id);

    await expect(
      registerGuest(db, { email: address, password: "hunter2hunter2", displayName: "Second" }),
    ).rejects.toBeInstanceOf(InvalidStateError);
  });

  it("validates email, password length and display name before writing", async () => {
    await expect(
      registerGuest(db, { email: "not-an-email", password: "long-enough", displayName: "Ok Name" }),
    ).rejects.toBeInstanceOf(InvalidStateError);

    await expect(
      registerGuest(db, { email: email("short-pass"), password: "short", displayName: "Ok Name" }),
    ).rejects.toBeInstanceOf(InvalidStateError);

    await expect(
      registerGuest(db, { email: email("short-name"), password: "long-enough", displayName: "A" }),
    ).rejects.toBeInstanceOf(InvalidStateError);
  });
});

describe("listTeam", () => {
  it("returns staff and admins across properties, never GUEST", async () => {
    const team = await listTeam(db, { groupId });
    const ids = team.map((member) => member.id);

    expect(ids).toEqual(expect.arrayContaining([groupAdminId, propertyAdminId, staffAId, staffBId]));
    expect(ids).not.toContain(guestId);
    expect(team.every((member) => member.role !== "GUEST")).toBe(true);

    // Newest first.
    for (let index = 1; index < team.length; index += 1) {
      const previous = team[index - 1]?.createdAt.getTime() ?? 0;
      const current = team[index]?.createdAt.getTime() ?? 0;
      expect(previous).toBeGreaterThanOrEqual(current);
    }
  });

  it("scopes to one property without leaking the other property's staff", async () => {
    const team = await listTeam(db, { groupId, scopePropertyId: propertyA });
    const ids = team.map((member) => member.id);

    expect(ids).toEqual(expect.arrayContaining([propertyAdminId, staffAId]));
    expect(ids).not.toContain(staffBId);
    expect(ids).not.toContain(groupAdminId);
  });
});

describe("createTeamMember", () => {
  it("creates a PROPERTY_ADMIN with a wallet and an account.created event", async () => {
    const member = await createTeamMember(db, {
      groupId,
      propertyId: propertyB,
      email: email("second-property-admin"),
      password: "admin-pass-2",
      displayName: "Property Admin B",
      role: "PROPERTY_ADMIN",
    });
    accountIds.push(member.id);

    expect(member.role).toBe("PROPERTY_ADMIN");
    expect(member.propertyId).toBe(propertyB);
    expect(member.status).toBe("ACTIVE");

    const [wallet] = await db
      .select()
      .from(schema.loyaltyWallets)
      .where(eq(schema.loyaltyWallets.accountId, member.id));
    expect(wallet?.points).toBe(0);

    const events = await db
      .select()
      .from(schema.outbox)
      .where(eq(schema.outbox.aggregateId, member.id));
    expect(events[0]?.eventType).toBe("account.created");
    expect(events[0]?.payload).toMatchObject({
      role: "PROPERTY_ADMIN",
      propertyId: propertyB,
    });
  });

  it("never creates GUEST or GROUP_ADMIN accounts", async () => {
    for (const role of ["GUEST", "GROUP_ADMIN"] as const) {
      await expect(
        createTeamMember(db, {
          groupId,
          propertyId: propertyA,
          email: email(`blocked-${role.toLowerCase()}`),
          password: "staff-pass-1",
          displayName: "Blocked Role",
          role,
        }),
      ).rejects.toBeInstanceOf(InvalidStateError);
    }
  });

  it("requires a property and a property from the actor's group", async () => {
    await expect(
      createTeamMember(db, {
        groupId,
        propertyId: null,
        email: email("no-property"),
        password: "staff-pass-1",
        displayName: "No Property",
        role: "STAFF",
      }),
    ).rejects.toBeInstanceOf(InvalidStateError);

    expect(demoPropertyId).not.toBe("");
    await expect(
      createTeamMember(db, {
        groupId,
        propertyId: demoPropertyId,
        email: email("foreign-property"),
        password: "staff-pass-1",
        displayName: "Foreign Property",
        role: "STAFF",
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("rejects a duplicate email with invalid_state", async () => {
    const address = email("duplicate-team");
    const member = await createTeamMember(db, {
      groupId,
      propertyId: propertyA,
      email: address,
      password: "staff-pass-1",
      displayName: "First Staff",
      role: "STAFF",
    });
    accountIds.push(member.id);

    await expect(
      createTeamMember(db, {
        groupId,
        propertyId: propertyA,
        email: address,
        password: "staff-pass-1",
        displayName: "Second Staff",
        role: "STAFF",
      }),
    ).rejects.toBeInstanceOf(InvalidStateError);
  });
});

describe("setTeamMemberActive", () => {
  it("refuses to change the actor's own status", async () => {
    await expect(
      setTeamMemberActive(db, {
        groupId,
        actorId: staffAId,
        accountId: staffAId,
        active: false,
      }),
    ).rejects.toBeInstanceOf(InvalidStateError);
  });

  it("refuses to suspend a GROUP_ADMIN", async () => {
    await expect(
      setTeamMemberActive(db, {
        groupId,
        actorId: groupAdminId,
        accountId: groupAdminId,
        active: false,
      }),
    ).rejects.toBeInstanceOf(InvalidStateError);

    // Even when the actor is someone else, the target role guard applies.
    await expect(
      setTeamMemberActive(db, {
        groupId,
        actorId: propertyAdminId,
        accountId: groupAdminId,
        active: false,
      }),
    ).rejects.toBeInstanceOf(InvalidStateError);
  });

  it("suspends and reactivates a staff member, writing status_changed each time", async () => {
    const suspended = await setTeamMemberActive(db, {
      groupId,
      actorId: groupAdminId,
      accountId: staffBId,
      active: false,
    });
    expect(suspended.status).toBe("SUSPENDED");

    const events = await db
      .select()
      .from(schema.outbox)
      .where(eq(schema.outbox.aggregateId, staffBId));
    const statusEvents = events.filter((event) => event.eventType === "account.status_changed");
    expect(statusEvents).toHaveLength(1);
    expect(statusEvents[0]?.payload).toMatchObject({ status: "SUSPENDED", active: false });

    const active = await setTeamMemberActive(db, {
      groupId,
      actorId: groupAdminId,
      accountId: staffBId,
      active: true,
    });
    expect(active.status).toBe("ACTIVE");
  });

  it("cannot target an account in another group", async () => {
    const outsider = await insertAccount({
      groupId: demoGroupId,
      email: email("outsider"),
      displayName: "Outsider",
      role: "STAFF",
    });

    await expect(
      setTeamMemberActive(db, {
        groupId,
        actorId: groupAdminId,
        accountId: outsider.id,
        active: false,
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("createVenue", () => {
  it("creates a show with remaining = capacity, a per-property slug and one show.created event", async () => {
    const show = await createVenue(db, {
      propertyId: propertyA,
      title: "Sunset Jazz Night",
      kind: "SHOW",
      startsAt: new Date(Date.now() + 86_400_000),
      capacity: 40,
      priceCents: 5_000,
    });
    showIds.push(show.id);

    expect(show.remaining).toBe(40);
    expect(show.capacity).toBe(40);
    expect(show.slug).toMatch(/^sunset-jazz-night-[a-z0-9]{6}$/);

    const events = await db
      .select()
      .from(schema.outbox)
      .where(eq(schema.outbox.aggregateId, show.id));
    expect(events).toHaveLength(1);
    expect(events[0]?.aggregateType).toBe("show");
    expect(events[0]?.eventType).toBe("show.created");
    expect(events[0]?.payload).toMatchObject({ showId: show.id, remaining: 40, capacity: 40 });
  });

  it("keeps slugs unique per property for the same title", async () => {
    const first = await createVenue(db, {
      propertyId: propertyB,
      title: "Poolside Cabana",
      kind: "CABANA",
      startsAt: new Date(Date.now() + 86_400_000),
      capacity: 8,
      priceCents: 1_500,
    });
    const second = await createVenue(db, {
      propertyId: propertyB,
      title: "Poolside Cabana",
      kind: "CABANA",
      startsAt: new Date(Date.now() + 86_400_000),
      capacity: 8,
      priceCents: 1_500,
    });
    showIds.push(first.id, second.id);

    expect(first.slug).not.toBe(second.slug);
  });

  it("validates capacity, price and startsAt", async () => {
    const base = {
      propertyId: propertyA,
      title: "Valid Title",
      kind: "SHOW" as const,
      startsAt: new Date(Date.now() + 86_400_000),
      capacity: 10,
      priceCents: 1_000,
    };

    await expect(createVenue(db, { ...base, capacity: 0 })).rejects.toBeInstanceOf(
      InvalidStateError,
    );
    await expect(createVenue(db, { ...base, capacity: 1_001 })).rejects.toBeInstanceOf(
      InvalidStateError,
    );
    await expect(createVenue(db, { ...base, priceCents: -1 })).rejects.toBeInstanceOf(
      InvalidStateError,
    );
    await expect(createVenue(db, { ...base, title: "x" })).rejects.toBeInstanceOf(
      InvalidStateError,
    );
    await expect(createVenue(db, { ...base, startsAt: new Date("not-a-date") })).rejects.toBeInstanceOf(
      InvalidStateError,
    );
  });

  it("rejects an unknown property", async () => {
    await expect(
      createVenue(db, {
        propertyId: randomUUID(),
        title: "Nowhere Show",
        kind: "SHOW",
        startsAt: new Date(Date.now() + 86_400_000),
        capacity: 10,
        priceCents: 1_000,
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("updateTeamMember", () => {
  it("updates name, role and password in one account.updated event", async () => {
    const member = await createTeamMember(db, {
      groupId,
      propertyId: propertyA,
      email: email("update-me"),
      password: "staff-pass-1",
      displayName: "Before Update",
      role: "STAFF",
    });
    accountIds.push(member.id);

    const updated = await updateTeamMember(db, {
      groupId,
      actorId: groupAdminId,
      scopePropertyId: null,
      accountId: member.id,
      displayName: "  After Update  ",
      role: "PROPERTY_ADMIN",
      password: "brand-new-pass",
    });

    expect(updated.displayName).toBe("After Update");
    expect(updated.role).toBe("PROPERTY_ADMIN");

    const [stored] = await db
      .select()
      .from(schema.accounts)
      .where(eq(schema.accounts.id, member.id));
    expect(verifyPassword("brand-new-pass", stored?.passwordHash ?? "")).toBe(true);

    const events = await db
      .select()
      .from(schema.outbox)
      .where(eq(schema.outbox.aggregateId, member.id));
    const updates = events.filter((event) => event.eventType === "account.updated");
    expect(updates).toHaveLength(1);
    expect(updates[0]?.payload).toMatchObject({
      accountId: member.id,
      role: "PROPERTY_ADMIN",
      previousRole: "STAFF",
      passwordChanged: true,
      actorId: groupAdminId,
    });
  });

  it("accepts a display-name-only patch without touching the hash", async () => {
    const member = await createTeamMember(db, {
      groupId,
      propertyId: propertyA,
      email: email("rename-only"),
      password: "staff-pass-1",
      displayName: "Rename Only",
      role: "STAFF",
    });
    accountIds.push(member.id);

    const [before] = await db
      .select()
      .from(schema.accounts)
      .where(eq(schema.accounts.id, member.id));

    const updated = await updateTeamMember(db, {
      groupId,
      actorId: groupAdminId,
      scopePropertyId: null,
      accountId: member.id,
      displayName: "Renamed Only",
    });
    expect(updated.displayName).toBe("Renamed Only");

    const [after] = await db
      .select()
      .from(schema.accounts)
      .where(eq(schema.accounts.id, member.id));
    expect(after?.passwordHash).toBe(before?.passwordHash);
    expect(after?.role).toBe("STAFF");
  });

  it("refuses GUEST and GROUP_ADMIN targets", async () => {
    for (const accountId of [guestId, groupAdminId]) {
      await expect(
        updateTeamMember(db, {
          groupId,
          actorId: groupAdminId,
          scopePropertyId: null,
          accountId,
          displayName: "Nope",
        }),
      ).rejects.toBeInstanceOf(InvalidStateError);
    }
  });

  it("refuses accounts from another group", async () => {
    const outsider = await insertAccount({
      groupId: demoGroupId,
      email: email("update-outsider"),
      displayName: "Update Outsider",
      role: "STAFF",
    });

    await expect(
      updateTeamMember(db, {
        groupId,
        actorId: groupAdminId,
        scopePropertyId: null,
        accountId: outsider.id,
        displayName: "Nope",
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("keeps a property-scoped actor inside its own property", async () => {
    await expect(
      updateTeamMember(db, {
        groupId,
        actorId: propertyAdminId,
        scopePropertyId: propertyA,
        accountId: staffBId,
        displayName: "Cross Property Edit",
      }),
    ).rejects.toBeInstanceOf(InvalidStateError);
  });

  it("stops a property-scoped actor from assigning any role", async () => {
    for (const role of ["STAFF", "PROPERTY_ADMIN"] as const) {
      await expect(
        updateTeamMember(db, {
          groupId,
          actorId: propertyAdminId,
          scopePropertyId: propertyA,
          accountId: staffAId,
          role,
        }),
      ).rejects.toBeInstanceOf(InvalidStateError);
    }
  });

  it("never assigns GUEST or GROUP_ADMIN and validates name, password and empty patches", async () => {
    for (const role of ["GUEST", "GROUP_ADMIN"] as const) {
      await expect(
        updateTeamMember(db, {
          groupId,
          actorId: groupAdminId,
          scopePropertyId: null,
          accountId: staffAId,
          role,
        }),
      ).rejects.toBeInstanceOf(InvalidStateError);
    }

    await expect(
      updateTeamMember(db, {
        groupId,
        actorId: groupAdminId,
        scopePropertyId: null,
        accountId: staffAId,
        displayName: "A",
      }),
    ).rejects.toBeInstanceOf(InvalidStateError);

    await expect(
      updateTeamMember(db, {
        groupId,
        actorId: groupAdminId,
        scopePropertyId: null,
        accountId: staffAId,
        password: "short",
      }),
    ).rejects.toBeInstanceOf(InvalidStateError);

    await expect(
      updateTeamMember(db, {
        groupId,
        actorId: groupAdminId,
        scopePropertyId: null,
        accountId: staffAId,
      }),
    ).rejects.toBeInstanceOf(InvalidStateError);
  });
});

describe("changePassword", () => {
  it("rejects a wrong current password", async () => {
    const [before] = await db
      .select()
      .from(schema.accounts)
      .where(eq(schema.accounts.id, staffAId));

    await expect(
      changePassword(db, {
        accountId: staffAId,
        currentPassword: "not-the-password",
        newPassword: "new-password-1",
      }),
    ).rejects.toBeInstanceOf(InvalidStateError);

    const [after] = await db
      .select()
      .from(schema.accounts)
      .where(eq(schema.accounts.id, staffAId));
    expect(after?.passwordHash).toBe(before?.passwordHash);
  });

  it("rejects a new password shorter than 8 characters", async () => {
    await expect(
      changePassword(db, {
        accountId: staffAId,
        currentPassword: "staff-pass-1",
        newPassword: "short",
      }),
    ).rejects.toBeInstanceOf(InvalidStateError);
  });

  it("rehashes a correct change and writes account.password_changed", async () => {
    const changed = await changePassword(db, {
      accountId: staffAId,
      currentPassword: "staff-pass-1",
      newPassword: "rotated-pass-1",
    });
    expect(changed).toBe(true);

    const [stored] = await db
      .select()
      .from(schema.accounts)
      .where(eq(schema.accounts.id, staffAId));
    expect(stored?.passwordHash).toMatch(/^scrypt\$/);
    expect(verifyPassword("rotated-pass-1", stored?.passwordHash ?? "")).toBe(true);
    expect(verifyPassword("staff-pass-1", stored?.passwordHash ?? "")).toBe(false);

    const events = await db
      .select()
      .from(schema.outbox)
      .where(eq(schema.outbox.aggregateId, staffAId));
    const passwordEvents = events.filter(
      (event) => event.eventType === "account.password_changed",
    );
    expect(passwordEvents).toHaveLength(1);
    expect(passwordEvents[0]?.payload).toMatchObject({ accountId: staffAId });
    expect(JSON.stringify(passwordEvents[0]?.payload)).not.toContain("rotated-pass-1");
  });
});

describe("updateProfile", () => {
  it("renames the signed-in account and writes account.profile_updated", async () => {
    const updated = await updateProfile(db, {
      accountId: guestId,
      displayName: "  Renamed Guest  ",
    });
    expect(updated.displayName).toBe("Renamed Guest");
    expect(updated.id).toBe(guestId);

    const events = await db
      .select()
      .from(schema.outbox)
      .where(eq(schema.outbox.aggregateId, guestId));
    const profileEvents = events.filter(
      (event) => event.eventType === "account.profile_updated",
    );
    expect(profileEvents).toHaveLength(1);
    expect(profileEvents[0]?.payload).toMatchObject({
      accountId: guestId,
      displayName: "Renamed Guest",
    });
  });

  it("validates the display name bounds", async () => {
    await expect(
      updateProfile(db, { accountId: guestId, displayName: "A" }),
    ).rejects.toBeInstanceOf(InvalidStateError);
    await expect(
      updateProfile(db, { accountId: guestId, displayName: "x".repeat(81) }),
    ).rejects.toBeInstanceOf(InvalidStateError);
  });
});

describe("updateVenue", () => {
  it("edits fields in place and keeps the slug stable", async () => {
    const show = await createVenue(db, {
      propertyId: propertyA,
      title: "Original Venue",
      kind: "SHOW",
      startsAt: new Date(Date.now() + 86_400_000),
      capacity: 20,
      priceCents: 3_000,
    });
    showIds.push(show.id);

    const startsAt = new Date(Date.now() + 2 * 86_400_000);
    const updated = await updateVenue(db, {
      propertyId: propertyA,
      venueId: show.id,
      title: "  Renamed Venue  ",
      kind: "DINING",
      startsAt,
      priceCents: 4_500,
    });

    expect(updated.slug).toBe(show.slug);
    expect(updated.title).toBe("Renamed Venue");
    expect(updated.kind).toBe("DINING");
    expect(updated.startsAt.getTime()).toBe(startsAt.getTime());
    expect(updated.priceCents).toBe(4_500);
    expect(updated.capacity).toBe(20);
    expect(updated.remaining).toBe(20);

    const events = await db
      .select()
      .from(schema.outbox)
      .where(eq(schema.outbox.aggregateId, show.id));
    const updates = events.filter((event) => event.eventType === "show.updated");
    expect(updates).toHaveLength(1);
    expect(updates[0]?.payload).toMatchObject({
      showId: show.id,
      title: "Renamed Venue",
      remaining: 20,
    });
  });

  it("refuses a capacity below the seats already sold", async () => {
    const show = await createVenue(db, {
      propertyId: propertyA,
      title: "Nearly Sold Out",
      kind: "SHOW",
      startsAt: new Date(Date.now() + 86_400_000),
      capacity: 10,
      priceCents: 2_000,
    });
    showIds.push(show.id);
    await db.update(schema.shows).set({ remaining: 7 }).where(eq(schema.shows.id, show.id));

    await expect(
      updateVenue(db, { propertyId: propertyA, venueId: show.id, capacity: 2 }),
    ).rejects.toBeInstanceOf(InvalidStateError);

    const grown = await updateVenue(db, {
      propertyId: propertyA,
      venueId: show.id,
      capacity: 12,
    });
    expect(grown.capacity).toBe(12);
    expect(grown.remaining).toBe(9);
  });

  it("refuses a venue from another property", async () => {
    const show = await createVenue(db, {
      propertyId: propertyB,
      title: "Property B Venue",
      kind: "SHOW",
      startsAt: new Date(Date.now() + 86_400_000),
      capacity: 10,
      priceCents: 1_000,
    });
    showIds.push(show.id);

    await expect(
      updateVenue(db, { propertyId: propertyA, venueId: show.id, title: "Cross Property" }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("validates title, capacity, price and startsAt", async () => {
    const show = await createVenue(db, {
      propertyId: propertyA,
      title: "Validation Venue",
      kind: "SHOW",
      startsAt: new Date(Date.now() + 86_400_000),
      capacity: 10,
      priceCents: 1_000,
    });
    showIds.push(show.id);

    for (const patch of [
      { title: "x" },
      { capacity: 0 },
      { capacity: 1_001 },
      { priceCents: -1 },
      { startsAt: new Date("not-a-date") },
    ]) {
      await expect(
        updateVenue(db, { propertyId: propertyA, venueId: show.id, ...patch }),
      ).rejects.toBeInstanceOf(InvalidStateError);
    }

    await expect(
      updateVenue(db, { propertyId: propertyA, venueId: show.id }),
    ).rejects.toBeInstanceOf(InvalidStateError);
  });
});

describe("deleteVenue", () => {
  it("refuses to delete a venue that has reservations", async () => {
    const show = await createVenue(db, {
      propertyId: propertyA,
      title: "Booked Venue",
      kind: "SHOW",
      startsAt: new Date(Date.now() + 86_400_000),
      capacity: 10,
      priceCents: 2_500,
    });
    showIds.push(show.id);

    await db.insert(schema.reservations).values({
      accountId: guestId,
      propertyId: propertyA,
      showId: show.id,
      status: "CONFIRMED",
      seats: 2,
      amountCents: 5_000,
    });

    await expect(
      deleteVenue(db, { propertyId: propertyA, venueId: show.id }),
    ).rejects.toBeInstanceOf(InvalidStateError);

    const [stillThere] = await db.select().from(schema.shows).where(eq(schema.shows.id, show.id));
    expect(stillThere?.id).toBe(show.id);
  });

  it("deletes an unreserved venue and writes show.deleted", async () => {
    const show = await createVenue(db, {
      propertyId: propertyA,
      title: "Disposable Venue",
      kind: "SHOW",
      startsAt: new Date(Date.now() + 86_400_000),
      capacity: 10,
      priceCents: 1_000,
    });

    const deleted = await deleteVenue(db, { propertyId: propertyA, venueId: show.id });
    expect(deleted).toBe(true);

    const rows = await db.select().from(schema.shows).where(eq(schema.shows.id, show.id));
    expect(rows).toHaveLength(0);

    const events = await db
      .select()
      .from(schema.outbox)
      .where(eq(schema.outbox.aggregateId, show.id));
    const deletes = events.filter((event) => event.eventType === "show.deleted");
    expect(deletes).toHaveLength(1);
    expect(deletes[0]?.payload).toMatchObject({ showId: show.id, propertyId: propertyA });
  });

  it("refuses a venue from another property", async () => {
    const show = await createVenue(db, {
      propertyId: propertyB,
      title: "Other Property Delete",
      kind: "SHOW",
      startsAt: new Date(Date.now() + 86_400_000),
      capacity: 10,
      priceCents: 1_000,
    });
    showIds.push(show.id);

    await expect(
      deleteVenue(db, { propertyId: propertyA, venueId: show.id }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("deleteTeamMember", () => {
  it("soft-deletes a staff member, renames email, hides from listTeam and frees the email for re-hire", async () => {
    const address = email("fire-me");
    const member = await createTeamMember(db, {
      groupId,
      propertyId: propertyA,
      email: address,
      password: "staff-pass-1",
      displayName: "Fire Me",
      role: "STAFF",
    });
    accountIds.push(member.id);

    const deleted = await deleteTeamMember(db, {
      groupId,
      actorId: groupAdminId,
      scopePropertyId: null,
      accountId: member.id,
    });

    expect(deleted.status).toBe("DELETED");
    expect(deleted.email).toBe(`${address}#deleted-${member.id.slice(0, 8)}`);

    const [stored] = await db
      .select()
      .from(schema.accounts)
      .where(eq(schema.accounts.id, member.id));
    expect(stored?.status).toBe("DELETED");
    expect(stored?.deletedAt).not.toBeNull();

    const team = await listTeam(db, { groupId });
    expect(team.map((m) => m.id)).not.toContain(member.id);

    const events = await db
      .select()
      .from(schema.outbox)
      .where(eq(schema.outbox.aggregateId, member.id));
    const deletes = events.filter((event) => event.eventType === "account.deleted");
    expect(deletes).toHaveLength(1);
    expect(deletes[0]?.payload).toMatchObject({
      accountId: member.id,
      propertyId: propertyA,
      actorId: groupAdminId,
      previousEmail: address,
    });

    // The original email is free again — a re-hire must not hit the unique index.
    const rehired = await createTeamMember(db, {
      groupId,
      propertyId: propertyA,
      email: address,
      password: "staff-pass-2",
      displayName: "Rehired",
      role: "STAFF",
    });
    accountIds.push(rehired.id);
    expect(rehired.email).toBe(address);
    expect(rehired.status).toBe("ACTIVE");
  });

  it("cannot delete yourself", async () => {
    await expect(
      deleteTeamMember(db, {
        groupId,
        actorId: groupAdminId,
        scopePropertyId: null,
        accountId: groupAdminId,
      }),
    ).rejects.toBeInstanceOf(InvalidStateError);
  });

  it("never deletes GUEST or GROUP_ADMIN", async () => {
    for (const accountId of [guestId, groupAdminId]) {
      await expect(
        deleteTeamMember(db, {
          groupId,
          actorId: groupAdminId,
          scopePropertyId: null,
          accountId,
        }),
      ).rejects.toBeInstanceOf(InvalidStateError);
    }
  });

  it("keeps a property-scoped actor inside its property and off property admins", async () => {
    // STAFF at property B is outside the property A admin's scope.
    await expect(
      deleteTeamMember(db, {
        groupId,
        actorId: propertyAdminId,
        scopePropertyId: propertyA,
        accountId: staffBId,
      }),
    ).rejects.toBeInstanceOf(InvalidStateError);

    // A property-scoped actor may never delete another PROPERTY_ADMIN.
    const otherAdmin = await createTeamMember(db, {
      groupId,
      propertyId: propertyA,
      email: email("other-admin"),
      password: "admin-pass-1",
      displayName: "Other Property Admin",
      role: "PROPERTY_ADMIN",
    });
    accountIds.push(otherAdmin.id);
    await expect(
      deleteTeamMember(db, {
        groupId,
        actorId: propertyAdminId,
        scopePropertyId: propertyA,
        accountId: otherAdmin.id,
      }),
    ).rejects.toBeInstanceOf(InvalidStateError);

    // A group admin can still delete that property admin.
    const deleted = await deleteTeamMember(db, {
      groupId,
      actorId: groupAdminId,
      scopePropertyId: null,
      accountId: otherAdmin.id,
    });
    expect(deleted.status).toBe("DELETED");
  });

  it("rejects an account that is already deleted", async () => {
    const member = await createTeamMember(db, {
      groupId,
      propertyId: propertyA,
      email: email("delete-twice"),
      password: "staff-pass-1",
      displayName: "Delete Twice",
      role: "STAFF",
    });
    accountIds.push(member.id);

    const input = {
      groupId,
      actorId: groupAdminId,
      scopePropertyId: null,
      accountId: member.id,
    };
    await deleteTeamMember(db, input);
    await expect(deleteTeamMember(db, input)).rejects.toBeInstanceOf(InvalidStateError);
  });

  it("cannot target an account in another group", async () => {
    const outsider = await insertAccount({
      groupId: demoGroupId,
      email: email("delete-outsider"),
      displayName: "Delete Outsider",
      role: "STAFF",
    });

    await expect(
      deleteTeamMember(db, {
        groupId,
        actorId: groupAdminId,
        scopePropertyId: null,
        accountId: outsider.id,
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});
