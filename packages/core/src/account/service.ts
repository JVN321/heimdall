import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";

import type { AccountRole, AuthenticatedAccount } from "../auth/types.js";
import { hashPassword, verifyPassword } from "../auth/password.js";
import type { Db } from "../outbox/write.js";
import { writeOutbox } from "../outbox/write.js";
import { accounts, loyaltyWallets, properties, resortGroups } from "../db/schema.js";
import { InvalidStateError, NotFoundError } from "../booking/service.js";

/** Status values the team surface exposes. Mirrors the `account_status` enum. */
export type AccountStatus = "ACTIVE" | "SUSPENDED" | "DELETED";

export type TeamMember = {
  id: string;
  email: string;
  displayName: string;
  role: AccountRole;
  propertyId: string | null;
  status: AccountStatus;
  createdAt: Date;
};

export type RegisterGuestInput = {
  email: string;
  password: string;
  displayName: string;
};

export type ListTeamInput = {
  groupId: string;
  /** When set, only accounts pinned to this property are returned. */
  scopePropertyId?: string | null;
};

export type CreateTeamMemberInput = {
  groupId: string;
  email: string;
  password: string;
  displayName: string;
  role: AccountRole;
  propertyId: string | null;
};

export type SetTeamMemberActiveInput = {
  groupId: string;
  actorId: string;
  accountId: string;
  active: boolean;
};

export type UpdateTeamMemberInput = {
  groupId: string;
  actorId: string;
  /** The actor's property scope: null for GROUP_ADMIN, own property for PROPERTY_ADMIN. */
  scopePropertyId: string | null;
  accountId: string;
  displayName?: string;
  role?: AccountRole;
  password?: string;
};

export type DeleteTeamMemberInput = {
  groupId: string;
  actorId: string;
  /** The actor's property scope: null for GROUP_ADMIN, own property for PROPERTY_ADMIN. */
  scopePropertyId: string | null;
  accountId: string;
};

export type ChangePasswordInput = {
  accountId: string;
  currentPassword: string;
  newPassword: string;
};

export type UpdateProfileInput = {
  accountId: string;
  displayName: string;
};

/** Who may be created or suspended through team management. GUEST/GROUP_ADMIN never are. */
const MANAGED_ROLES: AccountRole[] = ["STAFF", "PROPERTY_ADMIN"];

type NormalizedIdentity = {
  email: string;
  displayName: string;
  passwordHash: string;
};

function isUniqueViolation(error: unknown): boolean {
  // Drizzle wraps driver errors; postgres.js can nest one more cause level.
  let current: unknown = error;
  for (let depth = 0; depth < 5; depth += 1) {
    if (typeof current !== "object" || current === null) return false;
    if ("code" in current && (current as { code?: unknown }).code === "23505") return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

function normalizeEmail(email: string): string {
  const normalized = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw new InvalidStateError("Enter a valid email address");
  }
  return normalized;
}

function normalizeDisplayName(raw: string): string {
  const displayName = raw.trim();
  if (displayName.length < 2 || displayName.length > 80) {
    throw new InvalidStateError("Display name must be between 2 and 80 characters");
  }
  return displayName;
}

function assertPasswordLength(password: string): void {
  if (password.length < 8) {
    throw new InvalidStateError("Password must be at least 8 characters");
  }
}

/** Shared sign-up/team-member validation. Hashes only after every check passes. */
function normalizeIdentity(input: {
  email: string;
  password: string;
  displayName: string;
}): NormalizedIdentity {
  const email = normalizeEmail(input.email);
  assertPasswordLength(input.password);
  const displayName = normalizeDisplayName(input.displayName);
  return { email, displayName, passwordHash: hashPassword(input.password) };
}

function toTeamMember(row: typeof accounts.$inferSelect): TeamMember {
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    role: row.role,
    propertyId: row.propertyId,
    status: row.status,
    createdAt: row.createdAt,
  };
}

function toAuthenticatedAccount(row: typeof accounts.$inferSelect): AuthenticatedAccount {
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    role: row.role,
    propertyId: row.propertyId,
    groupId: row.groupId,
    cageMemberId: row.cageMemberId,
  };
}

/**
 * Public guest sign-up. Always GUEST in the demo group; the account, its empty
 * wallet and the account.created event land in one transaction so a member can
 * never exist without a wallet or without an announcement.
 */
export async function registerGuest(
  db: Db,
  input: RegisterGuestInput,
): Promise<AuthenticatedAccount> {
  const identity = normalizeIdentity(input);

  try {
    return await db.transaction(async (tx) => {
      const [group] = await tx
        .select({ id: resortGroups.id })
        .from(resortGroups)
        .orderBy(asc(resortGroups.createdAt))
        .limit(1);
      if (!group) throw new InvalidStateError("No resort group is configured");

      const [account] = await tx
        .insert(accounts)
        .values({
          groupId: group.id,
          email: identity.email,
          displayName: identity.displayName,
          passwordHash: identity.passwordHash,
          role: "GUEST",
          status: "ACTIVE",
        })
        .returning();
      if (!account) throw new Error("account insert returned nothing");

      await tx.insert(loyaltyWallets).values({
        accountId: account.id,
        points: 0,
        tierCredits: 0,
        tier: "SILVER",
      });

      await writeOutbox(tx, {
        aggregateType: "account",
        aggregateId: account.id,
        eventType: "account.created",
        payload: {
          accountId: account.id,
          email: account.email,
          displayName: account.displayName,
          role: account.role,
          propertyId: account.propertyId,
          groupId: account.groupId,
        },
      });

      return toAuthenticatedAccount(account);
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new InvalidStateError("An account with this email already exists");
    }
    throw error;
  }
}

/** Team roster: staff, property admins and group admins only — never guests. */
export async function listTeam(db: Db, input: ListTeamInput): Promise<TeamMember[]> {
  const filters = [
    eq(accounts.groupId, input.groupId),
    inArray(accounts.role, ["STAFF", "PROPERTY_ADMIN", "GROUP_ADMIN"]),
    ne(accounts.status, "DELETED"),
  ];
  if (input.scopePropertyId) filters.push(eq(accounts.propertyId, input.scopePropertyId));

  const rows = await db
    .select()
    .from(accounts)
    .where(and(...filters))
    .orderBy(sql`${accounts.createdAt} desc`);

  return rows.map(toTeamMember);
}

/**
 * Admin-created staff or property admin. Both roles are pinned to a property in
 * the actor's group; the caller (resolver) enforces who may do it.
 */
export async function createTeamMember(
  db: Db,
  input: CreateTeamMemberInput,
): Promise<TeamMember> {
  if (!MANAGED_ROLES.includes(input.role)) {
    throw new InvalidStateError("Only STAFF and PROPERTY_ADMIN accounts can be created");
  }
  if (!input.propertyId) {
    throw new InvalidStateError("A property is required for staff accounts");
  }
  const propertyId = input.propertyId;
  const identity = normalizeIdentity(input);

  try {
    return await db.transaction(async (tx) => {
      const [property] = await tx
        .select({ id: properties.id, groupId: properties.groupId })
        .from(properties)
        .where(eq(properties.id, propertyId));
      if (!property || property.groupId !== input.groupId) {
        throw new NotFoundError("Property");
      }

      const [account] = await tx
        .insert(accounts)
        .values({
          groupId: input.groupId,
          propertyId,
          email: identity.email,
          displayName: identity.displayName,
          passwordHash: identity.passwordHash,
          role: input.role,
          status: "ACTIVE",
        })
        .returning();
      if (!account) throw new Error("account insert returned nothing");

      await tx.insert(loyaltyWallets).values({
        accountId: account.id,
        points: 0,
        tierCredits: 0,
        tier: "SILVER",
      });

      await writeOutbox(tx, {
        aggregateType: "account",
        aggregateId: account.id,
        eventType: "account.created",
        payload: {
          accountId: account.id,
          email: account.email,
          displayName: account.displayName,
          role: account.role,
          propertyId: account.propertyId,
          groupId: account.groupId,
        },
      });

      return toTeamMember(account);
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new InvalidStateError("An account with this email already exists");
    }
    throw error;
  }
}

/**
 * Suspend or reactivate a staff member. Guards: same group, managed role only
 * (never GUEST/GROUP_ADMIN), and never the acting admin themselves.
 */
export async function setTeamMemberActive(
  db: Db,
  input: SetTeamMemberActiveInput,
): Promise<TeamMember> {
  return db.transaction(async (tx) => {
    const [target] = await tx
      .select()
      .from(accounts)
      .where(eq(accounts.id, input.accountId));
    if (!target || target.groupId !== input.groupId) throw new NotFoundError("Account");
    if (target.id === input.actorId) {
      throw new InvalidStateError("You cannot change your own account status");
    }
    if (!MANAGED_ROLES.includes(target.role)) {
      throw new InvalidStateError("Only staff and property admins can be suspended here");
    }
    if (target.status === "DELETED") {
      throw new InvalidStateError("A deleted account cannot be reactivated");
    }

    const status: AccountStatus = input.active ? "ACTIVE" : "SUSPENDED";
    const [updated] = await tx
      .update(accounts)
      .set({ status })
      .where(eq(accounts.id, target.id))
      .returning();
    if (!updated) throw new Error("account update returned nothing");

    await writeOutbox(tx, {
      aggregateType: "account",
      aggregateId: updated.id,
      eventType: "account.status_changed",
      payload: {
        accountId: updated.id,
        groupId: updated.groupId,
        propertyId: updated.propertyId,
        previousStatus: target.status,
        status: updated.status,
        actorId: input.actorId,
        active: input.active,
      },
    });

    return toTeamMember(updated);
  });
}

/**
 * Edit a staff or property admin: display name, role and/or password. The role
 * rules mirror creation — only STAFF/PROPERTY_ADMIN are managed, and a
 * property-scoped actor can never hand out PROPERTY_ADMIN. The resolver applies
 * the same policy before calling; this is the last line of defence.
 */
export async function updateTeamMember(
  db: Db,
  input: UpdateTeamMemberInput,
): Promise<TeamMember> {
  if (input.displayName === undefined && input.role === undefined && input.password === undefined) {
    throw new InvalidStateError("Nothing to update");
  }
  if (input.role !== undefined && !MANAGED_ROLES.includes(input.role)) {
    throw new InvalidStateError("Only STAFF and PROPERTY_ADMIN roles can be assigned");
  }
  if (input.scopePropertyId !== null && input.role !== undefined) {
    throw new InvalidStateError("Only a group admin can assign or change roles");
  }

  const displayName =
    input.displayName === undefined ? undefined : normalizeDisplayName(input.displayName);
  if (input.password !== undefined) assertPasswordLength(input.password);
  const passwordHash = input.password === undefined ? undefined : hashPassword(input.password);

  return db.transaction(async (tx) => {
    const [target] = await tx
      .select()
      .from(accounts)
      .where(eq(accounts.id, input.accountId));
    if (!target || target.groupId !== input.groupId) throw new NotFoundError("Account");
    if (!MANAGED_ROLES.includes(target.role)) {
      throw new InvalidStateError("Only staff and property admins can be edited here");
    }
    if (input.scopePropertyId !== null && target.propertyId !== input.scopePropertyId) {
      throw new InvalidStateError("This account is outside your property scope");
    }

    const changedFields: string[] = [];
    if (displayName !== undefined) changedFields.push("displayName");
    if (input.role !== undefined) changedFields.push("role");
    if (passwordHash !== undefined) changedFields.push("password");

    const [updated] = await tx
      .update(accounts)
      .set({
        ...(displayName === undefined ? {} : { displayName }),
        ...(input.role === undefined ? {} : { role: input.role }),
        ...(passwordHash === undefined ? {} : { passwordHash }),
      })
      .where(eq(accounts.id, target.id))
      .returning();
    if (!updated) throw new Error("account update returned nothing");

    await writeOutbox(tx, {
      aggregateType: "account",
      aggregateId: updated.id,
      eventType: "account.updated",
      payload: {
        accountId: updated.id,
        groupId: updated.groupId,
        propertyId: updated.propertyId,
        displayName: updated.displayName,
        role: updated.role,
        previousRole: target.role,
        passwordChanged: passwordHash !== undefined,
        changedFields,
        actorId: input.actorId,
      },
    });

    return toTeamMember(updated);
  });
}

/**
 * Soft-delete a staff or property admin. The row stays (history, wallets and
 * the event trail keep their FK targets) but the account can no longer sign in
 * or appear in the roster. The email is renamed with a `#deleted-` suffix so
 * the original address can be re-hired later without a unique-constraint
 * collision. Guards: never self, never GUEST/GROUP_ADMIN, and a
 * property-scoped actor may only delete STAFF inside their own property.
 */
export async function deleteTeamMember(
  db: Db,
  input: DeleteTeamMemberInput,
): Promise<TeamMember> {
  return db.transaction(async (tx) => {
    const [target] = await tx
      .select()
      .from(accounts)
      .where(eq(accounts.id, input.accountId))
      .for("update");
    if (!target || target.groupId !== input.groupId) throw new NotFoundError("Account");
    if (target.id === input.actorId) {
      throw new InvalidStateError("You cannot delete your own account");
    }
    if (!MANAGED_ROLES.includes(target.role)) {
      throw new InvalidStateError("Only staff and property admins can be deleted here");
    }
    if (input.scopePropertyId !== null) {
      if (target.role !== "STAFF") {
        throw new InvalidStateError("A property-scoped admin can only delete staff accounts");
      }
      if (target.propertyId !== input.scopePropertyId) {
        throw new InvalidStateError("This account is outside your property scope");
      }
    }
    if (target.status === "DELETED") {
      throw new InvalidStateError("Account is already deleted");
    }

    const email = `${target.email}#deleted-${target.id.slice(0, 8)}`;
    const [updated] = await tx
      .update(accounts)
      .set({ status: "DELETED", deletedAt: new Date(), email })
      .where(eq(accounts.id, target.id))
      .returning();
    if (!updated) throw new Error("account update returned nothing");

    await writeOutbox(tx, {
      aggregateType: "account",
      aggregateId: updated.id,
      eventType: "account.deleted",
      payload: {
        accountId: updated.id,
        groupId: updated.groupId,
        propertyId: updated.propertyId,
        actorId: input.actorId,
        previousEmail: target.email,
      },
    });

    return toTeamMember(updated);
  });
}

/**
 * Self-service password change. The current hash must verify before the new one
 * is written; the row update and `account.password_changed` commit together.
 */
export async function changePassword(db: Db, input: ChangePasswordInput): Promise<boolean> {
  assertPasswordLength(input.newPassword);

  return db.transaction(async (tx) => {
    const [account] = await tx
      .select()
      .from(accounts)
      .where(eq(accounts.id, input.accountId));
    if (!account) throw new NotFoundError("Account");
    if (!verifyPassword(input.currentPassword, account.passwordHash)) {
      throw new InvalidStateError("Current password is incorrect");
    }

    const passwordHash = hashPassword(input.newPassword);
    await tx.update(accounts).set({ passwordHash }).where(eq(accounts.id, account.id));

    await writeOutbox(tx, {
      aggregateType: "account",
      aggregateId: account.id,
      eventType: "account.password_changed",
      payload: {
        accountId: account.id,
        groupId: account.groupId,
        actorId: account.id,
      },
    });

    return true;
  });
}

/** A signed-in member edits their own display name. */
export async function updateProfile(
  db: Db,
  input: UpdateProfileInput,
): Promise<AuthenticatedAccount> {
  const displayName = normalizeDisplayName(input.displayName);

  return db.transaction(async (tx) => {
    const [account] = await tx
      .select()
      .from(accounts)
      .where(eq(accounts.id, input.accountId));
    if (!account) throw new NotFoundError("Account");

    const [updated] = await tx
      .update(accounts)
      .set({ displayName })
      .where(eq(accounts.id, account.id))
      .returning();
    if (!updated) throw new Error("account update returned nothing");

    await writeOutbox(tx, {
      aggregateType: "account",
      aggregateId: updated.id,
      eventType: "account.profile_updated",
      payload: {
        accountId: updated.id,
        groupId: updated.groupId,
        displayName: updated.displayName,
        actorId: updated.id,
      },
    });

    return toAuthenticatedAccount(updated);
  });
}
