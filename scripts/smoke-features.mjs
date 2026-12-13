#!/usr/bin/env node
/**
 * Feature smoke for the completion wave (F1–F3).
 *
 * Proves the checklist's "does not exist" rows are now real:
 *   sign-up → team member creation → scoped admin rules → venue creation →
 *   booking the new venue → staff check-in.
 *
 * Requires `pnpm stack:up` and seeded demo data. Dependency-free.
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

async function post(query, variables, cookie, key) {
  const headers = { "content-type": "application/json" };
  if (cookie) headers.cookie = cookie;
  if (key) headers["idempotency-key"] = key;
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
    code: body.errors?.[0]?.extensions?.code ?? null,
    message: body.errors?.[0]?.message ?? null,
    cookie: session ? session.split(";")[0] : cookie,
  };
}

async function signUp(email, name) {
  const result = await post(
    `mutation SignUp($email:String!,$password:String!,$displayName:String!) {
      signUp(email:$email, password:$password, displayName:$displayName) {
        id email displayName role propertyId
      }
    }`,
    { email, password: "feature1234", displayName: name },
  );
  return result;
}

async function login(email, password = "demo1234") {
  const result = await post(
    `mutation Login($email:String!,$password:String!) {
      login(email:$email, password:$password) { id email role propertyId }
    }`,
    { email, password },
  );
  return { ...result, account: result.data?.login ?? null };
}

const TEAM_FIELDS = `id email displayName role propertyId status createdAt`;
const SHOW_FIELDS = `id title kind startsAt remaining priceCents propertyId`;

async function main() {
  console.log(`Heimdall feature smoke → ${GRAPHQL}`);
  const stamp = Date.now();
  const newGuestEmail = `signup-${stamp}@demo.resort`;
  const newStaffEmail = `staff-${stamp}@demo.resort`;
  const newAdminEmail = `admin-${stamp}@demo.resort`;

  // F1 — public sign-up creates a guest + wallet + session.
  const signup = await signUp(newGuestEmail, "Sam Signup");
  assert("sign-up returns an account", Boolean(signup.data?.signUp?.id), newGuestEmail);
  assert("sign-up role is GUEST", signup.data?.signUp?.role === "GUEST");
  assert("sign-up sets a session cookie", Boolean(signup.cookie), signup.cookie ? "cookie" : "none");
  const guestCookie = signup.cookie;

  const duplicate = await signUp(newGuestEmail, "Sam Again");
  assert("duplicate sign-up is rejected", duplicate.code === "invalid_state", duplicate.code);

  const guestMe = await post(`query { me { id role email } }`, {}, guestCookie);
  assert("sign-up session is authenticated", guestMe.data?.me?.email === newGuestEmail);

  const topUpKey = `feature-topup-${stamp}`;
  const topUp = await post(
    `mutation { topUp(amountCents: 20000) { cashBalanceCents amountCents } }`,
    {},
    guestCookie,
    topUpKey,
  );
  assert("stored-value top-up credits cash", topUp.data?.topUp?.cashBalanceCents === 20000);
  const topUpReplay = await post(
    `mutation { topUp(amountCents: 20000) { cashBalanceCents } }`,
    {},
    guestCookie,
    topUpKey,
  );
  assert("top-up replays without double-crediting", topUpReplay.data?.topUp?.cashBalanceCents === 20000);

  await post(`mutation { setLimits(dailyCapCents: 0) { dailyCapCents } }`, {}, guestCookie);
  const blockedTopUp = await post(
    `mutation { topUp(amountCents: 1000) { cashBalanceCents } }`,
    {},
    guestCookie,
    `feature-topup-blocked-${stamp}`,
  );
  assert("top-up is blocked at the group-wide cap", blockedTopUp.code === "invalid_state", blockedTopUp.code);
  await post(`mutation { setLimits(dailyCapCents: 50000) { dailyCapCents } }`, {}, guestCookie);

  // F2 — team management, scoped.
  const group = await login("admin@demo.resort");
  const padmin = await login("padmin@demo.resort");
  const staff = await login("staff@demo.resort");
  assert("property admin seed login works", padmin.account?.role === "PROPERTY_ADMIN");
  assert("group admin login works", group.account?.role === "GROUP_ADMIN");

  const props = await post(
    `query { properties { id slug name } }`,
    {},
    group.cookie,
  );
  const marina = props.data?.properties?.find((entry) => entry.slug === "marina-bay");
  const riverbend = props.data?.properties?.find((entry) => entry.slug === "riverbend");
  assert("seeded properties resolve", Boolean(marina?.id && riverbend?.id));

  // Configurable tier ladder: the group admin manages it; property admins and guests cannot.
  const TIER_FIELDS = `id name minTierCredits memberCount`;
  const tierDefaults = await post(
    `query { loyaltyTiers { ${TIER_FIELDS} } }`,
    {},
    group.cookie,
  );
  assert(
    "tier ladder starts with the four defaults",
    (tierDefaults.data?.loyaltyTiers ?? []).length === 4,
    `${(tierDefaults.data?.loyaltyTiers ?? []).length} tiers`,
  );

  const createTier = await post(
    `mutation CreateTier($name:String!,$min:Int!) {
      createLoyaltyTier(name:$name, minTierCredits:$min) { ${TIER_FIELDS} }
    }`,
    { name: "Diamond", min: 150_000 },
    group.cookie,
  );
  const customTier = createTier.data?.createLoyaltyTier;
  assert(
    "group admin adds a tier",
    customTier?.name === "DIAMOND" && customTier?.minTierCredits === 150_000,
    createTier.code ?? customTier?.name ?? "",
  );

  const duplicateTier = await post(
    `mutation CreateTier($name:String!,$min:Int!) {
      createLoyaltyTier(name:$name, minTierCredits:$min) { id }
    }`,
    { name: "Gold2", min: 25_000 },
    group.cookie,
  );
  assert("duplicate tier threshold is rejected", duplicateTier.code === "invalid_state", duplicateTier.code);

  const updateTier = await post(
    `mutation UpdateTier($id:ID!,$name:String,$min:Int) {
      updateLoyaltyTier(tierId:$id, name:$name, minTierCredits:$min) { ${TIER_FIELDS} }
    }`,
    { id: customTier?.id, name: "Obsidian", min: 150_000 },
    padmin.cookie,
  );
  assert(
    "property admin renames a tier",
    updateTier.data?.updateLoyaltyTier?.name === "OBSIDIAN",
    updateTier.code ?? "",
  );

  const lowestTier = (tierDefaults.data?.loyaltyTiers ?? []).find((tier) => tier.minTierCredits === 0);
  const deleteLowest = await post(
    `mutation($id:ID!) { deleteLoyaltyTier(tierId:$id) }`,
    { id: lowestTier?.id },
    group.cookie,
  );
  assert("the starting tier cannot be deleted", deleteLowest.code === "invalid_state", deleteLowest.code);

  const deleteTier = await post(
    `mutation($id:ID!) { deleteLoyaltyTier(tierId:$id) }`,
    { id: customTier?.id },
    group.cookie,
  );
  assert("group admin removes a tier", deleteTier.data?.deleteLoyaltyTier === true, deleteTier.code ?? "");

  const guestTierWrite = await post(
    `mutation CreateTier($name:String!,$min:Int!) {
      createLoyaltyTier(name:$name, minTierCredits:$min) { id }
    }`,
    { name: "GuestTier", min: 300_000 },
    guestCookie,
  );
  assert("guests cannot edit the tier ladder", guestTierWrite.code === "forbidden", guestTierWrite.code);

  // Cash spend simulator debits stored value and is idempotent.
  const spendKey = `feature-spend-${stamp}`;
  const spend = await post(
    `mutation Spend($amount:Int!) { simulateSpend(amountCents:$amount) { spentTodayCents locked } }`,
    { amount: 1_000 },
    guestCookie,
    spendKey,
  );
  assert(
    "spend simulator records the cap spend",
    spend.data?.simulateSpend?.spentTodayCents === 1_000,
    spend.code ?? "",
  );
  const spendReplay = await post(
    `mutation Spend($amount:Int!) { simulateSpend(amountCents:$amount) { spentTodayCents locked } }`,
    { amount: 1_000 },
    guestCookie,
    spendKey,
  );
  assert(
    "spend replay does not double-count",
    spendReplay.data?.simulateSpend?.spentTodayCents === 1_000,
    spendReplay.code ?? "",
  );
  const walletAfterSpend = await post(
    `query { wallet { cashBalanceCents tier } }`,
    {},
    guestCookie,
  );
  assert(
    "spend debits the cash balance",
    walletAfterSpend.data?.wallet?.cashBalanceCents === 19_000,
    `₹${(walletAfterSpend.data?.wallet?.cashBalanceCents ?? 0) / 100}`,
  );

  const forecast = await post(
    `query { playForecast {
      spendRateCentsPerHour rateWindowMinutes minutesToCap additionalPointsAtCap
      projectedPoints projectedTier currentTier nextTier pointsToNextTier
      averageVisitPoints estimatedVisitsToNextTier
    } }`,
    {},
    guestCookie,
  );
  const pace = forecast.data?.playForecast;
  assert(
    "forecast projects the cap and points from the last hour",
    pace?.spendRateCentsPerHour === 1_000 &&
      pace?.minutesToCap === 2_940 &&
      pace?.additionalPointsAtCap === 490 &&
      pace?.pointsToNextTier === 25_000,
    `${pace?.spendRateCentsPerHour ?? "?"}¢/h · ${pace?.minutesToCap ?? "?"}m · +${pace?.additionalPointsAtCap ?? "?"} pts`,
  );

  const brokeSpend = await post(
    `mutation { simulateSpend(amountCents: 500000) { spentTodayCents } }`,
    {},
    guestCookie,
    `feature-spend-broke-${stamp}`,
  );
  assert("spend above the cash balance is typed", brokeSpend.code === "insufficient_funds", brokeSpend.code);

  await post(`mutation { setLimits(dailyCapCents: 5000) { dailyCapCents } }`, {}, guestCookie);
  const lockSpend = await post(
    `mutation { simulateSpend(amountCents: 4000) { spentTodayCents locked } }`,
    {},
    guestCookie,
    `feature-spend-lock-${stamp}`,
  );
  assert(
    "reaching the cap sets the server lock",
    lockSpend.data?.simulateSpend?.locked === true,
    lockSpend.code ?? "",
  );

  const lockedForecast = await post(
    `query { playForecast { minutesToCap projectedCapAt additionalPointsAtCap } }`,
    {},
    guestCookie,
  );
  assert(
    "forecast reports a reached cap as zero minutes",
    lockedForecast.data?.playForecast?.minutesToCap === 0 &&
      lockedForecast.data?.playForecast?.additionalPointsAtCap === 0,
    lockedForecast.code ?? "",
  );

  const guestLocks = await post(`query { memberLocks { accountId } }`, {}, guestCookie);
  assert("guests cannot list member locks", guestLocks.code === "forbidden", guestLocks.code);

  const lockedList = await post(
    `query { memberLocks { accountId displayName email locked spentTodayCents } }`,
    {},
    staff.cookie,
  );
  const lockedGuest = (lockedList.data?.memberLocks ?? []).find(
    (member) => member.accountId === signup.data?.signUp?.id,
  );
  assert("staff sees the locked member", lockedGuest?.accountId === signup.data?.signUp?.id, lockedList.code ?? "");

  const unlock = await post(
    `mutation($id:ID!) { unlockMember(accountId:$id) { locked spentTodayCents } }`,
    { id: signup.data?.signUp?.id },
    staff.cookie,
  );
  assert(
    "staff unlocks the member",
    unlock.data?.unlockMember?.locked === false && unlock.data?.unlockMember?.spentTodayCents === 0,
    unlock.code ?? "",
  );
  const clearedLimits = await post(
    `query { limits { locked spentTodayCents } }`,
    {},
    guestCookie,
  );
  assert(
    "unlock clears the guest lock and today's spend",
    clearedLimits.data?.limits?.locked === false && clearedLimits.data?.limits?.spentTodayCents === 0,
    clearedLimits.code ?? "",
  );
  await post(`mutation { setLimits(dailyCapCents: 50000) { dailyCapCents } }`, {}, guestCookie);

  const createdStaff = await post(
    `mutation Create($email:String!,$password:String!,$name:String!,$role:AccountRole!,$propertyId:ID!) {
      createTeamMember(email:$email, password:$password, displayName:$name, role:$role, propertyId:$propertyId) {
        ${TEAM_FIELDS}
      }
    }`,
    {
      email: newStaffEmail,
      password: "feature1234",
      name: "Temp Front Desk",
      role: "STAFF",
      propertyId: marina.id,
    },
    padmin.cookie,
  );
  assert(
    "property admin creates staff at own property",
    createdStaff.data?.createTeamMember?.email === newStaffEmail,
    createdStaff.code ?? "",
  );
  const newStaff = await login(newStaffEmail, "feature1234");
  assert("new staff can sign in", newStaff.account?.role === "STAFF");

  const crossProperty = await post(
    `mutation Create($email:String!,$password:String!,$name:String!,$role:AccountRole!,$propertyId:ID!) {
      createTeamMember(email:$email, password:$password, displayName:$name, role:$role, propertyId:$propertyId) { id }
    }`,
    {
      email: `cross-${stamp}@demo.resort`,
      password: "feature1234",
      name: "Cross Property",
      role: "STAFF",
      propertyId: riverbend.id,
    },
    padmin.cookie,
  );
  assert("property admin cannot create staff elsewhere", crossProperty.code === "forbidden", crossProperty.code);

  const escalate = await post(
    `mutation Create($email:String!,$password:String!,$name:String!,$role:AccountRole!,$propertyId:ID!) {
      createTeamMember(email:$email, password:$password, displayName:$name, role:$role, propertyId:$propertyId) { ${TEAM_FIELDS} }
    }`,
    {
      email: newAdminEmail,
      password: "feature1234",
      name: "Escalated Admin",
      role: "PROPERTY_ADMIN",
      propertyId: marina.id,
    },
    padmin.cookie,
  );
  assert("property admin cannot create another admin", escalate.code === "forbidden", escalate.code);

  const groupAdminCreate = await post(
    `mutation Create($email:String!,$password:String!,$name:String!,$role:AccountRole!,$propertyId:ID!) {
      createTeamMember(email:$email, password:$password, displayName:$name, role:$role, propertyId:$propertyId) { ${TEAM_FIELDS} }
    }`,
    {
      email: newAdminEmail,
      password: "feature1234",
      name: "Riverbend Admin",
      role: "PROPERTY_ADMIN",
      propertyId: riverbend.id,
    },
    group.cookie,
  );
  assert(
    "group admin creates a property admin",
    groupAdminCreate.data?.createTeamMember?.email === newAdminEmail,
    groupAdminCreate.code ??
      `${groupAdminCreate.data?.createTeamMember?.email ?? "no member"} vs ${newAdminEmail}`,
  );

  const team = await post(`query { team { ${TEAM_FIELDS} } }`, {}, padmin.cookie);
  const ownTeam = team.data?.team ?? [];
  assert(
    "property admin team list is scoped to own property",
    ownTeam.length > 0 && ownTeam.every((member) => member.propertyId === marina.id),
    `${ownTeam.length} members`,
  );
  assert("team list never contains guests", ownTeam.every((member) => member.role !== "GUEST"));

  const staffCreate = await post(
    `mutation Create($email:String!,$password:String!,$name:String!,$role:AccountRole!,$propertyId:ID!) {
      createTeamMember(email:$email, password:$password, displayName:$name, role:$role, propertyId:$propertyId) { id }
    }`,
    {
      email: `nope-${stamp}@demo.resort`,
      password: "feature1234",
      name: "No Permission",
      role: "STAFF",
      propertyId: marina.id,
    },
    staff.cookie,
  );
  assert("staff cannot manage the team", staffCreate.code === "forbidden", staffCreate.code);

  const deactivate = await post(
    `mutation($id:ID!,$active:Boolean!) { setTeamMemberActive(accountId:$id, active:$active) { id status } }`,
    { id: createdStaff.data.createTeamMember.id, active: false },
    padmin.cookie,
  );
  assert(
    "property admin suspends the new staff member",
    deactivate.data?.setTeamMemberActive?.status === "SUSPENDED",
    deactivate.code ?? "",
  );
  const suspendedLogin = await login(newStaffEmail, "feature1234");
  assert("suspended staff cannot sign in", suspendedLogin.account == null);

  // F3 — venue creation.
  const startsAt = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();
  const createdVenue = await post(
    `mutation Create($propertyId:ID!,$title:String!,$kind:VenueKind!,$startsAt:DateTime!,$capacity:Int!,$priceCents:Int!) {
      createVenue(propertyId:$propertyId, title:$title, kind:$kind, startsAt:$startsAt, capacity:$capacity, priceCents:$priceCents) {
        ${SHOW_FIELDS}
      }
    }`,
    {
      propertyId: marina.id,
      title: `Feature Night ${stamp}`,
      kind: "SHOW",
      startsAt,
      capacity: 40,
      priceCents: 9_000,
    },
    padmin.cookie,
  );
  const venue = createdVenue.data?.createVenue;
  assert("property admin creates a venue", venue?.title?.startsWith("Feature Night"), createdVenue.code ?? "");
  assert("new venue starts at full capacity", venue?.remaining === 40);

  const shows = await post(
    `query($p:ID!) { shows(propertyId:$p) { ${SHOW_FIELDS} } }`,
    { p: marina.id },
    guestCookie,
  );
  assert(
    "new venue appears in the public list",
    (shows.data?.shows ?? []).some((entry) => entry.id === venue.id),
  );

  const staffVenue = await post(
    `mutation Create($propertyId:ID!,$title:String!,$kind:VenueKind!,$startsAt:DateTime!,$capacity:Int!,$priceCents:Int!) {
      createVenue(propertyId:$propertyId, title:$title, kind:$kind, startsAt:$startsAt, capacity:$capacity, priceCents:$priceCents) { id }
    }`,
    {
      propertyId: marina.id,
      title: `Staff Venue ${stamp}`,
      kind: "SHOW",
      startsAt,
      capacity: 10,
      priceCents: 1000,
    },
    staff.cookie,
  );
  assert("staff hosts an event at own property", Boolean(staffVenue.data?.createVenue?.id), staffVenue.code ?? "");

  const staffDeleteVenue = await post(
    `mutation Delete($id:ID!) { deleteVenue(venueId:$id) }`,
    { id: staffVenue.data?.createVenue?.id ?? venue.id },
    staff.cookie,
  );
  assert("staff cannot delete venues", staffDeleteVenue.code === "forbidden", staffDeleteVenue.code ?? "");

  const guestVenue = await post(
    `mutation Create($propertyId:ID!,$title:String!,$kind:VenueKind!,$startsAt:DateTime!,$capacity:Int!,$priceCents:Int!) {
      createVenue(propertyId:$propertyId, title:$title, kind:$kind, startsAt:$startsAt, capacity:$capacity, priceCents:$priceCents) { id }
    }`,
    {
      propertyId: marina.id,
      title: "Guest Venue",
      kind: "SHOW",
      startsAt,
      capacity: 10,
      priceCents: 1000,
    },
    guestCookie,
  );
  assert("guest cannot create venues", guestVenue.code === "forbidden", guestVenue.code ?? "");

  const badCapacity = await post(
    `mutation Create($propertyId:ID!,$title:String!,$kind:VenueKind!,$startsAt:DateTime!,$capacity:Int!,$priceCents:Int!) {
      createVenue(propertyId:$propertyId, title:$title, kind:$kind, startsAt:$startsAt, capacity:$capacity, priceCents:$priceCents) { id }
    }`,
    {
      propertyId: marina.id,
      title: "Impossible Venue",
      kind: "SHOW",
      startsAt,
      capacity: 0,
      priceCents: 1000,
    },
    padmin.cookie,
  );
  assert("capacity 0 is rejected", badCapacity.code === "invalid_state", badCapacity.code);

  // End to end: the signup guest books the new venue (cash debit), cancels
  // (refund), rebooks and staff checks the pass in.
  const booking = await post(
    `mutation($showId:ID!) { bookShow(showId:$showId, seats:1) { reservation { id passToken } earn { totalPoints } } }`,
    { showId: venue.id },
    guestCookie,
    `feature-booking-${stamp}`,
  );
  const reservation = booking.data?.bookShow?.reservation;
  assert("signup guest books the new venue", Boolean(reservation?.passToken), booking.code ?? "");

  const walletAfterBooking = await post(
    `query { wallet { cashBalanceCents } }`,
    {},
    guestCookie,
  );
  assert(
    "booking debits the cash balance",
    walletAfterBooking.data?.wallet?.cashBalanceCents === 6_000,
    `₹${(walletAfterBooking.data?.wallet?.cashBalanceCents ?? 0) / 100}`,
  );

  const cancel = await post(
    `mutation($id:ID!) { cancelReservation(id:$id) { id status } }`,
    { id: reservation.id },
    guestCookie,
  );
  assert("guest cancels the booking", cancel.data?.cancelReservation?.status === "CANCELLED", cancel.code ?? "");
  const walletAfterCancel = await post(
    `query { wallet { cashBalanceCents } }`,
    {},
    guestCookie,
  );
  assert(
    "cancellation refunds the cash balance",
    walletAfterCancel.data?.wallet?.cashBalanceCents === 15_000,
    `₹${(walletAfterCancel.data?.wallet?.cashBalanceCents ?? 0) / 100}`,
  );

  const rebooking = await post(
    `mutation($showId:ID!) { bookShow(showId:$showId, seats:1) { reservation { id passToken } earn { totalPoints } } }`,
    { showId: venue.id },
    guestCookie,
    `feature-booking-again-${stamp}`,
  );
  const rebooked = rebooking.data?.bookShow?.reservation;
  assert("guest rebooks after the refund", Boolean(rebooked?.passToken), rebooking.code ?? "");

  const checkIn = await post(
    `mutation($id:ID!,$passToken:String) { checkInReservation(id:$id, passToken:$passToken) { credited alreadyCheckedIn } }`,
    { id: rebooked.id, passToken: rebooked.passToken },
    staff.cookie,
  );
  assert(
    "staff checks the new venue pass in",
    (checkIn.data?.checkInReservation?.credited ?? 0) > 0,
    `${checkIn.data?.checkInReservation?.credited ?? 0} pts`,
  );

  // Perk voucher: redeem Dining Credit, expose the signed hp1 token, validate
  // it once as staff, replay, and confirm the guest sees the used voucher.
  const perkGuest = await login("guest@demo.resort");
  const perks = await post(
    `query { perks { id name pointCost } }`,
    {},
    perkGuest.cookie,
  );
  const dining = (perks.data?.perks ?? []).find((perk) => perk.name === "Dining Credit");
  assert("seeded Dining Credit perk resolves", Boolean(dining?.id), dining?.name ?? perks.code ?? "");

  const redeemed = await post(
    `mutation($id:ID!) {
      redeemPerk(perkId:$id) {
        pointsSpent
        wallet { points }
        voucher { id token expiresAt status perkName }
      }
    }`,
    { id: dining?.id },
    perkGuest.cookie,
    `feature-perk-${stamp}`,
  );
  const voucher = redeemed.data?.redeemPerk?.voucher;
  assert(
    "redeeming Dining Credit issues an hp1 voucher",
    typeof voucher?.token === "string" && voucher.token.startsWith("hp1:"),
    `${redeemed.data?.redeemPerk?.pointsSpent ?? "?"} pts`,
  );

  const vouchers = await post(
    `query { perkVouchers { id perkName status token expiresAt } }`,
    {},
    perkGuest.cookie,
  );
  assert(
    "the guest sees the voucher under Passes data",
    (vouchers.data?.perkVouchers ?? []).some((entry) => entry.id === voucher?.id),
  );

  const validate = await post(
    `mutation($token:String!) {
      redeemPerkVoucher(token:$token) {
        alreadyRedeemed
        voucher { id status perkName memberName redeemedAt }
      }
    }`,
    { token: voucher?.token },
    staff.cookie,
  );
  assert(
    "staff validates the voucher once",
    validate.data?.redeemPerkVoucher?.alreadyRedeemed === false &&
      validate.data?.redeemPerkVoucher?.voucher?.status === "REDEEMED",
    validate.code ?? "",
  );

  const validateReplay = await post(
    `mutation($token:String!) { redeemPerkVoucher(token:$token) { alreadyRedeemed } }`,
    { token: voucher?.token },
    staff.cookie,
  );
  assert(
    "a voucher replay reports already used",
    validateReplay.data?.redeemPerkVoucher?.alreadyRedeemed === true,
    validateReplay.code ?? "",
  );

  const guestValidate = await post(
    `mutation($token:String!) { redeemPerkVoucher(token:$token) { alreadyRedeemed } }`,
    { token: voucher?.token },
    perkGuest.cookie,
  );
  assert("guests cannot validate vouchers", guestValidate.code === "forbidden", guestValidate.code);

  const tampered = await post(
    `mutation($token:String!) { redeemPerkVoucher(token:$token) { alreadyRedeemed } }`,
    { token: `${voucher?.token ?? "hp1:0:0:00"}0` },
    staff.cookie,
  );
  assert("a tampered voucher is rejected", tampered.code === "perk_invalid", tampered.code);

  const usedVoucher = await post(
    `query { perkVouchers { id status } }`,
    {},
    perkGuest.cookie,
  );
  assert(
    "the guest sees the voucher as used",
    (usedVoucher.data?.perkVouchers ?? []).some(
      (entry) => entry.id === voucher?.id && entry.status === "REDEEMED",
    ),
  );

  console.log(`\n  ${passed} checks passed, ${failures.length} failed`);
  if (failures.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error("Feature smoke crashed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
