import { eq } from "drizzle-orm";

import type { Db } from "../outbox/write.js";
import { accounts } from "../db/schema.js";
import { verifyPassword } from "./password.js";
import type { AuthenticatedAccount } from "./types.js";

/**
 * Email + password login for the prototype. Passkeys (WebAuthn) are the
 * production path and are stored in `passkeys`; this keeps local demos simple.
 */
export async function authenticate(
  db: Db,
  email: string,
  password: string,
): Promise<AuthenticatedAccount | null> {
  const [account] = await db.select().from(accounts).where(eq(accounts.email, email.toLowerCase()));
  if (!account || account.status !== "ACTIVE") return null;
  if (!verifyPassword(password, account.passwordHash)) return null;

  return {
    id: account.id,
    email: account.email,
    displayName: account.displayName,
    role: account.role,
    propertyId: account.propertyId,
    groupId: account.groupId,
    cageMemberId: account.cageMemberId,
  };
}

export async function findAccount(db: Db, accountId: string): Promise<AuthenticatedAccount | null> {
  const [account] = await db.select().from(accounts).where(eq(accounts.id, accountId));
  if (!account || account.status !== "ACTIVE") return null;
  return {
    id: account.id,
    email: account.email,
    displayName: account.displayName,
    role: account.role,
    propertyId: account.propertyId,
    groupId: account.groupId,
    cageMemberId: account.cageMemberId,
  };
}
