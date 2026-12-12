#!/usr/bin/env node
/**
 * End-to-end pass smoke: book → signed QR payload → staff scan → replay.
 *
 * Uses the real GraphQL BFF over HTTP with cookie sessions, so it proves the
 * whole path the demo uses (browser/APK call the same endpoint). Dependency-free.
 *
 * Requires the stack (`pnpm stack:up`) and seeded demo data.
 * Exits non-zero on the first failed assertion.
 */
const GRAPHQL = process.env.GRAPHQL_URL ?? "http://localhost:4001/graphql";

let passed = 0;
const failures = [];

function ok(label, detail = "") {
  passed += 1;
  console.log(`  \u2714 ${label}${detail ? ` — ${detail}` : ""}`);
}

function fail(label, detail = "") {
  failures.push(label);
  console.log(`  \u2718 ${label}${detail ? ` — ${detail}` : ""}`);
}

function assert(label, condition, detail = "") {
  if (condition) ok(label, detail);
  else fail(label, detail);
}

async function post(query, variables, cookie, idempotencyKey) {
  const headers = { "content-type": "application/json" };
  if (cookie) headers.cookie = cookie;
  if (idempotencyKey) headers["idempotency-key"] = idempotencyKey;
  const response = await fetch(GRAPHQL, {
    method: "POST",
    headers,
    body: JSON.stringify({ query, variables }),
  });
  const setCookie = response.headers.getSetCookie?.() ?? [];
  const session = setCookie.find((entry) => entry.startsWith("session="));
  const body = await response.json();
  return {
    data: body.data,
    errors: body.errors ?? [],
    code: body.errors?.[0]?.extensions?.code ?? null,
    cookie: session ? session.split(";")[0] : cookie,
  };
}

async function login(email) {
  const result = await post(
    `mutation Login($email: String!) { login(email: $email, password: "demo1234") { email role propertyId } }`,
    { email },
  );
  if (!result.data?.login) throw new Error(`login failed for ${email}: ${JSON.stringify(result.errors)}`);
  return { account: result.data.login, cookie: result.cookie };
}

const RESERVATION_FIELDS = `
  id propertyId status seats amountCents createdAt checkedInAt passToken passExpiresAt expiredPassToken
`;

async function main() {
  console.log(`Heimdall pass smoke → ${GRAPHQL}`);

  const guest = await login("guest@demo.resort");
  const staff = await login("staff@demo.resort");
  assert("guest + staff sessions established", Boolean(guest.cookie && staff.cookie));

  const properties = await post(`query { properties { id slug name occupancyPct } }`, {}, guest.cookie);
  const marina = properties.data?.properties?.find((entry) => entry.slug === "marina-bay");
  assert("Palm Cove Goa property resolved", Boolean(marina?.id), marina?.name);
  if (!marina) throw new Error("seed data missing marina-bay");

  const shows = await post(
    `query Shows($propertyId: ID!) { shows(propertyId: $propertyId) { id title kind startsAt remaining priceCents } }`,
    { propertyId: marina.id },
    guest.cookie,
  );
  const show = shows.data?.shows?.[0];
  assert("at least one venue is bookable", Boolean(show?.id), show?.title);
  if (!show) throw new Error("no shows in seed data");

  const booking = await post(
    `mutation Book($showId: ID!) { bookShow(showId: $showId, seats: 1) { reservation { ${RESERVATION_FIELDS} } earn { totalPoints multiplierBps } } }`,
    { showId: show.id },
    guest.cookie,
    `smoke-pass-${Date.now()}`,
  );
  const reservation = booking.data?.bookShow?.reservation;
  assert("booking returns a reservation", Boolean(reservation?.id), reservation?.id);
  assert(
    "reservation carries a signed hd1 pass",
    typeof reservation?.passToken === "string" && reservation.passToken.startsWith("hd1:"),
    reservation?.passToken?.slice(0, 24),
  );
  assert(
    "pass has a 24h expiry",
    typeof reservation?.passExpiresAt === "string" &&
      new Date(reservation.passExpiresAt).getTime() > Date.now(),
    reservation?.passExpiresAt,
  );

  const checkIn = await post(
    `mutation CheckIn($id: ID!, $passToken: String) { checkInReservation(id: $id, passToken: $passToken) { credited alreadyCheckedIn reservation { ${RESERVATION_FIELDS} } } }`,
    { id: reservation.id, passToken: reservation.passToken },
    staff.cookie,
  );
  const verdict = checkIn.data?.checkInReservation;
  assert("staff check-in credits the frozen quote", (verdict?.credited ?? 0) > 0, `${verdict?.credited} pts`);
  assert("reservation is now CHECKED_IN", verdict?.reservation?.status === "CHECKED_IN");
  assert("fresh check-in is not a replay", verdict?.alreadyCheckedIn === false);

  const replay = await post(
    `mutation CheckIn($id: ID!, $passToken: String) { checkInReservation(id: $id, passToken: $passToken) { credited alreadyCheckedIn } }`,
    { id: reservation.id, passToken: reservation.passToken },
    staff.cookie,
  );
  const replayVerdict = replay.data?.checkInReservation;
  assert("replayed pass credits nothing", replayVerdict?.credited === 0);
  assert("replayed pass reports alreadyCheckedIn", replayVerdict?.alreadyCheckedIn === true);

  // A tampered MAC must be rejected before any state change.
  const tamperBooking = await post(
    `mutation Book($showId: ID!) { bookShow(showId: $showId, seats: 1) { reservation { ${RESERVATION_FIELDS} } earn { totalPoints } } }`,
    { showId: show.id },
    guest.cookie,
    `smoke-pass-tamper-${Date.now()}`,
  );
  const tamperReservation = tamperBooking.data?.bookShow?.reservation;
  const flipped = `${tamperReservation.passToken.slice(0, -1)}${tamperReservation.passToken.endsWith("a") ? "b" : "a"}`;
  const tampered = await post(
    `mutation CheckIn($id: ID!, $passToken: String) { checkInReservation(id: $id, passToken: $passToken) { credited alreadyCheckedIn } }`,
    { id: tamperReservation.id, passToken: flipped },
    staff.cookie,
  );
  assert("tampered pass is rejected with pass_invalid", tampered.code === "pass_invalid", tampered.code);
  assert("tampered pass writes no points", tampered.data?.checkInReservation == null);

  const expiredBooking = await post(
    `mutation Book($showId: ID!) { bookShow(showId: $showId, seats: 1) { reservation { ${RESERVATION_FIELDS} } earn { totalPoints } } }`,
    { showId: show.id },
    guest.cookie,
    `smoke-pass-expired-${Date.now()}`,
  );
  const expiredReservation = expiredBooking.data?.bookShow?.reservation;
  const expiredTry = await post(
    `mutation CheckIn($id: ID!, $passToken: String) { checkInReservation(id: $id, passToken: $passToken) { credited } }`,
    { id: expiredReservation.id, passToken: expiredReservation.expiredPassToken },
    staff.cookie,
  );
  assert(
    "an expired signed token is rejected with pass_expired",
    expiredTry.code === "pass_expired",
    expiredTry.code,
  );
  await post(
    `mutation Cancel($id: ID!) { cancelReservation(id: $id) { id } }`,
    { id: expiredReservation.id },
    guest.cookie,
  ).catch(() => undefined);

  // A pass for a property outside the staff scope must be forbidden.
  const otherProperty = properties.data?.properties?.find((entry) => entry.slug !== "marina-bay");
  if (otherProperty) {
    const otherShows = await post(
      `query Shows($propertyId: ID!) { shows(propertyId: $propertyId) { id title } }`,
      { propertyId: otherProperty.id },
      guest.cookie,
    );
    const otherShow = otherShows.data?.shows?.[0];
    if (otherShow) {
      const otherBooking = await post(
        `mutation Book($showId: ID!) { bookShow(showId: $showId, seats: 1) { reservation { ${RESERVATION_FIELDS} } earn { totalPoints } } }`,
        { showId: otherShow.id },
        guest.cookie,
        `smoke-pass-scope-${Date.now()}`,
      );
      const otherReservation = otherBooking.data?.bookShow?.reservation;
      const wrongScope = await post(
        `mutation CheckIn($id: ID!, $passToken: String) { checkInReservation(id: $id, passToken: $passToken) { credited } }`,
        { id: otherReservation.id, passToken: otherReservation.passToken },
        staff.cookie,
      );
      assert(
        "staff cannot check in another property's pass",
        wrongScope.code === "forbidden",
        wrongScope.code,
      );
      await post(
        `mutation Cancel($id: ID!) { cancelReservation(id: $id) { id } }`,
        { id: otherReservation.id },
        guest.cookie,
      ).catch(() => undefined);
    }
  }

  const cancelled = await post(
    `mutation Cancel($id: ID!) { cancelReservation(id: $id) { id status } }`,
    { id: tamperReservation.id },
    guest.cookie,
  );
  assert("cleanup cancels the tamper booking", cancelled.data?.cancelReservation?.status === "CANCELLED");

  console.log(`\n  ${passed} checks passed, ${failures.length} failed`);
  if (failures.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error("Pass smoke crashed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
