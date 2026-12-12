import { and, asc, eq, inArray, isNull, ne, sql } from "drizzle-orm";

import type { EarnCategory, PropertyStatus } from "@resort/contracts";

import { InvalidStateError, NotFoundError } from "../booking/service.js";
import {
  boostBands,
  earnRules,
  earnThresholds,
  loyaltyLedger,
  properties,
  propertyMetrics,
  reservations,
  resortGroups,
} from "../db/schema.js";
import { pickBoostBand, pickRule } from "../earn/quote.js";
import type { DbOrTx } from "../outbox/write.js";
import { writeOutbox } from "../outbox/write.js";
import type { Db } from "../outbox/write.js";

/**
 * Multi-property management. Every write commits inside one Postgres
 * transaction and announces itself through the outbox so the UI, CDC and the
 * Mongo projector all see the same history.
 */

export type PropertyWithRates = {
  id: string;
  groupId: string;
  slug: string;
  name: string;
  timezone: string;
  currency: string;
  status: PropertyStatus;
  offerTitle: string | null;
  occupancyPct: number | null;
  /** Base non-gaming coins per $1 (ROOM/DINING rule). 100 bps = 1 coin per $1. */
  baseCoinsPerDollar: number;
  /** Active boost multiplier at the current occupancy. 1 = no boost. */
  boostMultiplier: number;
  /** baseCoinsPerDollar × boostMultiplier, rounded to 2 decimals. */
  effectiveCoinsPerDollar: number;
  createdAt: Date;
};

export type ListPropertiesOptions = {
  includeArchived?: boolean;
  groupId?: string;
};

export type CreatePropertyInput = {
  groupId: string;
  name: string;
  slug?: string;
  timezone?: string;
  currency?: string;
  occupancyPct?: number;
  baseCoinsPerDollar?: number;
};

export type UpdatePropertyInput = {
  groupId: string;
  propertyId: string;
  name?: string;
  timezone?: string;
  currency?: string;
  status?: PropertyStatus;
  occupancyPct?: number;
  offerTitle?: string | null;
};

export type DeletePropertyInput = {
  groupId: string;
  propertyId: string;
};

export type SetPropertyCoinsOfferInput = {
  groupId: string;
  propertyId: string;
  coinsPerDollar: number;
  /** Explicit promo boost. 1 = retire the promo band; >1 = up to 3x. GAMING never boosted. */
  boostMultiplier?: number;
  /** Marketing headline. Pass null to clear. */
  offerTitle?: string | null;
};

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const CURRENCY_PATTERN = /^[A-Z]{3}$/;
const PROPERTY_STATUSES: readonly PropertyStatus[] = ["ACTIVE", "PAUSED", "ARCHIVED"];

/** Categories a coins-per-dollar offer touches. GAMING/PROMO/COMP are excluded by design. */
const NON_GAMING_CATEGORIES: readonly EarnCategory[] = ["ROOM", "DINING", "SPA", "SHOW", "TABLE"];

/** Default low-occupancy ladder: <70% -> 1.5x, <50% -> 2x, <35% -> 3x. */
const DEFAULT_BOOST_BANDS = [
  { occupancyBelowPct: 70, multiplierBps: 15_000 },
  { occupancyBelowPct: 50, multiplierBps: 20_000 },
  { occupancyBelowPct: 35, multiplierBps: 30_000 },
] as const;

/** Occupancy far above any real reading so an explicit promo band always wins. */
const PROMO_BAND_OCCUPANCY = 101;

const DEFAULT_EARN_THRESHOLDS = [
  { min: 50_000, bonus: 250 },
  { min: 100_000, bonus: 750 },
  { min: 250_000, bonus: 2_000 },
] as const;

function normalizeName(raw: string): string {
  const name = raw.trim();
  if (name.length < 2 || name.length > 80) {
    throw new InvalidStateError("Property name must be between 2 and 80 characters");
  }
  return name;
}

function slugifyName(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug.length > 0 ? slug : "property";
}

function normalizeSlug(raw: string): string {
  const slug = raw.trim().toLowerCase();
  if (!SLUG_PATTERN.test(slug)) {
    throw new InvalidStateError("Slug must be lowercase kebab-case letters, digits and hyphens");
  }
  return slug;
}

function normalizeCurrency(raw: string): string {
  const currency = raw.trim().toUpperCase();
  if (!CURRENCY_PATTERN.test(currency)) {
    throw new InvalidStateError("Currency must be a 3-letter uppercase code");
  }
  return currency;
}

function normalizeOccupancyPct(value: number): number {
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new InvalidStateError("Occupancy must be between 0 and 100 percent");
  }
  return value;
}

function normalizeCoinsPerDollar(value: number): number {
  if (!Number.isFinite(value) || value < 0.5 || value > 20) {
    throw new InvalidStateError("Coins per rupee must be between 0.5 and 20");
  }
  return value;
}

function toRates(
  property: typeof properties.$inferSelect,
  occupancyPct: number | null,
  baseCoinsPerDollar: number,
  boostMultiplier: number,
): PropertyWithRates {
  return {
    id: property.id,
    groupId: property.groupId,
    slug: property.slug,
    name: property.name,
    timezone: property.timezone,
    currency: property.currency,
    status: property.status,
    offerTitle: property.offerTitle,
    occupancyPct,
    baseCoinsPerDollar,
    boostMultiplier,
    effectiveCoinsPerDollar: Number((baseCoinsPerDollar * boostMultiplier).toFixed(2)),
    createdAt: property.createdAt,
  };
}

/**
 * The active base rate for a property: the latest active ROOM rule, falling
 * back to DINING so a property that only prices dining still shows a rate.
 */
function baseRateFromRules(rules: readonly (typeof earnRules.$inferSelect)[], at: Date): number {
  const rule = pickRule(rules, "ROOM", at) ?? pickRule(rules, "DINING", at);
  return rule ? rule.baseRateBps / 100 : 0;
}

function boostFromBands(
  bands: readonly (typeof boostBands.$inferSelect)[],
  occupancyPct: number | null,
  at: Date,
): number {
  if (occupancyPct === null) return 1;
  const band = pickBoostBand(bands, occupancyPct, at);
  return band ? band.multiplierBps / 10_000 : 1;
}

/** Read one property with its live earn configuration. Works inside a tx too. */
export async function readPropertyWithRates(
  exec: DbOrTx,
  propertyId: string,
  at: Date = new Date(),
): Promise<PropertyWithRates | null> {
  const [property] = await exec
    .select()
    .from(properties)
    .where(eq(properties.id, propertyId));
  if (!property) return null;

  const [[metric], rules, bands] = await Promise.all([
    exec
      .select()
      .from(propertyMetrics)
      .where(eq(propertyMetrics.propertyId, propertyId)),
    exec.select().from(earnRules).where(eq(earnRules.propertyId, propertyId)),
    exec.select().from(boostBands).where(eq(boostBands.propertyId, propertyId)),
  ]);

  const occupancyPct = metric?.occupancyPct ?? null;
  return toRates(property, occupancyPct, baseRateFromRules(rules, at), boostFromBands(bands, occupancyPct, at));
}

/** All properties with rates, newest first. Archived hidden unless asked for. */
export async function listPropertiesWithRates(
  db: Db,
  options: ListPropertiesOptions = {},
): Promise<PropertyWithRates[]> {
  const at = new Date();
  const filters = [];
  if (options.groupId !== undefined) filters.push(eq(properties.groupId, options.groupId));
  if (!options.includeArchived) filters.push(ne(properties.status, "ARCHIVED"));

  const propertyRows = await db
    .select()
    .from(properties)
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(asc(properties.createdAt));
  if (propertyRows.length === 0) return [];

  const ids = propertyRows.map((p) => p.id);
  const [metrics, rules, bands] = await Promise.all([
    db.select().from(propertyMetrics).where(inArray(propertyMetrics.propertyId, ids)),
    db.select().from(earnRules).where(inArray(earnRules.propertyId, ids)),
    db.select().from(boostBands).where(inArray(boostBands.propertyId, ids)),
  ]);

  const metricsByProperty = new Map(metrics.map((m) => [m.propertyId, m]));
  const rulesByProperty = new Map<string, (typeof earnRules.$inferSelect)[]>();
  for (const rule of rules) {
    const list = rulesByProperty.get(rule.propertyId) ?? [];
    list.push(rule);
    rulesByProperty.set(rule.propertyId, list);
  }
  const bandsByProperty = new Map<string, (typeof boostBands.$inferSelect)[]>();
  for (const band of bands) {
    const list = bandsByProperty.get(band.propertyId) ?? [];
    list.push(band);
    bandsByProperty.set(band.propertyId, list);
  }

  return propertyRows.map((property) => {
    const occupancyPct = metricsByProperty.get(property.id)?.occupancyPct ?? null;
    const baseCoinsPerDollar = baseRateFromRules(rulesByProperty.get(property.id) ?? [], at);
    const boostMultiplier = boostFromBands(bandsByProperty.get(property.id) ?? [], occupancyPct, at);
    return toRates(property, occupancyPct, baseCoinsPerDollar, boostMultiplier);
  });
}

/**
 * Admin property creation. One transaction seeds metrics, all eight earn rules
 * (GAMING pinned at 1 pt/$1, PROMO/COMP at 0), the default occupancy boost
 * ladder and spend thresholds, and announces `property.created`.
 */
export async function createProperty(
  db: Db,
  input: CreatePropertyInput,
): Promise<PropertyWithRates> {
  const name = normalizeName(input.name);
  const slug = input.slug === undefined ? slugifyName(name) : normalizeSlug(input.slug);
  const timezone = (input.timezone ?? "UTC").trim() || "UTC";
  const currency = normalizeCurrency(input.currency ?? "INR");
  const occupancyPct = normalizeOccupancyPct(input.occupancyPct ?? 65);
  const baseCoinsPerDollar = normalizeCoinsPerDollar(input.baseCoinsPerDollar ?? 1);
  const baseRateBps = Math.round(baseCoinsPerDollar * 100);
  const secondaryRateBps = Math.max(50, Math.round(baseRateBps * 0.5));

  return db.transaction(async (tx) => {
    const [group] = await tx
      .select({ id: resortGroups.id })
      .from(resortGroups)
      .where(eq(resortGroups.id, input.groupId));
    if (!group) throw new NotFoundError("Group");

    const [existing] = await tx
      .select({ id: properties.id })
      .from(properties)
      .where(eq(properties.slug, slug));
    if (existing) throw new InvalidStateError("A property with this slug already exists");

    const [property] = await tx
      .insert(properties)
      .values({ groupId: input.groupId, slug, name, timezone, currency, status: "ACTIVE" })
      .returning();
    if (!property) throw new Error("property insert returned nothing");

    const validFrom = new Date();

    await tx.insert(propertyMetrics).values({
      propertyId: property.id,
      occupancyPct,
      source: "ADMIN",
      measuredAt: validFrom,
    });

    await tx.insert(earnRules).values(
      (
        [
          ["ROOM", baseRateBps],
          ["DINING", baseRateBps],
          ["SPA", baseRateBps],
          ["SHOW", secondaryRateBps],
          ["TABLE", secondaryRateBps],
          ["GAMING", 100],
          ["PROMO", 0],
          ["COMP", 0],
        ] as const
      ).map(([category, rateBps]) => ({
        propertyId: property.id,
        category,
        baseRateBps: rateBps,
        tierBonus: {},
        validFrom,
      })),
    );

    await tx.insert(boostBands).values(
      DEFAULT_BOOST_BANDS.map((band) => ({
        propertyId: property.id,
        occupancyBelowPct: band.occupancyBelowPct,
        multiplierBps: band.multiplierBps,
        validFrom,
      })),
    );

    await tx.insert(earnThresholds).values(
      (["ROOM", "DINING", "SPA"] as const).flatMap((category) =>
        DEFAULT_EARN_THRESHOLDS.map((threshold) => ({
          propertyId: property.id,
          category,
          minAmountCents: threshold.min,
          bonusPoints: threshold.bonus,
          validFrom,
        })),
      ),
    );

    await writeOutbox(tx, {
      aggregateType: "property",
      aggregateId: property.id,
      eventType: "property.created",
      payload: {
        propertyId: property.id,
        groupId: property.groupId,
        slug: property.slug,
        name: property.name,
        timezone: property.timezone,
        currency: property.currency,
        occupancyPct,
        baseCoinsPerDollar,
      },
    });

    const rates = await readPropertyWithRates(tx, property.id);
    if (!rates) throw new Error("property vanished during creation");
    return rates;
  });
}

/**
 * Edit property fields in place; occupancy changes also bump the metrics
 * version so CDC/cache invalidation tags the quote pipeline.
 */
export async function updateProperty(
  db: Db,
  input: UpdatePropertyInput,
): Promise<PropertyWithRates> {
  if (
    input.name === undefined &&
    input.timezone === undefined &&
    input.currency === undefined &&
    input.status === undefined &&
    input.occupancyPct === undefined &&
    input.offerTitle === undefined
  ) {
    throw new InvalidStateError("Nothing to update");
  }
  const name = input.name === undefined ? undefined : normalizeName(input.name);
  const timezone = input.timezone === undefined ? undefined : input.timezone.trim() || "UTC";
  const currency = input.currency === undefined ? undefined : normalizeCurrency(input.currency);
  if (input.status !== undefined && !PROPERTY_STATUSES.includes(input.status)) {
    throw new InvalidStateError("Unknown property status");
  }
  const occupancyPct =
    input.occupancyPct === undefined ? undefined : normalizeOccupancyPct(input.occupancyPct);

  return db.transaction(async (tx) => {
    const [property] = await tx
      .select()
      .from(properties)
      .where(eq(properties.id, input.propertyId))
      .for("update");
    if (!property || property.groupId !== input.groupId) throw new NotFoundError("Property");

    // Occupancy lives in `property_metrics`, so an occupancy-only patch must
    // not issue an empty `UPDATE properties SET` (Postgres rejects it).
    const hasPropertyFields =
      name !== undefined ||
      timezone !== undefined ||
      currency !== undefined ||
      input.status !== undefined ||
      input.offerTitle !== undefined;
    let updated = property;
    if (hasPropertyFields) {
      const [row] = await tx
        .update(properties)
        .set({
          ...(name === undefined ? {} : { name }),
          ...(timezone === undefined ? {} : { timezone }),
          ...(currency === undefined ? {} : { currency }),
          ...(input.status === undefined ? {} : { status: input.status }),
          ...(input.offerTitle === undefined ? {} : { offerTitle: input.offerTitle }),
        })
        .where(eq(properties.id, property.id))
        .returning();
      if (!row) throw new Error("property update returned nothing");
      updated = row;
    }

    if (occupancyPct !== undefined) {
      await tx
        .update(propertyMetrics)
        .set({
          occupancyPct,
          source: "ADMIN",
          measuredAt: new Date(),
          version: sql`${propertyMetrics.version} + 1`,
        })
        .where(eq(propertyMetrics.propertyId, property.id));
    }

    await writeOutbox(tx, {
      aggregateType: "property",
      aggregateId: updated.id,
      eventType: "property.updated",
      payload: {
        propertyId: updated.id,
        groupId: updated.groupId,
        slug: updated.slug,
        name: updated.name,
        timezone: updated.timezone,
        currency: updated.currency,
        status: updated.status,
        offerTitle: updated.offerTitle,
        ...(occupancyPct === undefined ? {} : { occupancyPct }),
        previous: {
          name: property.name,
          timezone: property.timezone,
          currency: property.currency,
          status: property.status,
          offerTitle: property.offerTitle,
        },
      },
    });

    const rates = await readPropertyWithRates(tx, property.id);
    if (!rates) throw new Error("property vanished during update");
    return rates;
  });
}

/**
 * Hard delete. Any historical reservation or ledger row makes the property
 * immutable — archive it instead. Otherwise the row goes and cascades take the
 * metrics, shows, rules and bands with it.
 */
export async function deleteProperty(db: Db, input: DeletePropertyInput): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [property] = await tx
      .select()
      .from(properties)
      .where(eq(properties.id, input.propertyId))
      .for("update");
    if (!property || property.groupId !== input.groupId) throw new NotFoundError("Property");

    const [booking] = await tx
      .select({ id: reservations.id })
      .from(reservations)
      .where(eq(reservations.propertyId, property.id))
      .limit(1);
    if (booking) {
      throw new InvalidStateError(
        "Property has historical reservations or ledger entries — archive it instead",
      );
    }

    const [ledger] = await tx
      .select({ id: loyaltyLedger.id })
      .from(loyaltyLedger)
      .where(eq(loyaltyLedger.propertyId, property.id))
      .limit(1);
    if (ledger) {
      throw new InvalidStateError(
        "Property has historical reservations or ledger entries — archive it instead",
      );
    }

    await tx.delete(properties).where(eq(properties.id, property.id));

    await writeOutbox(tx, {
      aggregateType: "property",
      aggregateId: property.id,
      eventType: "property.deleted",
      payload: {
        propertyId: property.id,
        groupId: property.groupId,
        slug: property.slug,
        name: property.name,
      },
    });

    return true;
  });
}

/**
 * Set the group-wide coins-per-dollar offer. All five non-gaming categories
 * move to the same rate so every booking and quote is predictable; the promo
 * boost band (or its retirement at 1x) is the only boost-band change, and
 * GAMING is never touched.
 */
export async function setPropertyCoinsOffer(
  db: Db,
  input: SetPropertyCoinsOfferInput,
): Promise<PropertyWithRates> {
  const coinsPerDollar = normalizeCoinsPerDollar(input.coinsPerDollar);
  let boostMultiplier: number | undefined;
  if (input.boostMultiplier !== undefined) {
    if (!Number.isFinite(input.boostMultiplier) || input.boostMultiplier < 1 || input.boostMultiplier > 3) {
      throw new InvalidStateError("Boost multiplier must be between 1 and 3");
    }
    boostMultiplier = input.boostMultiplier;
  }
  const baseRateBps = Math.round(coinsPerDollar * 100);

  return db.transaction(async (tx) => {
    const [property] = await tx
      .select()
      .from(properties)
      .where(eq(properties.id, input.propertyId))
      .for("update");
    if (!property || property.groupId !== input.groupId) throw new NotFoundError("Property");

    const now = new Date();
    const previousOfferTitle = property.offerTitle;

    // Uniform non-gaming rate on the latest rule row per category.
    for (const category of NON_GAMING_CATEGORIES) {
      const [latest] = await tx
        .select()
        .from(earnRules)
        .where(and(eq(earnRules.propertyId, property.id), eq(earnRules.category, category)))
        .orderBy(sql`${earnRules.validFrom} desc`)
        .limit(1);
      if (latest) {
        await tx
          .update(earnRules)
          .set({ baseRateBps })
          .where(eq(earnRules.id, latest.id));
      } else {
        await tx.insert(earnRules).values({
          propertyId: property.id,
          category,
          baseRateBps,
          tierBonus: {},
          validFrom: now,
        });
      }
    }

    if (boostMultiplier !== undefined) {
      if (boostMultiplier > 1) {
        // The explicit offer is the only boost: retire every active band, then
        // upsert the promo band far above any occupancy so it always wins.
        await tx
          .update(boostBands)
          .set({ validTo: now })
          .where(and(eq(boostBands.propertyId, property.id), isNull(boostBands.validTo)));
        await tx
          .insert(boostBands)
          .values({
            propertyId: property.id,
            occupancyBelowPct: PROMO_BAND_OCCUPANCY,
            multiplierBps: Math.round(boostMultiplier * 10_000),
            validFrom: now,
          })
          .onConflictDoUpdate({
            target: [boostBands.propertyId, boostBands.occupancyBelowPct],
            set: {
              multiplierBps: Math.round(boostMultiplier * 10_000),
              validFrom: now,
              validTo: null,
            },
          });
      } else {
        // 1x: retire the promo band and restore occupancy-based boosts.
        await tx
          .update(boostBands)
          .set({ validTo: now })
          .where(
            and(
              eq(boostBands.propertyId, property.id),
              eq(boostBands.occupancyBelowPct, PROMO_BAND_OCCUPANCY),
              isNull(boostBands.validTo),
            ),
          );
        await tx
          .update(boostBands)
          .set({ validTo: null })
          .where(
            and(
              eq(boostBands.propertyId, property.id),
              ne(boostBands.occupancyBelowPct, PROMO_BAND_OCCUPANCY),
            ),
          );
      }
    }

    if (input.offerTitle !== undefined) {
      await tx
        .update(properties)
        .set({ offerTitle: input.offerTitle })
        .where(eq(properties.id, property.id));
    }

    // Bump the cache/CDC tag so quotes pick the new rate everywhere.
    await tx
      .update(propertyMetrics)
      .set({ version: sql`${propertyMetrics.version} + 1`, measuredAt: now })
      .where(eq(propertyMetrics.propertyId, property.id));

    await writeOutbox(tx, {
      aggregateType: "property",
      aggregateId: property.id,
      eventType: "property.offer_updated",
      payload: {
        propertyId: property.id,
        groupId: property.groupId,
        slug: property.slug,
        coinsPerDollar,
        baseRateBps,
        boostMultiplier: boostMultiplier ?? null,
        offerTitle: input.offerTitle === undefined ? previousOfferTitle : input.offerTitle,
        previous: { offerTitle: previousOfferTitle },
      },
    });

    const rates = await readPropertyWithRates(tx, property.id);
    if (!rates) throw new Error("property vanished during offer update");
    return rates;
  });
}
