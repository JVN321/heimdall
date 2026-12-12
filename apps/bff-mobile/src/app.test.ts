import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { createDb, schema } from "@resort/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "./app.js";

const LEGACY_KEY = "test-legacy-ingest-key";
const { db, sql } = createDb();
const app = createApp({
  db,
  sessionSecret: "bff-mobile-test-secret-0123456789",
  legacyIngestKey: LEGACY_KEY,
});

let token = "";
let marinaBayId = "";
let legacyAccountId = "";

function auth(extra: Record<string, string> = {}): Record<string, string> {
  return { authorization: `Bearer ${token}`, ...extra };
}

beforeAll(async () => {
  const login = await app.request("/api/v1/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "guest@demo.resort", password: "demo1234" }),
  });
  if (login.status !== 200) throw new Error(`seed login failed with ${login.status}`);
  token = ((await login.json()) as { token: string }).token;

  const properties = await app.request("/api/v1/properties", { headers: auth() });
  if (properties.status !== 200) throw new Error(`properties failed with ${properties.status}`);
  const body = (await properties.json()) as {
    properties: Array<{ id: string; slug: string }>;
  };
  const marinaBay = body.properties.find((property) => property.slug === "marina-bay");
  if (!marinaBay) throw new Error("marina-bay missing from seed");
  marinaBayId = marinaBay.id;
});

afterAll(async () => {
  // The legacy describe creates its own member so cap assertions do not depend
  // on the seeded guest's spend. Clean it before the pool closes.
  if (legacyAccountId) {
    await db
      .delete(schema.idempotencyKeys)
      .where(eq(schema.idempotencyKeys.accountId, legacyAccountId));
    await db.delete(schema.outbox).where(eq(schema.outbox.aggregateId, legacyAccountId));
    await db
      .delete(schema.loyaltyLedger)
      .where(eq(schema.loyaltyLedger.accountId, legacyAccountId));
    await db.delete(schema.playLimits).where(eq(schema.playLimits.accountId, legacyAccountId));
    await db
      .delete(schema.loyaltyWallets)
      .where(eq(schema.loyaltyWallets.accountId, legacyAccountId));
    await db.delete(schema.accounts).where(eq(schema.accounts.id, legacyAccountId));
  }
  await sql.end();
});

describe("bff-mobile", () => {
  it("logs the seeded guest in and returns a bearer token", async () => {
    const res = await app.request("/api/v1/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "guest@demo.resort", password: "demo1234" }),
    });
    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      token: string;
      account: { email: string; role: string };
    };
    expect(body.token).toBeTruthy();
    expect(body.account).toMatchObject({ email: "guest@demo.resort", role: "GUEST" });
  });

  it("returns the seeded 12,400-point GOLD wallet with progress", async () => {
    const res = await app.request("/api/v1/wallet", { headers: auth() });
    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      points: number;
      tier: string;
      tierCredits: number;
      tierProgress: { nextTier: string | null; pointsToNextTier: number | null };
    };
    expect(body.points).toBe(12_400);
    expect(body.tier).toBe("GOLD");
    expect(body.tierCredits).toBe(62_000);
    expect(body.tierProgress.nextTier).toBe("PLATINUM");
    expect(body.tierProgress.pointsToNextTier).toBe(13_000);

    const unauthenticated = await app.request("/api/v1/wallet");
    expect(unauthenticated.status).toBe(401);
    const error = (await unauthenticated.json()) as { error: { code: string } };
    expect(error.error.code).toBe("unauthorized");
  });

  it("serves marina-bay venues and answers If-None-Match with 304", async () => {
    const url = `/api/v1/shows?propertyId=${marinaBayId}`;
    const first = await app.request(url, { headers: auth() });
    expect(first.status).toBe(200);

    const etag = first.headers.get("etag");
    if (!etag) throw new Error("shows response is missing an ETag");
    const body = (await first.json()) as { shows: unknown[] };
    expect(body.shows.length).toBeGreaterThanOrEqual(3);

    const second = await app.request(url, {
      headers: auth({ "if-none-match": etag }),
    });
    expect(second.status).toBe(304);
    expect(await second.text()).toBe("");
  });

  it("returns properties enriched with live coins-per-dollar rates", async () => {
    const res = await app.request("/api/v1/properties", { headers: auth() });
    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      properties: Array<{
        slug: string;
        timezone: string;
        currency: string;
        status: string;
        offerTitle: string | null;
        occupancyPct: number | null;
        baseCoinsPerDollar: number;
        boostMultiplier: number;
        effectiveCoinsPerDollar: number;
      }>;
    };
    const marinaBay = body.properties.find((property) => property.slug === "marina-bay");
    if (!marinaBay) throw new Error("marina-bay missing from seed");
    expect(marinaBay).toMatchObject({
      timezone: "Asia/Kolkata",
      currency: "INR",
      status: "ACTIVE",
      occupancyPct: 32,
      baseCoinsPerDollar: 1,
      boostMultiplier: 3,
      effectiveCoinsPerDollar: 3,
    });
  });

  it("quotes 4,500 points at 3x for a $1,000 ROOM spend at marina-bay", async () => {
    const res = await app.request("/api/v1/earn/quote", {
      method: "POST",
      headers: auth({ "content-type": "application/json" }),
      body: JSON.stringify({ propertyId: marinaBayId, category: "ROOM", amountCents: 100_000 }),
    });
    expect(res.status).toBe(200);

    const quote = (await res.json()) as {
      basePoints: number;
      tierBonusPoints: number;
      boostPoints: number;
      thresholdBonus: number;
      totalPoints: number;
      multiplierBps: number;
      occupancyPct: number;
    };
    expect(quote).toMatchObject({
      basePoints: 1_000,
      tierBonusPoints: 250,
      boostPoints: 2_500,
      thresholdBonus: 750,
      totalPoints: 4_500,
      multiplierBps: 30_000,
      occupancyPct: 32,
    });
  });

  it("requires an Idempotency-Key and books exactly once", async () => {
    const showsRes = await app.request(`/api/v1/shows?propertyId=${marinaBayId}`, {
      headers: auth(),
    });
    const { shows } = (await showsRes.json()) as {
      shows: Array<{ id: string; remaining: number }>;
    };
    const venue = shows
      .filter((show) => show.remaining > 0)
      .sort((a, b) => b.remaining - a.remaining)[0];
    if (!venue) throw new Error("no marina-bay venue with seats left");

    const withoutKey = await app.request("/api/v1/reservations", {
      method: "POST",
      headers: auth({ "content-type": "application/json" }),
      body: JSON.stringify({ showId: venue.id, seats: 1 }),
    });
    expect(withoutKey.status).toBe(400);
    const validation = (await withoutKey.json()) as { error: { code: string } };
    expect(validation.error.code).toBe("validation_error");

    const key = `test-${randomUUID()}`;
    const headers = auth({ "content-type": "application/json", "idempotency-key": key });
    const body = JSON.stringify({ showId: venue.id, seats: 1 });

    const created = await app.request("/api/v1/reservations", {
      method: "POST",
      headers,
      body,
    });
    expect(created.status).toBe(201);
    const booking = (await created.json()) as {
      reservation: { id: string; status: string; seats: number };
      earn: { totalPoints: number };
    };
    expect(booking.reservation.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(booking.reservation.status).toBe("CONFIRMED");
    expect(booking.reservation.seats).toBe(1);
    expect(booking.earn.totalPoints).toBeGreaterThan(0);

    const replayed = await app.request("/api/v1/reservations", {
      method: "POST",
      headers,
      body,
    });
    expect(replayed.status).toBe(201);
    const replay = (await replayed.json()) as { reservation: { id: string } };
    expect(replay.reservation.id).toBe(booking.reservation.id);
  });

  it("serves OpenAPI 3.1 JSON and the Scalar docs page", async () => {
    const spec = await app.request("/openapi.json");
    expect(spec.status).toBe(200);
    const document = (await spec.json()) as {
      openapi: string;
      paths: Record<string, unknown>;
    };
    expect(document.openapi).toBe("3.1.0");
    expect(document.paths["/api/v1/wallet"]).toBeDefined();
    expect(document.paths["/api/v1/reservations"]).toBeDefined();
    expect(document.paths["/api/v1/staff/reservations"]).toBeDefined();
    expect(document.paths["/api/v1/staff/events"]).toBeDefined();

    const docs = await app.request("/docs");
    expect(docs.status).toBe(200);
    expect(docs.headers.get("content-type")).toContain("text/html");
    expect((await docs.text()).toLowerCase()).toContain("scalar");
  });
});

describe("staff endpoints", () => {
  async function staffAuth(): Promise<Record<string, string>> {
    const login = await app.request("/api/v1/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "staff@demo.resort", password: "demo1234" }),
    });
    expect(login.status).toBe(200);
    const { token } = (await login.json()) as { token: string };
    return { authorization: `Bearer ${token}` };
  }

  it("lists the staff member's property reservations, pinned to Marina Bay", async () => {
    const res = await app.request("/api/v1/staff/reservations", { headers: await staffAuth() });
    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      reservations: Array<{
        id: string;
        propertyId: string;
        guestName: string;
        guestEmail: string;
        showTitle: string;
        status: string;
      }>;
    };
    const mine = body.reservations.find((row) => row.guestEmail === "guest@demo.resort");
    expect(mine).toBeDefined();
    expect(mine?.guestName).toBe("Aarav Sharma");
    expect(mine?.status).toBe("CONFIRMED");
    expect(mine?.showTitle).toBeTruthy();
    for (const row of body.reservations) {
      expect(row.propertyId).toBe(marinaBayId);
    }

    const guestAttempt = await app.request("/api/v1/staff/reservations", { headers: auth() });
    expect(guestAttempt.status).toBe(403);
    const guestError = (await guestAttempt.json()) as { error: { code: string } };
    expect(guestError.error.code).toBe("forbidden");
  });

  it("lets staff host an event at their own property and never at a foreign one", async () => {
    const headers = await staffAuth();

    const created = await app.request("/api/v1/staff/events", {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({
        title: "Staff Hosted Demo Event",
        kind: "SHOW",
        startsAt: new Date(Date.now() + 2 * 86_400_000).toISOString(),
        capacity: 40,
        priceCents: 5_000,
      }),
    });
    expect(created.status).toBe(201);
    const venue = (await created.json()) as {
      id: string;
      propertyId: string;
      title: string;
      kind: string;
      capacity: number;
      remaining: number;
    };
    expect(venue.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(venue).toMatchObject({
      propertyId: marinaBayId,
      title: "Staff Hosted Demo Event",
      kind: "SHOW",
      capacity: 40,
      remaining: 40,
    });

    // The property pin comes from the account, not the body.
    const otherProperties = await app.request("/api/v1/properties", { headers });
    const list = (await otherProperties.json()) as {
      properties: Array<{ id: string; slug: string }>;
    };
    const foreign = list.properties.find((property) => property.slug !== "marina-bay");
    if (!foreign) throw new Error("seed has no second property");

    const cross = await app.request("/api/v1/staff/events", {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({
        propertyId: foreign.id,
        title: "Cross Property Event",
        kind: "SHOW",
        startsAt: new Date(Date.now() + 86_400_000).toISOString(),
        capacity: 10,
        priceCents: 1_000,
      }),
    });
    expect(cross.status).toBe(403);
    const crossError = (await cross.json()) as { error: { code: string } };
    expect(crossError.error.code).toBe("forbidden");

    const guestAttempt = await app.request("/api/v1/staff/events", {
      method: "POST",
      headers: { ...auth(), "content-type": "application/json" },
      body: JSON.stringify({
        title: "Guest Event",
        kind: "SHOW",
        startsAt: new Date(Date.now() + 86_400_000).toISOString(),
        capacity: 10,
        priceCents: 1_000,
      }),
    });
    expect(guestAttempt.status).toBe(403);
  });
});

describe("legacy cage ingress", () => {
  const suffix = randomUUID().slice(0, 8);
  const memberEmail = `legacy-${suffix}@demo.resort`;
  const propertySlug = "marina-bay";
  const LEGACY_PATH = "/api/v1/legacy/game-play";

  let walletPoints = 0;

  function headers(idempotencyKey?: string, key = LEGACY_KEY): Record<string, string> {
    return {
      "content-type": "application/json",
      "x-legacy-key": key,
      ...(idempotencyKey ? { "x-idempotency-key": idempotencyKey } : {}),
    };
  }

  function body(overrides: Record<string, unknown> = {}): string {
    return JSON.stringify({
      memberEmail,
      propertySlug,
      game: "Blackjack",
      stakeCents: 2_100,
      ...overrides,
    });
  }

  type LegacyPlay = {
    accountId: string;
    points: number;
    gamesPlayed: number;
    spentTodayCents: number;
    remainingCents: number | null;
    locked: boolean;
    eventId: string;
  };

  beforeAll(async () => {
    const [property] = await db
      .select()
      .from(schema.properties)
      .where(eq(schema.properties.slug, propertySlug));
    if (!property) throw new Error(`${propertySlug} missing from seed`);

    const [account] = await db
      .insert(schema.accounts)
      .values({
        groupId: property.groupId,
        email: memberEmail,
        displayName: "Legacy Cage Test",
        passwordHash: "scrypt$deadbeef$deadbeef",
        role: "GUEST",
        cageMemberId: `CAGE-TEST-${suffix}`,
      })
      .returning();
    if (!account) throw new Error("legacy test account insert failed");
    legacyAccountId = account.id;

    await db.insert(schema.loyaltyWallets).values({ accountId: account.id });
    await db
      .insert(schema.playLimits)
      .values({ accountId: account.id, dailyCapCents: 5_000, spentTodayCents: 0 });
  });

  it("answers the simulator's CORS preflight without a bearer token", async () => {
    const res = await app.request(LEGACY_PATH, {
      method: "OPTIONS",
      headers: {
        origin: "http://localhost:8095",
        "access-control-request-method": "POST",
        "access-control-request-headers": "content-type,x-legacy-key,x-idempotency-key",
      },
    });

    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe("http://localhost:8095");
    expect(res.headers.get("access-control-allow-headers")).toContain("x-legacy-key");
  });

  it("rejects a missing or invalid legacy key with 401", async () => {
    const missing = await app.request(LEGACY_PATH, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: body(),
    });
    expect(missing.status).toBe(401);
    expect(((await missing.json()) as { error: { code: string } }).error.code).toBe("unauthorized");

    const wrong = await app.request(LEGACY_PATH, {
      method: "POST",
      headers: headers(`legacy-${suffix}-bad`, "not-the-legacy-key"),
      body: body(),
    });
    expect(wrong.status).toBe(401);
  });

  it("returns 404 for an unknown member or property", async () => {
    const unknownMember = await app.request(LEGACY_PATH, {
      method: "POST",
      headers: headers(`legacy-${suffix}-unknown-member`),
      body: body({ memberEmail: `nobody-${suffix}@demo.resort` }),
    });
    expect(unknownMember.status).toBe(404);
    expect(((await unknownMember.json()) as { error: { code: string } }).error.code).toBe(
      "not_found",
    );

    const unknownProperty = await app.request(LEGACY_PATH, {
      method: "POST",
      headers: headers(`legacy-${suffix}-unknown-property`),
      body: body({ propertySlug: `missing-${suffix}` }),
    });
    expect(unknownProperty.status).toBe(404);
  });

  it("credits a play and returns the live limit snapshot", async () => {
    const res = await app.request(LEGACY_PATH, {
      method: "POST",
      headers: headers(`legacy-${suffix}-1`),
      body: body(),
    });
    expect(res.status).toBe(200);

    const play = (await res.json()) as LegacyPlay;
    expect(play.accountId).toBe(legacyAccountId);
    expect(play).toMatchObject({
      points: 21,
      gamesPlayed: 1,
      spentTodayCents: 2_100,
      remainingCents: 2_900,
      locked: false,
    });
    expect(play.eventId).toMatch(/^[0-9a-f-]{36}$/);

    const [wallet] = await db
      .select()
      .from(schema.loyaltyWallets)
      .where(eq(schema.loyaltyWallets.accountId, legacyAccountId));
    walletPoints = wallet?.points ?? -1;
    expect(walletPoints).toBe(21);
  });

  it("replays the same key without double-crediting", async () => {
    const res = await app.request(LEGACY_PATH, {
      method: "POST",
      headers: headers(`legacy-${suffix}-1`),
      body: body(),
    });
    expect(res.status).toBe(200);

    const replay = (await res.json()) as LegacyPlay;
    expect(replay).toMatchObject({
      points: 21,
      gamesPlayed: 1,
      spentTodayCents: 2_100,
      remainingCents: 2_900,
      locked: false,
    });

    const [wallet] = await db
      .select()
      .from(schema.loyaltyWallets)
      .where(eq(schema.loyaltyWallets.accountId, legacyAccountId));
    expect(wallet?.points).toBe(walletPoints);

    const ledger = await db
      .select()
      .from(schema.loyaltyLedger)
      .where(eq(schema.loyaltyLedger.accountId, legacyAccountId));
    expect(ledger).toHaveLength(1);
  });

  it("rejects a reused key with a different body", async () => {
    const res = await app.request(LEGACY_PATH, {
      method: "POST",
      headers: headers(`legacy-${suffix}-1`),
      body: body({ stakeCents: 1_000 }),
    });

    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe("invalid_state");
  });

  it("locks on the play that reaches the cap and blocks the next one", async () => {
    const capped = await app.request(LEGACY_PATH, {
      method: "POST",
      headers: headers(`legacy-${suffix}-2`),
      body: body({ stakeCents: 2_900, game: "Roulette" }),
    });
    expect(capped.status).toBe(200);

    const play = (await capped.json()) as LegacyPlay;
    expect(play).toMatchObject({
      points: 29,
      gamesPlayed: 2,
      spentTodayCents: 5_000,
      remainingCents: 0,
      locked: true,
    });

    const blocked = await app.request(LEGACY_PATH, {
      method: "POST",
      headers: headers(`legacy-${suffix}-3`),
      body: body({ stakeCents: 100, game: "Slots" }),
    });
    expect(blocked.status).toBe(409);
    const error = (await blocked.json()) as { error: { code: string; message: string } };
    expect(error.error.code).toBe("invalid_state");
    expect(error.error.message).toContain("locked");

    const [wallet] = await db
      .select()
      .from(schema.loyaltyWallets)
      .where(eq(schema.loyaltyWallets.accountId, legacyAccountId));
    expect(wallet?.points).toBe(50);
  });
});
