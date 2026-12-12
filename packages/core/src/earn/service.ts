import { and, eq } from "drizzle-orm";

import type { EarnCategory, Tier } from "@resort/contracts";

import type { DbOrTx } from "../outbox/write.js";
import {
  boostBands,
  earnRules,
  earnThresholds,
  propertyMetrics,
} from "../db/schema.js";
import { pickBoostBand, pickRule, pickThreshold, quoteEarn } from "../earn/quote.js";
import type { EarnQuote } from "../earn/quote.js";

export class EarnRuleMissingError extends Error {
  readonly code = "earn_rule_missing";
  constructor(propertyId: string, category: string) {
    super(`No active earn rule for ${category} at property ${propertyId}`);
    this.name = "EarnRuleMissingError";
  }
}

export type QuoteForPurchaseInput = {
  propertyId: string;
  category: EarnCategory;
  amountCents: number;
  tier: Tier;
  at?: Date;
};

/**
 * Resolves the active configuration inside the caller's transaction and runs
 * the pure quote. Booking uses this both for the preview and for the commit,
 * so the two can never drift.
 */
export async function quoteForPurchase(
  exec: DbOrTx,
  input: QuoteForPurchaseInput,
): Promise<EarnQuote & { occupancyPct: number | null }> {
  const at = input.at ?? new Date();

  const [metrics] = await exec
    .select()
    .from(propertyMetrics)
    .where(eq(propertyMetrics.propertyId, input.propertyId));

  const [rules, bands, thresholds] = await Promise.all([
    exec
      .select()
      .from(earnRules)
      .where(and(eq(earnRules.propertyId, input.propertyId), eq(earnRules.category, input.category))),
    exec.select().from(boostBands).where(eq(boostBands.propertyId, input.propertyId)),
    exec
      .select()
      .from(earnThresholds)
      .where(
        and(
          eq(earnThresholds.propertyId, input.propertyId),
          eq(earnThresholds.category, input.category),
        ),
      ),
  ]);

  const rule = pickRule(rules, input.category, at);
  if (!rule) throw new EarnRuleMissingError(input.propertyId, input.category);

  const band = metrics ? pickBoostBand(bands, metrics.occupancyPct, at) : null;
  const threshold = pickThreshold(thresholds, input.category, input.amountCents, at);

  const quote = quoteEarn({
    category: input.category,
    amountCents: input.amountCents,
    tier: input.tier,
    rule,
    band,
    threshold,
  });

  return { ...quote, occupancyPct: metrics?.occupancyPct ?? null };
}
