import { z } from "@hono/zod-openapi";
import {
  earnCategorySchema,
  entryTypeSchema,
  ledgerSourceSchema,
  tierSchema,
} from "@resort/contracts";

/**
 * Request/response contracts for the mobile BFF. These are also the OpenAPI
 * component schemas served at /openapi.json; keep them in sync with handlers.
 */

export function jsonContent<T extends z.ZodType>(schema: T, description: string) {
  return { content: { "application/json": { schema } }, description };
}

export const errorDetailSchema = z.object({
  path: z.array(z.string()),
  message: z.string(),
});

export const errorSchema = z
  .object({
    error: z.object({
      code: z.string(),
      message: z.string(),
      details: z.array(errorDetailSchema).optional(),
    }),
  })
  .openapi("Error");

export const accountRoleSchema = z.enum(["GUEST", "STAFF", "PROPERTY_ADMIN", "GROUP_ADMIN"]);

export const accountSchema = z
  .object({
    id: z.uuid(),
    email: z.email(),
    displayName: z.string(),
    role: accountRoleSchema,
    propertyId: z.uuid().nullable(),
    groupId: z.uuid(),
    cageMemberId: z.string().nullable(),
  })
  .openapi("Account");

export const loginRequestSchema = z
  .object({
    email: z.email(),
    password: z.string().min(1),
  })
  .openapi("LoginRequest");

export const loginResponseSchema = z
  .object({
    token: z.string(),
    account: accountSchema,
  })
  .openapi("LoginResponse");

export const meResponseSchema = z.object({ account: accountSchema }).openapi("MeResponse");

export const tierProgressSchema = z
  .object({
    tier: tierSchema,
    tierCredits: z.number().int(),
    currentThreshold: z.number().int(),
    nextTier: tierSchema.nullable(),
    nextThreshold: z.number().int().nullable(),
    pointsToNextTier: z.number().int().nullable(),
    /** Progress inside the current tier band, 0..10000. */
    progressBps: z.number().int(),
  })
  .openapi("TierProgress");

export const walletSchema = z
  .object({
    points: z.number().int(),
    tier: tierSchema,
    tierCredits: z.number().int(),
    version: z.number().int(),
    updatedAt: z.string(),
    tierProgress: tierProgressSchema,
  })
  .openapi("Wallet");

export const ledgerEntrySchema = z
  .object({
    id: z.uuid(),
    propertyId: z.uuid(),
    entryType: entryTypeSchema,
    source: ledgerSourceSchema,
    points: z.number().int(),
    tierCredits: z.number().int(),
    multiplierBps: z.number().int(),
    moneyCents: z.number().int().nullable(),
    refType: z.string().nullable(),
    refId: z.string().nullable(),
    idempotencyKey: z.string(),
    createdAt: z.string(),
  })
  .openapi("LedgerEntry");

export const ledgerResponseSchema = z
  .object({ entries: z.array(ledgerEntrySchema) })
  .openapi("LedgerResponse");

export const propertyStatusSchema = z
  .enum(["ACTIVE", "PAUSED", "ARCHIVED"])
  .openapi("PropertyStatus");

export const propertySummarySchema = z
  .object({
    id: z.uuid(),
    slug: z.string(),
    name: z.string(),
    timezone: z.string(),
    currency: z.string(),
    status: propertyStatusSchema,
    offerTitle: z.string().nullable(),
    occupancyPct: z.number().nullable(),
    baseCoinsPerDollar: z.number(),
    boostMultiplier: z.number(),
    effectiveCoinsPerDollar: z.number(),
  })
  .openapi("PropertySummary");

export const propertiesResponseSchema = z
  .object({ properties: z.array(propertySummarySchema) })
  .openapi("PropertiesResponse");

export const earnRuleSchema = z
  .object({
    id: z.uuid(),
    category: earnCategorySchema,
    baseRateBps: z.number().int(),
    tierBonus: z.object({
      SILVER: z.number().int().optional(),
      GOLD: z.number().int().optional(),
      PLATINUM: z.number().int().optional(),
      CHAIRMAN: z.number().int().optional(),
    }),
    validFrom: z.string(),
    validTo: z.string().nullable(),
  })
  .openapi("EarnRule");

export const boostBandSchema = z
  .object({
    id: z.uuid(),
    occupancyBelowPct: z.number(),
    multiplierBps: z.number().int(),
    dailyCapPoints: z.number().int().nullable(),
    validFrom: z.string(),
    validTo: z.string().nullable(),
  })
  .openapi("BoostBand");

export const earnThresholdSchema = z
  .object({
    id: z.uuid(),
    category: earnCategorySchema,
    minAmountCents: z.number().int(),
    bonusPoints: z.number().int(),
    validFrom: z.string(),
    validTo: z.string().nullable(),
  })
  .openapi("EarnThreshold");

export const earnRatesResponseSchema = z
  .object({
    property: z.object({
      id: z.uuid(),
      slug: z.string(),
      name: z.string(),
      currency: z.string(),
      timezone: z.string(),
      occupancyPct: z.number().nullable(),
    }),
    rules: z.array(earnRuleSchema),
    boostBands: z.array(boostBandSchema),
    thresholds: z.array(earnThresholdSchema),
  })
  .openapi("EarnRatesResponse");

export const venueKindSchema = z.enum(["SHOW", "DINING", "CABANA", "TABLE"]);

export const venueSchema = z
  .object({
    id: z.uuid(),
    propertyId: z.uuid(),
    slug: z.string(),
    title: z.string(),
    kind: venueKindSchema,
    startsAt: z.string(),
    capacity: z.number().int(),
    remaining: z.number().int(),
    priceCents: z.number().int(),
  })
  .openapi("Venue");

export const venuesResponseSchema = z
  .object({ shows: z.array(venueSchema) })
  .openapi("VenuesResponse");

export const earnQuoteRequestSchema = z
  .object({
    propertyId: z.uuid(),
    category: earnCategorySchema,
    amountCents: z.number().int().positive().max(100_000_000),
  })
  .openapi("EarnQuoteRequest");

export const earnQuoteBaseSchema = z.object({
  basePoints: z.number().int(),
  tierBonusPoints: z.number().int(),
  boostPoints: z.number().int(),
  thresholdBonus: z.number().int(),
  totalPoints: z.number().int(),
  multiplierBps: z.number().int(),
  boostLabel: z.string().nullable(),
  boostExhausted: z.boolean(),
  ruleId: z.uuid(),
  bandId: z.uuid().nullable(),
  thresholdId: z.uuid().nullable(),
});

export const earnQuoteSchema = earnQuoteBaseSchema
  .extend({ occupancyPct: z.number().nullable() })
  .openapi("EarnQuote");

export const playLimitsSchema = z
  .object({
    accountId: z.uuid(),
    dailyCapCents: z.number().int().nullable(),
    spentTodayCents: z.number().int(),
    sessionLimitMinutes: z.number().int().nullable(),
    locked: z.boolean(),
    lockedAt: z.string().nullable(),
    updatedAt: z.string(),
  })
  .openapi("PlayLimits");

export const playLimitsResponseSchema = z
  .object({ limits: playLimitsSchema.nullable() })
  .openapi("PlayLimitsResponse");

export const updateLimitsRequestSchema = z
  .object({
    dailyCapCents: z.number().int().min(0).max(100_000_000).nullable().optional(),
    sessionLimitMinutes: z.number().int().min(1).max(1_440).nullable().optional(),
  })
  .refine((value) => value.dailyCapCents !== undefined || value.sessionLimitMinutes !== undefined, {
    message: "Provide dailyCapCents and/or sessionLimitMinutes",
  })
  .openapi("UpdateLimitsRequest");

export const updateLimitsResponseSchema = z
  .object({ limits: playLimitsSchema })
  .openapi("UpdateLimitsResponse");

export const reservationStatusSchema = z.enum(["HELD", "CONFIRMED", "CHECKED_IN", "CANCELLED"]);

export const reservationSchema = z
  .object({
    id: z.uuid(),
    accountId: z.uuid(),
    propertyId: z.uuid(),
    showId: z.uuid(),
    status: reservationStatusSchema,
    seats: z.number().int(),
    amountCents: z.number().int(),
    earnRuleId: z.uuid().nullable(),
    boostBandId: z.uuid().nullable(),
    earnMultiplierBps: z.number().int(),
    pointsQuoted: z.number().int().nullable(),
    pointsEarned: z.number().int().nullable(),
    qrTokenHash: z.string().nullable(),
    checkedInAt: z.string().nullable(),
    createdAt: z.string(),
  })
  .openapi("Reservation");

export const reservationsResponseSchema = z
  .object({ reservations: z.array(reservationSchema) })
  .openapi("ReservationsResponse");

export const createReservationRequestSchema = z
  .object({
    showId: z.uuid(),
    seats: z.number().int().min(1).max(8),
  })
  .openapi("CreateReservationRequest");

export const createReservationResponseSchema = z
  .object({
    reservation: reservationSchema,
    earn: earnQuoteBaseSchema,
    showTitle: z.string(),
  })
  .openapi("CreateReservationResponse");

export const checkInResponseSchema = z
  .object({
    reservation: reservationSchema,
    credited: z.number().int(),
    alreadyCheckedIn: z.boolean(),
  })
  .openapi("CheckInResponse");

export const cancelResponseSchema = z
  .object({
    reservation: reservationSchema,
    refunded: z.number().int(),
  })
  .openapi("CancelResponse");

export const demoSpendRequestSchema = z
  .object({ amountCents: z.number().int().positive().max(10_000_000) })
  .openapi("DemoSpendRequest");

export const demoSpendResponseSchema = z
  .object({ limits: playLimitsSchema, lockedNow: z.boolean() })
  .openapi("DemoSpendResponse");

export const ledgerQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const legacyGamePlayRequestSchema = z
  .object({
    memberEmail: z.email(),
    propertySlug: z.string().min(1).max(80),
    game: z.string().min(1).max(80),
    stakeCents: z.number().int().positive().max(10_000_000),
    /** Override the default credit of one coin per ₹1 of stake. */
    points: z.number().int().positive().max(1_000_000).optional(),
    idempotencyKey: z.string().min(1).max(200).optional(),
  })
  .openapi("LegacyGamePlayRequest");

export const legacyGamePlayResponseSchema = z
  .object({
    accountId: z.uuid(),
    points: z.number().int(),
    gamesPlayed: z.number().int(),
    spentTodayCents: z.number().int(),
    remainingCents: z.number().int().nullable(),
    locked: z.boolean(),
    eventId: z.uuid(),
  })
  .openapi("LegacyGamePlayResponse");

export const legacyHeadersSchema = z.object({
  "x-legacy-key": z
    .string()
    .min(1)
    .optional()
    .openapi({
      param: { name: "x-legacy-key", in: "header" },
      description: "Shared key issued to the legacy cage ingress. Invalid or missing means 401.",
      example: "demo-legacy-cage-key",
    }),
  "x-idempotency-key": z
    .string()
    .min(1)
    .max(200)
    .optional()
    .openapi({
      param: { name: "x-idempotency-key", in: "header" },
      description:
        "Retry key for one play; a replay returns the stored response and never re-credits.",
      example: "cage-play-9f1c2b7e",
    }),
});

export const venueQuerySchema = z.object({
  propertyId: z.uuid().optional(),
});

export const slugParamsSchema = z.object({ slug: z.string().min(1) });

export const idParamsSchema = z.object({ id: z.uuid() });

export const idempotencyHeadersSchema = z.object({
  "Idempotency-Key": z
    .string()
    .min(8)
    .max(200)
    .optional()
    .openapi({
      param: { name: "Idempotency-Key", in: "header" },
      description: "Unique per client mutation attempt; replays return the stored response.",
      example: "9f1c2b7e-4b1a-4b7e-9a24-1b2c3d4e5f60",
    }),
});

export const staffReservationsQuerySchema = z.object({
  propertyId: z.uuid().optional(),
  showId: z.uuid().optional(),
});

export const staffReservationSchema = z
  .object({
    id: z.uuid(),
    propertyId: z.uuid(),
    showId: z.uuid(),
    showTitle: z.string(),
    showKind: venueKindSchema,
    startsAt: z.string(),
    accountId: z.uuid(),
    guestName: z.string(),
    guestEmail: z.string(),
    seats: z.number().int(),
    amountCents: z.number().int(),
    status: reservationStatusSchema,
    pointsQuoted: z.number().int().nullable(),
    pointsEarned: z.number().int().nullable(),
    createdAt: z.string(),
    checkedInAt: z.string().nullable(),
  })
  .openapi("StaffReservation");

export const staffReservationsResponseSchema = z
  .object({ reservations: z.array(staffReservationSchema) })
  .openapi("StaffReservationsResponse");

export const createVenueRequestSchema = z
  .object({
    /** Required for GROUP_ADMIN (no property scope of their own); ignored for property-scoped roles. */
    propertyId: z.uuid().optional(),
    title: z.string().min(2).max(120),
    kind: venueKindSchema,
    startsAt: z.string().min(1),
    capacity: z.number().int().min(1).max(1_000),
    priceCents: z.number().int().min(0),
  })
  .openapi("CreateVenueRequest");
