import { randomUUID } from "node:crypto";

import { createDb, hashPassword, schema } from "@resort/core";

/**
 * Deterministic demo data. Runs after `pnpm db:reset`, so it may assume an empty schema.
 * Three Indian properties at different occupancy: Palm Cove Goa 32% (3x boost),
 * Godavari Grand Hyderabad 55% (2x), Himalayan Crest Manali 78% (no boost). A Gold
 * guest, a Silver VIP guest with a realistic booking history, one group admin, one
 * property staff and one property admin per property.
 *
 * Property slugs (`marina-bay`, `riverbend`, `summit`) are internal identifiers kept
 * stable for existing queries and guards; the user-facing names, timezones and
 * currencies are Indian. Every `amountCents` value is paise: ₹1 = 100.
 */
const { sql, db } = createDb();
const now = Date.now();
const day = 86_400_000;

try {
  const [group] = await db
    .insert(schema.resortGroups)
    .values({ name: "Aurelia Resorts" })
    .returning();
  if (!group) throw new Error("group insert returned nothing");

  // The default ladder; the 0003 backfill seeds the same rows for existing groups.
  await db.insert(schema.loyaltyTiers).values([
    { groupId: group.id, name: "SILVER", minTierCredits: 0 },
    { groupId: group.id, name: "GOLD", minTierCredits: 25_000 },
    { groupId: group.id, name: "PLATINUM", minTierCredits: 75_000 },
    { groupId: group.id, name: "CHAIRMAN", minTierCredits: 200_000 },
  ]);

  const properties = await db
    .insert(schema.properties)
    .values([
      {
        groupId: group.id,
        slug: "marina-bay",
        name: "Palm Cove Goa",
        timezone: "Asia/Kolkata",
        currency: "INR",
      },
      {
        groupId: group.id,
        slug: "riverbend",
        name: "Godavari Grand Hyderabad",
        timezone: "Asia/Kolkata",
        currency: "INR",
      },
      {
        groupId: group.id,
        slug: "summit",
        name: "Himalayan Crest Manali",
        timezone: "Asia/Kolkata",
        currency: "INR",
      },
    ])
    .returning();
  const bySlug = new Map(properties.map((p) => [p.slug, p]));
  const marina = bySlug.get("marina-bay");
  const riverbend = bySlug.get("riverbend");
  const summit = bySlug.get("summit");
  if (!marina || !riverbend || !summit) throw new Error("property seed incomplete");

  await db.insert(schema.propertyMetrics).values([
    { propertyId: marina.id, occupancyPct: 32, source: "PMS" },
    { propertyId: riverbend.id, occupancyPct: 55, source: "PMS" },
    { propertyId: summit.id, occupancyPct: 78, source: "PMS" },
  ]);

  const validFrom = new Date("2026-01-01T00:00:00Z");
  const tierBonus = { GOLD: 25, PLATINUM: 50, CHAIRMAN: 100 };
  const ratePlan = [
    { category: "ROOM" as const, baseRateBps: 100 },
    { category: "DINING" as const, baseRateBps: 100 },
    { category: "SPA" as const, baseRateBps: 100 },
    { category: "SHOW" as const, baseRateBps: 50 },
    { category: "TABLE" as const, baseRateBps: 50 },
    { category: "GAMING" as const, baseRateBps: 100 },
    { category: "PROMO" as const, baseRateBps: 0 },
    { category: "COMP" as const, baseRateBps: 0 },
  ];

  await db.insert(schema.earnRules).values(
    properties.flatMap((property) =>
      ratePlan.map((rate) => ({
        propertyId: property.id,
        category: rate.category,
        baseRateBps: rate.baseRateBps,
        tierBonus,
        validFrom,
      })),
    ),
  );

  await db.insert(schema.boostBands).values([
    { propertyId: marina.id, occupancyBelowPct: 70, multiplierBps: 15_000, dailyCapPoints: 500_000, validFrom },
    { propertyId: marina.id, occupancyBelowPct: 50, multiplierBps: 20_000, dailyCapPoints: 500_000, validFrom },
    { propertyId: marina.id, occupancyBelowPct: 35, multiplierBps: 30_000, dailyCapPoints: 500_000, validFrom },
    { propertyId: riverbend.id, occupancyBelowPct: 70, multiplierBps: 15_000, dailyCapPoints: 250_000, validFrom },
    { propertyId: riverbend.id, occupancyBelowPct: 50, multiplierBps: 20_000, dailyCapPoints: 250_000, validFrom },
    { propertyId: summit.id, occupancyBelowPct: 70, multiplierBps: 15_000, dailyCapPoints: 100_000, validFrom },
  ]);

  await db.insert(schema.earnThresholds).values(
    properties.flatMap((property) =>
      ["ROOM", "DINING", "SPA"].flatMap((category) =>
        [
          { min: 50_000, bonus: 250 },
          { min: 100_000, bonus: 750 },
          { min: 250_000, bonus: 2_000 },
        ].map((t) => ({
          propertyId: property.id,
          category: category as "ROOM" | "DINING" | "SPA",
          minAmountCents: t.min,
          bonusPoints: t.bonus,
          validFrom,
        })),
      ),
    ),
  );

  const passwordHash = hashPassword("demo1234");
  const accounts = await db
    .insert(schema.accounts)
    .values([
      {
        groupId: group.id,
        email: "guest@demo.resort",
        displayName: "Aarav Sharma",
        passwordHash,
        role: "GUEST" as const,
        cageMemberId: "CAGE-DEMO-0001",
      },
      {
        groupId: group.id,
        email: "vip@demo.resort",
        displayName: "Meera Iyer",
        passwordHash,
        role: "GUEST" as const,
        cageMemberId: "CAGE-DEMO-0002",
      },
      {
        groupId: group.id,
        email: "admin@demo.resort",
        displayName: "Group Admin",
        passwordHash,
        role: "GROUP_ADMIN" as const,
      },
      {
        groupId: group.id,
        propertyId: marina.id,
        email: "staff@demo.resort",
        displayName: "Palm Cove Front Desk",
        passwordHash,
        role: "STAFF" as const,
      },
      {
        groupId: group.id,
        propertyId: marina.id,
        email: "padmin@demo.resort",
        displayName: "Palm Cove Property Admin",
        passwordHash,
        role: "PROPERTY_ADMIN" as const,
      },
      {
        groupId: group.id,
        propertyId: riverbend.id,
        email: "staff.riverbend@demo.resort",
        displayName: "Godavari Front Desk",
        passwordHash,
        role: "STAFF" as const,
      },
      {
        groupId: group.id,
        propertyId: riverbend.id,
        email: "padmin.riverbend@demo.resort",
        displayName: "Godavari Property Admin",
        passwordHash,
        role: "PROPERTY_ADMIN" as const,
      },
      {
        groupId: group.id,
        propertyId: summit.id,
        email: "staff.summit@demo.resort",
        displayName: "Himalayan Front Desk",
        passwordHash,
        role: "STAFF" as const,
      },
      {
        groupId: group.id,
        propertyId: summit.id,
        email: "padmin.summit@demo.resort",
        displayName: "Himalayan Property Admin",
        passwordHash,
        role: "PROPERTY_ADMIN" as const,
      },
    ])
    .returning();
  const guest = accounts.find((a) => a.email === "guest@demo.resort");
  const vip = accounts.find((a) => a.email === "vip@demo.resort");
  const staff = accounts.find((a) => a.email === "staff@demo.resort");
  if (!guest || !vip || !staff) throw new Error("guest seed incomplete");

  await db.insert(schema.loyaltyWallets).values(
    accounts.map((account) =>
      account.id === guest.id
        ? {
            accountId: account.id,
            points: 12_400,
            tierCredits: 62_000,
            tier: "GOLD" as const,
            cashBalanceCents: 500_000,
          }
        : account.id === vip.id
          ? {
              accountId: account.id,
              points: 4_145,
              tierCredits: 20_725,
              tier: "SILVER" as const,
              cashBalanceCents: 250_000,
            }
          : { accountId: account.id, points: 0, tierCredits: 0 },
    ),
  );

  // Opening stored value: ₹5,000 for the Gold guest, ₹2,500 for the VIP. The
  // matching CREDIT rows are the same shape a real top-up writes.
  await db.insert(schema.walletCashEntries).values([
    {
      accountId: guest.id,
      entryType: "CREDIT" as const,
      amountCents: 500_000,
      reason: "Opening stored-value balance",
      refType: "seed",
      refId: "seed-cash-guest",
      idempotencyKey: "seed:cash:guest",
    },
    {
      accountId: vip.id,
      entryType: "CREDIT" as const,
      amountCents: 250_000,
      reason: "Opening stored-value balance",
      refType: "seed",
      refId: "seed-cash-vip",
      idempotencyKey: "seed:cash:vip",
    },
  ]);

  // Ledger must sum to the wallet: 10,000 + 2,400 points, 50,000 + 12,000 credits.
  // The vip rows mirror the seeded check-ins so points issued per property are
  // realistic: Palm Cove 1,605 + gaming, Godavari 450, Himalayan 90.
  await db.insert(schema.loyaltyLedger).values([
    {
      accountId: guest.id,
      propertyId: marina.id,
      entryType: "CREDIT" as const,
      source: "GAMING" as const,
      points: 10_000,
      tierCredits: 50_000,
      multiplierBps: 10_000,
      refType: "seed",
      refId: "seed-gaming-1",
      idempotencyKey: "seed:gaming:1",
    },
    {
      accountId: guest.id,
      propertyId: marina.id,
      entryType: "CREDIT" as const,
      source: "ROOM" as const,
      points: 2_400,
      tierCredits: 12_000,
      multiplierBps: 10_000,
      moneyCents: 240_000,
      refType: "seed",
      refId: "seed-room-1",
      idempotencyKey: "seed:room:1",
    },
    {
      accountId: vip.id,
      propertyId: marina.id,
      entryType: "CREDIT" as const,
      source: "GAMING" as const,
      points: 2_000,
      tierCredits: 10_000,
      multiplierBps: 10_000,
      refType: "seed",
      refId: "seed-vip-gaming-1",
      idempotencyKey: "seed:vip:gaming:1",
    },
    {
      accountId: vip.id,
      propertyId: marina.id,
      entryType: "CREDIT" as const,
      source: "SHOW" as const,
      points: 1_080,
      tierCredits: 5_400,
      multiplierBps: 30_000,
      moneyCents: 72_000,
      refType: "seed",
      refId: "seed-vip-show-1",
      idempotencyKey: "seed:vip:show:1",
    },
    {
      accountId: vip.id,
      propertyId: marina.id,
      entryType: "CREDIT" as const,
      source: "SHOW" as const,
      points: 525,
      tierCredits: 2_625,
      multiplierBps: 30_000,
      moneyCents: 35_000,
      refType: "seed",
      refId: "seed-vip-cabana-1",
      idempotencyKey: "seed:vip:cabana:1",
    },
    {
      accountId: vip.id,
      propertyId: riverbend.id,
      entryType: "CREDIT" as const,
      source: "DINING" as const,
      points: 450,
      tierCredits: 2_250,
      multiplierBps: 15_000,
      moneyCents: 30_000,
      refType: "seed",
      refId: "seed-vip-dining-1",
      idempotencyKey: "seed:vip:dining:1",
    },
    {
      accountId: vip.id,
      propertyId: summit.id,
      entryType: "CREDIT" as const,
      source: "SHOW" as const,
      points: 90,
      tierCredits: 450,
      multiplierBps: 10_000,
      moneyCents: 18_000,
      refType: "seed",
      refId: "seed-vip-show-2",
      idempotencyKey: "seed:vip:show:2",
    },
  ]);

  const shows = await db
    .insert(schema.shows)
    .values([
      {
        propertyId: marina.id,
        slug: "neon-tide",
        title: "Sunset Ragas",
        kind: "SHOW" as const,
        startsAt: new Date(now + 2 * day),
        capacity: 400,
        remaining: 37,
        priceCents: 12_000,
      },
      {
        propertyId: marina.id,
        slug: "harbor-table",
        title: "Spice Route — Chef's Counter",
        kind: "DINING" as const,
        startsAt: new Date(now + 1 * day),
        capacity: 24,
        remaining: 4,
        priceCents: 22_000,
      },
      {
        propertyId: marina.id,
        slug: "skyline-cabana",
        title: "Poolside Cabana",
        kind: "CABANA" as const,
        startsAt: new Date(now + 3 * day),
        capacity: 12,
        remaining: 2,
        priceCents: 35_000,
      },
      {
        propertyId: riverbend.id,
        slug: "river-jazz",
        title: "River Ragas Sessions",
        kind: "SHOW" as const,
        startsAt: new Date(now + 2 * day),
        capacity: 220,
        remaining: 88,
        priceCents: 8_500,
      },
      {
        propertyId: riverbend.id,
        slug: "smokehouse",
        title: "Tandoor House Supper Club",
        kind: "DINING" as const,
        startsAt: new Date(now + 1 * day),
        capacity: 40,
        remaining: 12,
        priceCents: 15_000,
      },
      {
        propertyId: summit.id,
        slug: "altitude-lounge",
        title: "Sky Lounge",
        kind: "TABLE" as const,
        startsAt: new Date(now + 1 * day),
        capacity: 16,
        remaining: 9,
        priceCents: 10_000,
      },
      {
        propertyId: summit.id,
        slug: "starlight-deck",
        title: "Starlight Terrace",
        kind: "CABANA" as const,
        startsAt: new Date(now + 4 * day),
        capacity: 20,
        remaining: 14,
        priceCents: 18_000,
      },
    ])
    .returning();
  const showBySlug = new Map(shows.map((s) => [s.slug, s]));
  const neonTide = showBySlug.get("neon-tide");
  const harborTable = showBySlug.get("harbor-table");
  const skylineCabana = showBySlug.get("skyline-cabana");
  const riverJazz = showBySlug.get("river-jazz");
  const smokehouse = showBySlug.get("smokehouse");
  const starlightDeck = showBySlug.get("starlight-deck");
  if (!neonTide || !harborTable || !skylineCabana || !riverJazz || !smokehouse || !starlightDeck) {
    throw new Error("show seed incomplete");
  }

  // Realistic booking history under the second guest: Palm Cove healthy
  // (₹1,510 gross), Godavari moderate (₹640), Himalayan low (₹180) so the group
  // dashboard flags Himalayan Crest for a coins-per-rupee boost.
  await db.insert(schema.reservations).values([
    {
      accountId: vip.id,
      propertyId: marina.id,
      showId: neonTide.id,
      status: "CHECKED_IN" as const,
      seats: 6,
      amountCents: 72_000,
      earnMultiplierBps: 30_000,
      pointsQuoted: 1_080,
      pointsEarned: 1_080,
      checkedInAt: new Date(now - 1 * day),
      createdAt: new Date(now - 3 * day),
    },
    {
      accountId: vip.id,
      propertyId: marina.id,
      showId: harborTable.id,
      status: "CONFIRMED" as const,
      seats: 2,
      amountCents: 44_000,
      earnMultiplierBps: 30_000,
      pointsQuoted: 1_320,
      createdAt: new Date(now - 2 * day),
    },
    {
      accountId: vip.id,
      propertyId: marina.id,
      showId: skylineCabana.id,
      status: "CHECKED_IN" as const,
      seats: 1,
      amountCents: 35_000,
      earnMultiplierBps: 30_000,
      pointsQuoted: 525,
      pointsEarned: 525,
      checkedInAt: new Date(now - 2 * day),
      createdAt: new Date(now - 4 * day),
    },
    {
      accountId: vip.id,
      propertyId: riverbend.id,
      showId: riverJazz.id,
      status: "CONFIRMED" as const,
      seats: 4,
      amountCents: 34_000,
      earnMultiplierBps: 15_000,
      pointsQuoted: 255,
      createdAt: new Date(now - 1 * day),
    },
    {
      accountId: vip.id,
      propertyId: riverbend.id,
      showId: smokehouse.id,
      status: "CHECKED_IN" as const,
      seats: 2,
      amountCents: 30_000,
      earnMultiplierBps: 15_000,
      pointsQuoted: 450,
      pointsEarned: 450,
      checkedInAt: new Date(now - 1 * day),
      createdAt: new Date(now - 2 * day),
    },
    {
      accountId: vip.id,
      propertyId: summit.id,
      showId: starlightDeck.id,
      status: "CHECKED_IN" as const,
      seats: 1,
      amountCents: 18_000,
      earnMultiplierBps: 10_000,
      pointsQuoted: 90,
      pointsEarned: 90,
      checkedInAt: new Date(now - 2 * day),
      createdAt: new Date(now - 3 * day),
    },
  ]);

  await db.insert(schema.perks).values([
    {
      propertyId: null,
      name: "Spa Day Pass",
      description: "Full-day access to the thermal suite and pool.",
      category: "SPA" as const,
      pointCost: 5_000,
    },
    {
      propertyId: null,
      name: "Dining Credit",
      description: "Redeemable at any resort restaurant.",
      category: "DINING" as const,
      pointCost: 3_000,
    },
    {
      propertyId: marina.id,
      name: "Sunset Ragas Premium Pair",
      description: "Two premium seats for Sunset Ragas.",
      category: "SHOW" as const,
      pointCost: 8_000,
    },
  ]);

  await db.insert(schema.playLimits).values({
    accountId: guest.id,
    dailyCapCents: 50_000,
    spentTodayCents: 18_500,
    sessionLimitMinutes: 90,
    locked: false,
  });

  // A representative audit trail so the property/group Logs screens are not
  // empty on a pristine demo. Every row carries propertyId/groupId so the
  // property-scoped query stays honest.
  const admin = accounts.find((account) => account.role === "GROUP_ADMIN");
  const actorId = admin?.id ?? guest.id;
  const event = (
    minutesAgo: number,
    aggregateType: "account" | "wallet" | "reservation" | "limit" | "property" | "show",
    eventType: string,
    aggregateId: string,
    propertyId: string | null,
    payload: Record<string, unknown>,
  ) => {
    const id = randomUUID();
    return {
      id,
      aggregateType,
      aggregateId,
      eventType,
      payload: {
        eventId: id,
        groupId: group.id,
        propertyId,
        actorId,
        eventType,
        occurredAt: new Date(now - minutesAgo * 60_000).toISOString(),
        ...payload,
      },
      createdAt: new Date(now - minutesAgo * 60_000),
    };
  };
  await db.insert(schema.outbox).values([
    event(8, "property", "property.updated", marina.id, marina.id, {
      displayName: "Group Admin",
      title: "Palm Cove Goa",
      occupancyPct: 32,
    }),
    event(26, "show", "show.created", marina.id, marina.id, {
      displayName: "Palm Cove Property Admin",
      title: "Sunset Ragas",
    }),
    event(54, "reservation", "reservation.created", vip.id, riverbend.id, {
      displayName: "Meera Iyer",
      title: "River Ragas Sessions",
      seats: 2,
    }),
    event(96, "reservation", "reservation.checked_in", vip.id, marina.id, {
      displayName: "Meera Iyer",
      title: "Spice Route — Chef's Counter",
      pointsEarned: 825,
    }),
    event(140, "account", "account.updated", staff.id, marina.id, {
      displayName: "Palm Cove Front Desk",
    }),
    event(190, "wallet", "wallet.credited", guest.id, summit.id, {
      displayName: "Aarav Sharma",
      points: 900,
    }),
    event(240, "property", "property.offer_updated", summit.id, summit.id, {
      displayName: "Group Admin",
      title: "Himalayan Crest Manali",
    }),
  ]);

  console.log(
    `✔ seeded ${properties.length} properties (INR), ${accounts.length} accounts, ${shows.length} venues, 3 perks, 4 tiers, 7 ledger rows, 6 reservations`,
  );
} finally {
  await sql.end();
}
