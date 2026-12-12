import { randomUUID } from "node:crypto";

import type { Db, Sql } from "@resort/core";
import { createDb, loadConfig } from "@resort/core";
import { logger } from "@resort/observability";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { createApp } from "./app.js";
import { closeWebCaches, getWebCache } from "./graphql/cache.js";
import { PERSISTED_QUERIES } from "./graphql/persisted-queries.js";

type GraphQLBody<T> = {
  data?: T | null;
  errors?: Array<{ message: string; extensions?: { code?: string } }>;
};

type GraphQLResult<T> = {
  status: number;
  response: Response;
  body: GraphQLBody<T>;
};

let sql: Sql;
let db: Db;
let server: ReturnType<typeof createApp>;
let cookie = "";

async function gql<T>(
  query: string,
  variables: Record<string, unknown> = {},
  headers: Record<string, string> = {},
  target: ReturnType<typeof createApp> = server,
): Promise<GraphQLResult<T>> {
  const response = await target.request("/graphql", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify({ query, variables }),
  });
  return { status: response.status, response, body: (await response.json()) as GraphQLBody<T> };
}

const LOGIN = `mutation Login($email: String!, $password: String!) {
  login(email: $email, password: $password) { id email displayName role propertyId }
}`;

const WALLET = `query Wallet { wallet { points tier tierCredits version } }`;

const PROPERTIES = `query Properties { properties { id slug name occupancyPct } }`;

const EARN_PREVIEW = `query EarnPreview($propertyId: ID!, $category: EarnCategory!, $amountCents: Int!) {
  earnPreview(propertyId: $propertyId, category: $category, amountCents: $amountCents) {
    basePoints tierBonusPoints boostPoints thresholdBonus totalPoints multiplierBps boostLabel boostExhausted
  }
}`;

const SHOWS = `query Shows($propertyId: ID!) {
  shows(propertyId: $propertyId) { id title remaining priceCents }
}`;

const BOOK_SHOW = `mutation BookShow($showId: ID!, $seats: Int!) {
  bookShow(showId: $showId, seats: $seats) {
    reservation { id propertyId showId status seats amountCents pointsQuoted createdAt }
    earn { totalPoints multiplierBps basePoints thresholdBonus }
  }
}`;

const CANCEL = `mutation Cancel($id: ID!) {
  cancelReservation(id: $id) { id status }
}`;

type LoginData = {
  login: { id: string; email: string; role: string; propertyId: string | null };
};
type WalletData = {
  wallet: { points: number; tier: string; tierCredits: number; version: number };
};
type PropertiesData = {
  properties: Array<{ id: string; slug: string; occupancyPct: number | null }>;
};
type EarnPreviewData = {
  earnPreview: {
    basePoints: number;
    tierBonusPoints: number;
    boostPoints: number;
    thresholdBonus: number;
    totalPoints: number;
    multiplierBps: number;
    boostLabel: string | null;
    boostExhausted: boolean;
  };
};
type ShowsData = {
  shows: Array<{ id: string; title: string; remaining: number; priceCents: number }>;
};
type BookingData = {
  bookShow: {
    reservation: { id: string; status: string; seats: number };
    earn: {
      totalPoints: number;
      multiplierBps: number;
      basePoints: number;
      thresholdBonus: number;
    };
  };
};

beforeAll(async () => {
  const created = createDb();
  sql = created.sql;
  db = created.db;
  server = createApp({ db });

  const login = await gql<LoginData>(LOGIN, {
    email: "guest@demo.resort",
    password: "demo1234",
  });
  const setCookie = login.response.headers.get("set-cookie");
  if (!setCookie) throw new Error("seed login did not set a session cookie");
  cookie = setCookie.split(";")[0] ?? "";
});

afterAll(async () => {
  await closeWebCaches();
  await sql.end();
});

describe("bff-web", () => {
  it("reports health with a request id", async () => {
    const res = await server.request("/healthz");
    expect(res.status).toBe(200);
    expect(res.headers.get("x-request-id")).toBeTruthy();
    const body = (await res.json()) as {
      status: string;
      service: string;
      caps: { graphql: boolean };
    };
    expect(body.status).toBe("ok");
    expect(body.service).toBe("bff-web");
    expect(body.caps.graphql).toBe(true);
  });

  it("keeps the request id the caller supplied", async () => {
    const res = await server.request("/healthz", { headers: { "x-request-id": "test-123" } });
    expect(res.headers.get("x-request-id")).toBe("test-123");
  });

  it("logs in and sets an HttpOnly session cookie", async () => {
    const { response, body } = await gql<LoginData>(LOGIN, {
      email: "guest@demo.resort",
      password: "demo1234",
    });
    const setCookie = response.headers.get("set-cookie");

    expect(body.errors).toBeUndefined();
    expect(body.data?.login.email).toBe("guest@demo.resort");
    expect(setCookie).toContain("session=");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");
  });

  it("returns the seeded wallet (12,400 points, GOLD)", async () => {
    const { body } = await gql<WalletData>(WALLET, {}, { cookie });
    expect(body.errors).toBeUndefined();
    expect(body.data?.wallet).toMatchObject({ points: 12_400, tier: "GOLD", tierCredits: 62_000 });
  });

  it("prices a $1,000 ROOM stay at Marina Bay as 4,500 points at 3x", async () => {
    const properties = await gql<PropertiesData>(PROPERTIES, {}, { cookie });
    const marina = properties.body.data?.properties.find((p) => p.slug === "marina-bay");
    if (!marina) throw new Error("marina-bay was not seeded");
    expect(marina.occupancyPct).toBe(32);

    const { body } = await gql<EarnPreviewData>(
      EARN_PREVIEW,
      { propertyId: marina.id, category: "ROOM", amountCents: 100_000 },
      { cookie },
    );

    expect(body.errors).toBeUndefined();
    expect(body.data?.earnPreview).toMatchObject({
      basePoints: 1_000,
      tierBonusPoints: 250,
      boostPoints: 2_500,
      thresholdBonus: 750,
      totalPoints: 4_500,
      multiplierBps: 30_000,
      boostLabel: "3x low-occupancy boost",
      boostExhausted: false,
    });
  });

  it("books a show with an Idempotency-Key and returns a positive earn quote", async () => {
    const properties = await gql<PropertiesData>(PROPERTIES, {}, { cookie });
    const marina = properties.body.data?.properties.find((p) => p.slug === "marina-bay");
    if (!marina) throw new Error("marina-bay was not seeded");

    const shows = await gql<ShowsData>(SHOWS, { propertyId: marina.id }, { cookie });
    const show = shows.body.data?.shows.find((s) => s.remaining >= 1);
    if (!show) throw new Error("no bookable show was seeded");

    const key = `test-booking-${randomUUID()}`;
    let bookingId: string | null = null;
    try {
      const first = await gql<BookingData>(
        BOOK_SHOW,
        { showId: show.id, seats: 1 },
        { cookie, "idempotency-key": key },
      );
      expect(first.body.errors).toBeUndefined();
      const booking = first.body.data?.bookShow;
      if (!booking) throw new Error("bookShow returned no data");
      bookingId = booking.reservation.id;

      expect(booking.reservation.status).toBe("CONFIRMED");
      expect(booking.reservation.seats).toBe(1);
      expect(booking.earn.totalPoints).toBeGreaterThan(0);

      // Same key must return the same reservation, not decrement inventory twice.
      const replay = await gql<BookingData>(
        BOOK_SHOW,
        { showId: show.id, seats: 1 },
        { cookie, "idempotency-key": key },
      );
      expect(replay.body.errors).toBeUndefined();
      expect(replay.body.data?.bookShow.reservation.id).toBe(booking.reservation.id);
    } finally {
      // Keep the seeded inventory stable even if an assertion above fails.
      if (bookingId) {
        const cancelled = await gql<{ cancelReservation: { id: string; status: string } }>(
          CANCEL,
          { id: bookingId },
          { cookie },
        );
        expect(cancelled.body.data?.cancelReservation.status).toBe("CANCELLED");
      }
    }
  });

  it("rejects an unauthenticated wallet read instead of leaking the seeded account", async () => {
    const { body } = await gql<WalletData>(WALLET);
    expect(body.data?.wallet ?? null).toBeNull();
    expect(body.errors?.[0]?.extensions?.code).toBe("unauthorized");
    expect(body.errors?.[0]?.message).toContain("Sign in");
  });

  it("accepts registered persisted-query hashes and rejects unknown ones in strict mode", async () => {
    const strict = createApp({ db, persistedQueries: "strict" });

    async function persisted<T>(
      name: string,
      variables: Record<string, unknown> = {},
    ): Promise<GraphQLBody<T>> {
      const registered = PERSISTED_QUERIES.find((query) => query.name === name);
      if (!registered) throw new Error(`${name} persisted query missing`);
      const response = await strict.request("/graphql", {
        method: "POST",
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify({
          extensions: { persistedQuery: { version: 1, sha256Hash: registered.hash } },
          variables,
        }),
      });
      return (await response.json()) as GraphQLBody<T>;
    }

    const unknown = await strict.request("/graphql", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        extensions: { persistedQuery: { version: 1, sha256Hash: "0".repeat(64) } },
      }),
    });
    const unknownBody = (await unknown.json()) as GraphQLBody<unknown>;
    expect(unknownBody.errors?.[0]?.extensions?.code).toBe("PERSISTED_QUERY_NOT_FOUND");

    const knownBody = await persisted<WalletData>("Wallet");
    expect(knownBody.errors).toBeUndefined();
    expect(knownBody.data?.wallet.points).toBe(12_400);

    const properties = await gql<PropertiesData>(PROPERTIES, {}, { cookie });
    const marina = properties.body.data?.properties.find((p) => p.slug === "marina-bay");
    if (!marina) throw new Error("marina-bay was not seeded");

    const showsBody = await persisted<{
      shows: unknown[];
      earnPreview: EarnPreviewData["earnPreview"];
    }>("ShowsWithEarnPreview", { propertyId: marina.id, category: "ROOM", amountCents: 100_000 });
    expect(showsBody.errors).toBeUndefined();
    expect(showsBody.data?.shows.length).toBeGreaterThan(0);
    expect(showsBody.data?.earnPreview.totalPoints).toBe(4_500);

    const limitsBody = await persisted<{ limits: { spentTodayCents: number } }>("Limits");
    expect(limitsBody.errors).toBeUndefined();
    expect(limitsBody.data?.limits.spentTodayCents).toBe(18_500);
  });

  it("serves the second properties query from cache and records hit/miss", async (ctx) => {
    const config = { ...loadConfig(), CACHE_ENABLED: true };
    const cache = getWebCache(config);

    let ready = false;
    for (let attempt = 0; attempt < 60 && !ready; attempt += 1) {
      ready = await cache.ping();
      if (!ready) await new Promise((resolve) => setTimeout(resolve, 25));
    }
    if (!ready) {
      ctx.skip();
      return;
    }

    const cachedApp = createApp({ db, config });
    const info = vi.spyOn(logger, "info");

    try {
      // Discover the real key from a warm-up read, then delete it so the
      // measured pair starts from a genuine miss (Valkey survives test runs).
      await gql<PropertiesData>(PROPERTIES, {}, { cookie }, cachedApp);
      const warm = info.mock.calls
        .map((call) => call[0])
        .filter(isCacheLog)
        .find((entry) => entry.key.startsWith("v1:properties:group:"));
      if (!warm) throw new Error("properties read did not log a cache entry");
      await cache.del(warm.key);
      info.mockClear();

      const first = await gql<PropertiesData>(PROPERTIES, {}, { cookie }, cachedApp);
      const second = await gql<PropertiesData>(PROPERTIES, {}, { cookie }, cachedApp);

      expect(first.body.errors).toBeUndefined();
      expect(second.body.errors).toBeUndefined();
      expect(second.body.data?.properties).toEqual(first.body.data?.properties);

      const sequence = info.mock.calls
        .map((call) => call[0])
        .filter(isCacheLog)
        .filter((entry) => entry.key === warm.key)
        .map((entry) => entry.cache);
      expect(sequence).toEqual(["miss", "hit"]);
    } finally {
      info.mockRestore();
    }
  });
});

type CacheLogShape = { cache: "hit" | "miss"; key: string };

function isCacheLog(value: unknown): value is CacheLogShape {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (record.cache === "hit" || record.cache === "miss") && typeof record.key === "string";
}
