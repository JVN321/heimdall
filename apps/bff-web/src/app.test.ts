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

const PLAY_FORECAST = `query PlayForecast {
  playForecast {
    spendRateCentsPerHour rateWindowMinutes spentTodayCents dailyCapCents remainingCents
    minutesToCap projectedCapAt additionalPointsAtCap projectedPoints projectedTier
    currentTier nextTier pointsToNextTier averageVisitPoints estimatedVisitsToNextTier
  }
}`;

const PERKS = `query Perks { perks { id name pointCost } }`;

const REDEEM_PERK = `mutation RedeemPerk($perkId: ID!) {
  redeemPerk(perkId: $perkId) {
    perk { id name pointCost }
    wallet { points }
    pointsSpent
    voucher {
      id perkId perkName description category pointCost propertyId propertyName memberName
      token expiresAt status redeemedAt
    }
  }
}`;

const PERK_VOUCHERS = `query PerkVouchers {
  perkVouchers {
    id perkId perkName description category pointCost propertyId propertyName memberName
    token expiresAt status redeemedAt
  }
}`;

const REDEEM_PERK_VOUCHER = `mutation RedeemPerkVoucher($token: String!) {
  redeemPerkVoucher(token: $token) {
    voucher { id perkId perkName status expiresAt redeemedAt }
    alreadyRedeemed
  }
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
type PlayForecastData = {
  playForecast: {
    spendRateCentsPerHour: number;
    rateWindowMinutes: number;
    spentTodayCents: number;
    dailyCapCents: number | null;
    remainingCents: number | null;
    minutesToCap: number | null;
    projectedCapAt: string | null;
    additionalPointsAtCap: number | null;
    projectedPoints: number | null;
    projectedTier: string | null;
    currentTier: string;
    nextTier: string | null;
    pointsToNextTier: number;
    averageVisitPoints: number;
    estimatedVisitsToNextTier: number | null;
  };
};

type PerkVoucherItem = {
  id: string;
  perkId: string;
  perkName: string;
  description: string;
  category: string;
  pointCost: number;
  propertyId: string | null;
  propertyName: string | null;
  memberName: string;
  token: string;
  expiresAt: string;
  status: string;
  redeemedAt: string | null;
};

type PerksData = { perks: Array<{ id: string; name: string; pointCost: number }> };
type RedeemPerkData = {
  redeemPerk: {
    perk: { id: string; name: string; pointCost: number };
    wallet: { points: number };
    pointsSpent: number;
    voucher: PerkVoucherItem;
  };
};
type PerkVouchersData = { perkVouchers: PerkVoucherItem[] };
type RedeemPerkVoucherData = {
  redeemPerkVoucher: {
    voucher: {
      id: string;
      perkId: string;
      perkName: string;
      status: string;
      expiresAt: string;
      redeemedAt: string | null;
    };
    alreadyRedeemed: boolean;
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

  it("lists the group loyalty ladder for a signed-in member", async () => {
    const { body } = await gql<{
      loyaltyTiers: Array<{ name: string; minTierCredits: number; memberCount: number }>;
    }>(`query { loyaltyTiers { id name minTierCredits memberCount } }`, {}, { cookie });

    expect(body.errors).toBeUndefined();
    expect(body.data?.loyaltyTiers.map((tier) => tier.name)).toEqual([
      "SILVER",
      "GOLD",
      "PLATINUM",
      "CHAIRMAN",
    ]);
    expect(body.data?.loyaltyTiers.map((tier) => tier.minTierCredits)).toEqual([
      0, 25_000, 75_000, 200_000,
    ]);
    expect(body.data?.loyaltyTiers.find((tier) => tier.name === "GOLD")?.memberCount).toBe(1);
  });

  it("lets admins edit the ladder but not guests", async () => {
    const guestAttempt = await gql<{ createLoyaltyTier: { id: string } }>(
      `mutation { createLoyaltyTier(name: "Probe", minTierCredits: 999000) { id } }`,
      {},
      { cookie },
    );
    expect(guestAttempt.body.errors?.[0]?.extensions?.code).toBe("forbidden");

    const padmin = await gql<LoginData>(LOGIN, {
      email: "padmin@demo.resort",
      password: "demo1234",
    });
    const padminCookie = padmin.response.headers.get("set-cookie")?.split(";")[0] ?? "";
    expect(padminCookie).not.toBe("");

    const padminCreate = await gql<{
      createLoyaltyTier: { id: string; name: string; minTierCredits: number };
    }>(
      `mutation { createLoyaltyTier(name: "Probe Padmin", minTierCredits: 998000) {
        id name minTierCredits
      } }`,
      {},
      { cookie: padminCookie },
    );
    expect(padminCreate.body.errors).toBeUndefined();
    expect(padminCreate.body.data?.createLoyaltyTier.name).toBe("PROBE PADMIN");
    const padminTierId = padminCreate.body.data?.createLoyaltyTier.id;
    if (!padminTierId) throw new Error("property admin createLoyaltyTier returned no id");

    const padminUpdate = await gql<{ updateLoyaltyTier: { minTierCredits: number } }>(
      `mutation Update($id: ID!) { updateLoyaltyTier(tierId: $id, minTierCredits: 998500) { minTierCredits } }`,
      { id: padminTierId },
      { cookie: padminCookie },
    );
    expect(padminUpdate.body.errors).toBeUndefined();
    expect(padminUpdate.body.data?.updateLoyaltyTier.minTierCredits).toBe(998_500);

    const padminDelete = await gql<{ deleteLoyaltyTier: boolean }>(
      `mutation Delete($id: ID!) { deleteLoyaltyTier(tierId: $id) }`,
      { id: padminTierId },
      { cookie: padminCookie },
    );
    expect(padminDelete.body.data?.deleteLoyaltyTier).toBe(true);

    const admin = await gql<LoginData>(LOGIN, {
      email: "admin@demo.resort",
      password: "demo1234",
    });
    const adminCookie = admin.response.headers.get("set-cookie")?.split(";")[0] ?? "";
    expect(adminCookie).not.toBe("");

    const created = await gql<{
      createLoyaltyTier: { id: string; name: string; minTierCredits: number };
    }>(
      `mutation { createLoyaltyTier(name: "probe", minTierCredits: 999000) {
        id name minTierCredits memberCount
      } }`,
      {},
      { cookie: adminCookie },
    );
    expect(created.body.errors).toBeUndefined();
    expect(created.body.data?.createLoyaltyTier.name).toBe("PROBE");
    expect(created.body.data?.createLoyaltyTier.minTierCredits).toBe(999_000);

    const tierId = created.body.data?.createLoyaltyTier.id;
    if (!tierId) throw new Error("createLoyaltyTier returned no id");
    const deleted = await gql<{ deleteLoyaltyTier: boolean }>(
      `mutation Delete($id: ID!) { deleteLoyaltyTier(tierId: $id) }`,
      { id: tierId },
      { cookie: adminCookie },
    );
    expect(deleted.body.data?.deleteLoyaltyTier).toBe(true);
  });

  it("keeps the locked-member list and unlock mutation staff-only", async () => {
    const locks = await gql<{ memberLocks: Array<{ accountId: string }> }>(
      `query { memberLocks { accountId } }`,
      {},
      { cookie },
    );
    expect(locks.body.errors?.[0]?.extensions?.code).toBe("forbidden");

    const unlock = await gql<{ unlockMember: { accountId: string } }>(
      `mutation Unlock($id: ID!) { unlockMember(accountId: $id) { accountId locked } }`,
      { id: randomUUID() },
      { cookie },
    );
    expect(unlock.body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });

  it("returns insufficient_funds when the stored-value balance is short", async () => {
    const email = `broke-${randomUUID()}@demo.resort`;
    const signup = await gql<{ signUp: { id: string; role: string } }>(
      `mutation SignUp($email: String!, $password: String!, $displayName: String!) {
        signUp(email: $email, password: $password, displayName: $displayName) { id role }
      }`,
      { email, password: "demo1234", displayName: "Broke Guest" },
    );
    expect(signup.body.errors).toBeUndefined();
    const signupCookie = signup.response.headers.get("set-cookie")?.split(";")[0] ?? "";
    expect(signupCookie).not.toBe("");

    const spend = await gql<{ simulateSpend: { spentTodayCents: number } }>(
      `mutation { simulateSpend(amountCents: 1000) { spentTodayCents } }`,
      {},
      { cookie: signupCookie, "idempotency-key": `broke:${email}` },
    );
    expect(spend.body.errors?.[0]?.extensions?.code).toBe("insufficient_funds");

    const limits = await gql<{ limits: { spentTodayCents: number; locked: boolean } }>(
      `query { limits { spentTodayCents locked } }`,
      {},
      { cookie: signupCookie },
    );
    expect(limits.body.errors).toBeUndefined();
    expect(limits.body.data?.limits.spentTodayCents).toBe(0);
    expect(limits.body.data?.limits.locked).toBe(false);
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

  it("forecasts pace, cap and tier for a signed-in member and rejects anonymous callers", async () => {
    const anonymous = await gql<PlayForecastData>(PLAY_FORECAST);
    expect(anonymous.body.data?.playForecast ?? null).toBeNull();
    expect(anonymous.body.errors?.[0]?.extensions?.code).toBe("unauthorized");

    const email = `forecast-${randomUUID()}@demo.resort`;
    const signup = await gql<{ signUp: { id: string } }>(
      `mutation SignUp($email: String!, $password: String!, $displayName: String!) {
        signUp(email: $email, password: $password, displayName: $displayName) { id }
      }`,
      { email, password: "demo1234", displayName: "Forecast Guest" },
    );
    expect(signup.body.errors).toBeUndefined();
    const memberCookie = signup.response.headers.get("set-cookie")?.split(";")[0] ?? "";
    expect(memberCookie).not.toBe("");

    const limits = await gql<{ setLimits: { dailyCapCents: number | null } }>(
      `mutation { setLimits(dailyCapCents: 50000) { dailyCapCents } }`,
      {},
      { cookie: memberCookie },
    );
    expect(limits.body.errors).toBeUndefined();
    expect(limits.body.data?.setLimits.dailyCapCents).toBe(50_000);

    const topup = await gql<{ topUp: { cashBalanceCents: number } }>(
      `mutation { topUp(amountCents: 100000) { cashBalanceCents } }`,
      {},
      { cookie: memberCookie, "idempotency-key": `forecast-topup:${email}` },
    );
    expect(topup.body.errors).toBeUndefined();
    expect(topup.body.data?.topUp.cashBalanceCents).toBe(100_000);

    const spend = await gql<{ simulateSpend: { spentTodayCents: number } }>(
      `mutation { simulateSpend(amountCents: 2000) { spentTodayCents } }`,
      {},
      { cookie: memberCookie, "idempotency-key": `forecast-spend:${email}` },
    );
    expect(spend.body.errors).toBeUndefined();
    expect(spend.body.data?.simulateSpend.spentTodayCents).toBe(2_000);

    const forecast = await gql<PlayForecastData>(PLAY_FORECAST, {}, { cookie: memberCookie });
    expect(forecast.body.errors).toBeUndefined();
    expect(forecast.body.data?.playForecast).toMatchObject({
      // Only the simulator debit is in the rate window.
      spendRateCentsPerHour: 2_000,
      rateWindowMinutes: 60,
      spentTodayCents: 2_000,
      dailyCapCents: 50_000,
      remainingCents: 48_000,
      minutesToCap: 1_440,
      additionalPointsAtCap: 480,
      projectedPoints: 480,
      projectedTier: "SILVER",
      currentTier: "SILVER",
      nextTier: "GOLD",
      pointsToNextTier: 25_000,
      averageVisitPoints: 0,
      estimatedVisitsToNextTier: null,
    });
    expect(forecast.body.data?.playForecast.projectedCapAt).toEqual(expect.any(String));
  });

  /**
   * Mutates the demo guest: Dining Credit can be redeemed once per member
   * (`(account_id, perk_id)` is unique), so the full issuance path needs a
   * fresh `pnpm db:reset && pnpm db:seed`. A rerun against the same database
   * skips rather than failing on the replay guard.
   */
  it("issues, lists and validates a perk voucher exactly once", async (ctx) => {
    const before = await gql<PerkVouchersData>(PERK_VOUCHERS, {}, { cookie });
    expect(before.body.errors).toBeUndefined();
    if (before.body.data?.perkVouchers.some((voucher) => voucher.perkName === "Dining Credit")) {
      ctx.skip();
      return;
    }

    const perks = await gql<PerksData>(PERKS, {}, { cookie });
    const diningCredit = perks.body.data?.perks.find((perk) => perk.name === "Dining Credit");
    if (!diningCredit) throw new Error("Dining Credit was not seeded");

    const redeem = await gql<RedeemPerkData>(REDEEM_PERK, { perkId: diningCredit.id }, { cookie });
    expect(redeem.body.errors).toBeUndefined();
    const redeemed = redeem.body.data?.redeemPerk;
    if (!redeemed) throw new Error("redeemPerk returned no data");
    const voucher = redeemed.voucher;

    expect(voucher.token.startsWith("hp1:")).toBe(true);
    expect(voucher).toMatchObject({
      perkId: diningCredit.id,
      perkName: "Dining Credit",
      category: "DINING",
      pointCost: 3_000,
      propertyId: null,
      propertyName: null,
      memberName: "Aarav Sharma",
      status: "ISSUED",
      redeemedAt: null,
    });
    expect(redeemed.pointsSpent).toBe(3_000);
    expect(redeemed.wallet.points).toBe(9_400);

    const listed = await gql<PerkVouchersData>(PERK_VOUCHERS, {}, { cookie });
    expect(listed.body.errors).toBeUndefined();
    expect(listed.body.data?.perkVouchers).toHaveLength(1);
    expect(listed.body.data?.perkVouchers[0]).toMatchObject({
      id: voucher.id,
      token: voucher.token,
      status: "ISSUED",
    });

    const staff = await gql<LoginData>(LOGIN, {
      email: "staff@demo.resort",
      password: "demo1234",
    });
    const staffCookie = staff.response.headers.get("set-cookie")?.split(";")[0] ?? "";
    expect(staffCookie).not.toBe("");

    const validated = await gql<RedeemPerkVoucherData>(
      REDEEM_PERK_VOUCHER,
      { token: voucher.token },
      { cookie: staffCookie },
    );
    expect(validated.body.errors).toBeUndefined();
    expect(validated.body.data?.redeemPerkVoucher.alreadyRedeemed).toBe(false);
    expect(validated.body.data?.redeemPerkVoucher.voucher).toMatchObject({
      id: voucher.id,
      perkName: "Dining Credit",
      status: "REDEEMED",
    });
    expect(validated.body.data?.redeemPerkVoucher.voucher.redeemedAt).toEqual(expect.any(String));

    const replay = await gql<RedeemPerkVoucherData>(
      REDEEM_PERK_VOUCHER,
      { token: voucher.token },
      { cookie: staffCookie },
    );
    expect(replay.body.errors).toBeUndefined();
    expect(replay.body.data?.redeemPerkVoucher.alreadyRedeemed).toBe(true);
    expect(replay.body.data?.redeemPerkVoucher.voucher.status).toBe("REDEEMED");

    const tampered = `${voucher.token.slice(0, -1)}${voucher.token.endsWith("a") ? "b" : "a"}`;
    const invalid = await gql<RedeemPerkVoucherData>(
      REDEEM_PERK_VOUCHER,
      { token: tampered },
      { cookie: staffCookie },
    );
    expect(invalid.body.errors?.[0]?.extensions?.code).toBe("perk_invalid");

    const after = await gql<PerkVouchersData>(PERK_VOUCHERS, {}, { cookie });
    expect(after.body.data?.perkVouchers[0]?.status).toBe("REDEEMED");

    const guestValidate = await gql<RedeemPerkVoucherData>(
      REDEEM_PERK_VOUCHER,
      { token: voucher.token },
      { cookie },
    );
    expect(guestValidate.body.errors?.[0]?.extensions?.code).toBe("forbidden");
  });
});

type CacheLogShape = { cache: "hit" | "miss"; key: string };

function isCacheLog(value: unknown): value is CacheLogShape {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (record.cache === "hit" || record.cache === "miss") && typeof record.key === "string";
}
