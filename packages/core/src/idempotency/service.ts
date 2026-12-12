import { eq } from "drizzle-orm";

import type { DbOrTx } from "../outbox/write.js";
import { idempotencyKeys } from "../db/schema.js";

export type ClaimInput = {
  key: string;
  accountId: string | null;
  endpoint: string;
  requestHash: string;
};

export type ClaimResult = { replay: null } | { replay: unknown };

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "23505"
  );
}

/**
 * Claims a key by inserting it. A concurrent/duplicate claim returns the stored
 * response instead of executing the mutation twice.
 */
export async function claimIdempotency(exec: DbOrTx, input: ClaimInput): Promise<ClaimResult> {
  try {
    await exec.insert(idempotencyKeys).values({
      key: input.key,
      accountId: input.accountId,
      endpoint: input.endpoint,
      requestHash: input.requestHash,
    });
    return { replay: null };
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;

    const [existing] = await exec
      .select()
      .from(idempotencyKeys)
      .where(eq(idempotencyKeys.key, input.key));

    // Same key, different body: that is a client bug, not a retry.
    if (existing && existing.requestHash !== input.requestHash) {
      throw new Error("Idempotency key reused with a different request body", { cause: error });
    }
    return { replay: existing?.response ?? {} };
  }
}

export async function completeIdempotency(
  exec: DbOrTx,
  key: string,
  response: Record<string, unknown>,
): Promise<void> {
  await exec.update(idempotencyKeys).set({ response }).where(eq(idempotencyKeys.key, key));
}
