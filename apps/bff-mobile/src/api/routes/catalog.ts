import { and, asc, eq, gt, isNull, lte, or } from "drizzle-orm";
import { createRoute } from "@hono/zod-openapi";
import { EarnRuleMissingError, getWallet, quoteForPurchase, schema } from "@resort/core";

import { toBoostBandDto, toEarnRuleDto, toEarnThresholdDto, toVenueDto } from "../dto.js";
import { errorBody, etagFor, matchesEtag } from "../errors.js";
import {
  earnQuoteRequestSchema,
  earnQuoteSchema,
  earnRatesResponseSchema,
  errorSchema,
  jsonContent,
  propertiesResponseSchema,
  slugParamsSchema,
  venueQuerySchema,
  venuesResponseSchema,
} from "../schemas.js";
import type { AppDeps, AppType } from "../types.js";

const propertiesRoute = createRoute({
  method: "get",
  path: "/api/v1/properties",
  tags: ["Catalog"],
  summary: "Properties in the group with their live occupancy signal",
  security: [{ bearerAuth: [] }],
  responses: {
    200: jsonContent(propertiesResponseSchema, "Property summaries"),
    401: jsonContent(errorSchema, "Missing or invalid bearer token"),
  },
});

const earnRatesRoute = createRoute({
  method: "get",
  path: "/api/v1/properties/{slug}/earn-rates",
  tags: ["Catalog"],
  summary: "Active earn rules, boost bands and spend thresholds (ETag cached)",
  security: [{ bearerAuth: [] }],
  request: { params: slugParamsSchema },
  responses: {
    200: jsonContent(earnRatesResponseSchema, "Active earning configuration"),
    304: { description: "Not modified since the supplied If-None-Match" },
    401: jsonContent(errorSchema, "Missing or invalid bearer token"),
    404: jsonContent(errorSchema, "Unknown property slug"),
  },
});

const venuesRoute = createRoute({
  method: "get",
  path: "/api/v1/shows",
  tags: ["Catalog"],
  summary: "Shows, dining, cabanas and tables (ETag cached)",
  security: [{ bearerAuth: [] }],
  request: { query: venueQuerySchema },
  responses: {
    200: jsonContent(venuesResponseSchema, "Venues ordered by start time"),
    304: { description: "Not modified since the supplied If-None-Match" },
    400: jsonContent(errorSchema, "Invalid query parameters"),
    401: jsonContent(errorSchema, "Missing or invalid bearer token"),
    404: jsonContent(errorSchema, "Unknown property id"),
  },
});

const earnQuoteRoute = createRoute({
  method: "post",
  path: "/api/v1/earn/quote",
  tags: ["Earn"],
  summary: "Points quote for a purchase at a property",
  description:
    "Runs the same pure quote function as the booking commit, so the preview cannot drift from the ledger.",
  security: [{ bearerAuth: [] }],
  request: {
    body: {
      content: { "application/json": { schema: earnQuoteRequestSchema } },
      required: true,
    },
  },
  responses: {
    200: jsonContent(earnQuoteSchema, "Itemised earn quote"),
    400: jsonContent(errorSchema, "Invalid request body"),
    401: jsonContent(errorSchema, "Missing or invalid bearer token"),
    404: jsonContent(errorSchema, "Unknown property or missing earn rule"),
  },
});

export function registerCatalogRoutes(app: AppType, deps: AppDeps): void {
  app.openapi(propertiesRoute, async (c) => {
    const rows = await deps.db
      .select({
        id: schema.properties.id,
        slug: schema.properties.slug,
        name: schema.properties.name,
        occupancyPct: schema.propertyMetrics.occupancyPct,
      })
      .from(schema.properties)
      .leftJoin(schema.propertyMetrics, eq(schema.propertyMetrics.propertyId, schema.properties.id))
      .orderBy(asc(schema.properties.slug));

    return c.json({ properties: rows }, 200);
  });

  app.openapi(earnRatesRoute, async (c) => {
    const { slug } = c.req.valid("param");

    const [property] = await deps.db
      .select({
        id: schema.properties.id,
        slug: schema.properties.slug,
        name: schema.properties.name,
        currency: schema.properties.currency,
        timezone: schema.properties.timezone,
      })
      .from(schema.properties)
      .where(eq(schema.properties.slug, slug));
    if (!property) {
      return c.json(errorBody("not_found", `Property '${slug}' not found`), 404);
    }

    const now = new Date();
    const [metrics, rules, bands, thresholds] = await Promise.all([
      deps.db
        .select()
        .from(schema.propertyMetrics)
        .where(eq(schema.propertyMetrics.propertyId, property.id)),
      deps.db
        .select()
        .from(schema.earnRules)
        .where(
          and(
            eq(schema.earnRules.propertyId, property.id),
            lte(schema.earnRules.validFrom, now),
            or(isNull(schema.earnRules.validTo), gt(schema.earnRules.validTo, now)),
          ),
        )
        .orderBy(asc(schema.earnRules.category)),
      deps.db
        .select()
        .from(schema.boostBands)
        .where(
          and(
            eq(schema.boostBands.propertyId, property.id),
            lte(schema.boostBands.validFrom, now),
            or(isNull(schema.boostBands.validTo), gt(schema.boostBands.validTo, now)),
          ),
        )
        .orderBy(asc(schema.boostBands.occupancyBelowPct)),
      deps.db
        .select()
        .from(schema.earnThresholds)
        .where(
          and(
            eq(schema.earnThresholds.propertyId, property.id),
            lte(schema.earnThresholds.validFrom, now),
            or(isNull(schema.earnThresholds.validTo), gt(schema.earnThresholds.validTo, now)),
          ),
        )
        .orderBy(asc(schema.earnThresholds.minAmountCents)),
    ]);

    const body = {
      property: {
        ...property,
        occupancyPct: metrics[0]?.occupancyPct ?? null,
      },
      rules: rules.map(toEarnRuleDto),
      boostBands: bands.map(toBoostBandDto),
      thresholds: thresholds.map(toEarnThresholdDto),
    };

    const etag = etagFor(body);
    c.header("ETag", etag);
    c.header("Cache-Control", "private, max-age=0, must-revalidate");
    if (matchesEtag(c.req.header("if-none-match"), etag)) {
      return c.body(null, 304);
    }
    return c.json(body, 200);
  });

  app.openapi(venuesRoute, async (c) => {
    const { propertyId } = c.req.valid("query");

    if (propertyId) {
      const [property] = await deps.db
        .select({ id: schema.properties.id })
        .from(schema.properties)
        .where(eq(schema.properties.id, propertyId));
      if (!property) {
        return c.json(errorBody("not_found", `Property '${propertyId}' not found`), 404);
      }
    }

    const rows = propertyId
      ? await deps.db
          .select()
          .from(schema.shows)
          .where(eq(schema.shows.propertyId, propertyId))
          .orderBy(asc(schema.shows.startsAt))
      : await deps.db.select().from(schema.shows).orderBy(asc(schema.shows.startsAt));

    const body = { shows: rows.map(toVenueDto) };
    const etag = etagFor(body);
    c.header("ETag", etag);
    c.header("Cache-Control", "private, max-age=0, must-revalidate");
    if (matchesEtag(c.req.header("if-none-match"), etag)) {
      return c.body(null, 304);
    }
    return c.json(body, 200);
  });

  app.openapi(earnQuoteRoute, async (c) => {
    const account = c.get("account");
    const { propertyId, category, amountCents } = c.req.valid("json");

    const [property] = await deps.db
      .select({ id: schema.properties.id })
      .from(schema.properties)
      .where(eq(schema.properties.id, propertyId));
    if (!property) {
      return c.json(errorBody("not_found", `Property '${propertyId}' not found`), 404);
    }

    const wallet = await getWallet(deps.db, account.id);
    if (!wallet) {
      return c.json(errorBody("not_found", "Wallet not provisioned for this account"), 404);
    }

    try {
      const quote = await quoteForPurchase(deps.db, {
        propertyId,
        category,
        amountCents,
        tier: wallet.tier,
      });
      return c.json(quote, 200);
    } catch (error) {
      if (error instanceof EarnRuleMissingError) {
        return c.json(errorBody("not_found", error.message), 404);
      }
      throw error;
    }
  });
}
