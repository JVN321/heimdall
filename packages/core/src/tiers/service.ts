import { and, asc, eq, sql } from "drizzle-orm";

import type { TierConfig } from "@resort/contracts";
import { tierForTierCredits } from "@resort/contracts";

import { InvalidStateError, NotFoundError } from "../booking/service.js";
import { accounts, loyaltyTiers, loyaltyWallets } from "../db/schema.js";
import type { Db, DbOrTx } from "../outbox/write.js";
import { writeOutbox } from "../outbox/write.js";

/** A rung plus how many wallets currently hold it. */
export type LoyaltyTierWithCount = {
  id: string;
  name: string;
  minTierCredits: number;
  memberCount: number;
  createdAt: Date;
};

const MAX_TIER_NAME_LENGTH = 40;

/** Names are labels: trimmed, whitespace collapsed, uppercase (`Diamond` → `DIAMOND`). */
function normalizeTierName(name: string): string {
  const normalized = name.trim().replace(/\s+/g, " ").toUpperCase();
  if (normalized.length === 0) throw new InvalidStateError("Tier name is required");
  if (normalized.length > MAX_TIER_NAME_LENGTH) {
    throw new InvalidStateError(
      `Tier name must be ${MAX_TIER_NAME_LENGTH} characters or fewer`,
    );
  }
  return normalized;
}

function assertThreshold(minTierCredits: number): number {
  if (!Number.isInteger(minTierCredits) || minTierCredits < 0) {
    throw new InvalidStateError("minTierCredits must be a non-negative integer");
  }
  return minTierCredits;
}

/** The ladder as pure config, ascending — what `tierForTierCredits` expects. */
export async function tierConfigsForGroup(
  exec: DbOrTx,
  groupId: string,
): Promise<TierConfig[]> {
  return exec
    .select({ name: loyaltyTiers.name, minTierCredits: loyaltyTiers.minTierCredits })
    .from(loyaltyTiers)
    .where(eq(loyaltyTiers.groupId, groupId))
    .orderBy(asc(loyaltyTiers.minTierCredits));
}

/** Resolves the ladder that governs one account (wallet sync uses this). */
export async function tierConfigsForAccount(
  exec: DbOrTx,
  accountId: string,
): Promise<TierConfig[]> {
  const [account] = await exec
    .select({ groupId: accounts.groupId })
    .from(accounts)
    .where(eq(accounts.id, accountId));
  if (!account) return [];
  return tierConfigsForGroup(exec, account.groupId);
}

/**
 * Rewrites every wallet in the group to the highest rung at or below its tier
 * credits. One statement so a ladder edit cannot leave members half-migrated;
 * members below the lowest rung keep that rung.
 */
async function reclassifyWalletsTx(exec: DbOrTx, groupId: string): Promise<number> {
  const rows = await exec.execute(sql`
    with ladder as (
      select name, min_tier_credits from ${loyaltyTiers} where group_id = ${groupId}
    ),
    classified as (
      select w.account_id,
        coalesce(
          (
            select l.name from ladder l
            where l.min_tier_credits <= w.tier_credits
            order by l.min_tier_credits desc
            limit 1
          ),
          (select l.name from ladder l order by l.min_tier_credits asc limit 1)
        ) as tier
      from ${loyaltyWallets} w
      join ${accounts} a on a.id = w.account_id
      where a.group_id = ${groupId}
    )
    update ${loyaltyWallets} w
    set tier = c.tier,
        version = w.version + 1,
        updated_at = now()
    from classified c
    where c.account_id = w.account_id
      and c.tier is not null
      and c.tier <> w.tier
    returning w.account_id
  `);
  return rows.length;
}

/** Rung list with the live member count, ordered by threshold ascending. */
export async function listTiersWithCounts(
  exec: DbOrTx,
  groupId: string,
): Promise<LoyaltyTierWithCount[]> {
  const [tiers, counts] = await Promise.all([
    exec
      .select()
      .from(loyaltyTiers)
      .where(eq(loyaltyTiers.groupId, groupId))
      .orderBy(asc(loyaltyTiers.minTierCredits)),
    exec
      .select({ tier: loyaltyWallets.tier, count: sql<number>`count(*)::int` })
      .from(loyaltyWallets)
      .innerJoin(accounts, eq(accounts.id, loyaltyWallets.accountId))
      .where(and(eq(accounts.groupId, groupId), eq(accounts.role, "GUEST")))
      .groupBy(loyaltyWallets.tier),
  ]);

  const countByTier = new Map(counts.map((row) => [row.tier, row.count]));
  return tiers.map((tier) => ({
    id: tier.id,
    name: tier.name,
    minTierCredits: tier.minTierCredits,
    memberCount: countByTier.get(tier.name) ?? 0,
    createdAt: tier.createdAt,
  }));
}

async function countMembersWithTier(
  exec: DbOrTx,
  groupId: string,
  tierName: string,
): Promise<number> {
  const [row] = await exec
    .select({ count: sql<number>`count(*)::int` })
    .from(loyaltyWallets)
    .innerJoin(accounts, eq(accounts.id, loyaltyWallets.accountId))
    .where(
      and(
        eq(accounts.groupId, groupId),
        eq(accounts.role, "GUEST"),
        eq(loyaltyWallets.tier, tierName),
      ),
    );
  return row?.count ?? 0;
}

export type CreateTierInput = {
  groupId: string;
  name: string;
  minTierCredits: number;
};

export async function createTier(
  db: Db,
  input: CreateTierInput,
): Promise<LoyaltyTierWithCount> {
  const name = normalizeTierName(input.name);
  const minTierCredits = assertThreshold(input.minTierCredits);

  return db.transaction(async (tx) => {
    const existing = await tx
      .select({
        name: loyaltyTiers.name,
        minTierCredits: loyaltyTiers.minTierCredits,
      })
      .from(loyaltyTiers)
      .where(eq(loyaltyTiers.groupId, input.groupId));

    if (existing.some((tier) => tier.name === name)) {
      throw new InvalidStateError(`A tier named ${name} already exists in this group`);
    }
    if (existing.some((tier) => tier.minTierCredits === minTierCredits)) {
      throw new InvalidStateError(
        `A tier at ${minTierCredits.toLocaleString("en-IN")} tier credits already exists`,
      );
    }

    const [created] = await tx
      .insert(loyaltyTiers)
      .values({ groupId: input.groupId, name, minTierCredits })
      .returning();
    if (!created) throw new InvalidStateError("Tier insert returned nothing");

    const reclassified = await reclassifyWalletsTx(tx, input.groupId);

    await writeOutbox(tx, {
      aggregateType: "tier",
      aggregateId: input.groupId,
      eventType: "tier.config_updated",
      payload: {
        groupId: input.groupId,
        tierId: created.id,
        action: "created",
        name: created.name,
        minTierCredits: created.minTierCredits,
        reclassified,
      },
    });

    return {
      id: created.id,
      name: created.name,
      minTierCredits: created.minTierCredits,
      memberCount: await countMembersWithTier(tx, input.groupId, created.name),
      createdAt: created.createdAt,
    };
  });
}

export type UpdateTierInput = {
  groupId: string;
  tierId: string;
  name?: string;
  minTierCredits?: number;
};

export async function updateTier(
  db: Db,
  input: UpdateTierInput,
): Promise<LoyaltyTierWithCount> {
  const name = input.name === undefined ? undefined : normalizeTierName(input.name);
  const minTierCredits =
    input.minTierCredits === undefined ? undefined : assertThreshold(input.minTierCredits);

  return db.transaction(async (tx) => {
    const tiers = await tx
      .select()
      .from(loyaltyTiers)
      .where(eq(loyaltyTiers.groupId, input.groupId));

    const current = tiers.find((tier) => tier.id === input.tierId);
    if (!current) throw new NotFoundError("Tier");

    const nextName = name ?? current.name;
    const nextThreshold = minTierCredits ?? current.minTierCredits;

    // The ladder must always have a rung a brand-new member can hold; only
    // deleteTier enforced that before, so moving the zero rung could strand it.
    if (
      current.minTierCredits === 0 &&
      nextThreshold > 0 &&
      tiers.filter((tier) => tier.minTierCredits === 0).length <= 1
    ) {
      throw new InvalidStateError("Keep one starting tier at 0 credits");
    }

    if (nextName !== current.name) {
      if (tiers.some((tier) => tier.id !== current.id && tier.name === nextName)) {
        throw new InvalidStateError(`A tier named ${nextName} already exists in this group`);
      }
    }
    if (nextThreshold !== current.minTierCredits) {
      if (tiers.some((tier) => tier.id !== current.id && tier.minTierCredits === nextThreshold)) {
        throw new InvalidStateError(
          `A tier at ${nextThreshold.toLocaleString("en-IN")} tier credits already exists`,
        );
      }
    }

    const [updated] = await tx
      .update(loyaltyTiers)
      .set({ name: nextName, minTierCredits: nextThreshold })
      .where(eq(loyaltyTiers.id, current.id))
      .returning();
    if (!updated) throw new InvalidStateError("Tier update returned nothing");

    const reclassified = await reclassifyWalletsTx(tx, input.groupId);

    await writeOutbox(tx, {
      aggregateType: "tier",
      aggregateId: input.groupId,
      eventType: "tier.config_updated",
      payload: {
        groupId: input.groupId,
        tierId: updated.id,
        action: "updated",
        name: updated.name,
        minTierCredits: updated.minTierCredits,
        reclassified,
      },
    });

    return {
      id: updated.id,
      name: updated.name,
      minTierCredits: updated.minTierCredits,
      memberCount: await countMembersWithTier(tx, input.groupId, updated.name),
      createdAt: updated.createdAt,
    };
  });
}

export type DeleteTierInput = { groupId: string; tierId: string };

/**
 * Deleting a rung reclassifies the group. The last rung and the only zero-credit
 * rung are refused so every member always has a defined starting tier.
 */
export async function deleteTier(db: Db, input: DeleteTierInput): Promise<boolean> {
  return db.transaction(async (tx) => {
    const tiers = await tx
      .select()
      .from(loyaltyTiers)
      .where(eq(loyaltyTiers.groupId, input.groupId))
      .orderBy(asc(loyaltyTiers.minTierCredits));

    const target = tiers.find((tier) => tier.id === input.tierId);
    if (!target) throw new NotFoundError("Tier");
    if (tiers.length <= 1) {
      throw new InvalidStateError("The only tier in the ladder cannot be deleted");
    }
    if (
      target.minTierCredits === 0 &&
      tiers.filter((tier) => tier.minTierCredits === 0).length <= 1
    ) {
      throw new InvalidStateError("The zero-credit starting tier cannot be deleted");
    }

    await tx.delete(loyaltyTiers).where(eq(loyaltyTiers.id, target.id));

    const reclassified = await reclassifyWalletsTx(tx, input.groupId);

    await writeOutbox(tx, {
      aggregateType: "tier",
      aggregateId: input.groupId,
      eventType: "tier.config_updated",
      payload: {
        groupId: input.groupId,
        tierId: target.id,
        action: "deleted",
        name: target.name,
        minTierCredits: target.minTierCredits,
        reclassified,
      },
    });

    return true;
  });
}

/** Pure classification for callers that already hold the ladder (tests, previews). */
export function classifyTier(tierCredits: number, tiers: readonly TierConfig[]): string {
  return tierForTierCredits(tierCredits, tiers);
}
