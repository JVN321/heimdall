#!/usr/bin/env node
/**
 * Read-through cache + CDC invalidation proof (lane C1).
 *
 * Honest by construction: hit/miss counts are parsed from the running BFF's
 * pino log (`cache:"hit"|"miss"` entries) and attributed to each request's
 * time window, never synthesised. The script:
 *
 *   1. logs in as the group admin over the cookie path,
 *   2. reads once to discover the exact `v1:...` key (admin-only `:all` key so
 *      guest UI traffic cannot warm it),
 *   3. deletes that key, then issues 10 sequential `properties` and 10
 *      `groupDashboard` reads; if another reader wins the race and warms the
 *      key before request 1, the phase retries from a clean delete,
 *   4. prints per-request latency plus the BFF cache lines,
 *   5. touches a property (same name, real `property.updated` outbox row),
 *      waits for the CDC worker to UNLINK `v1:properties:*`, and shows the
 *      first post-invalidation read as a fresh miss.
 *
 * Requires `bash scripts/stack.sh up` (bff-web + workers + Valkey) and a seeded
 * database. Mutates only the property's own name (same value) and the outbox;
 * run `pnpm db:reset && pnpm db:seed` afterwards for a pristine demo.
 *
 * Env: BFF_URL, BFF_LOG, VALKEY_CONTAINER.
 */
import { execFileSync } from "node:child_process";
import { closeSync, existsSync, openSync, readSync, statSync } from "node:fs";
import { performance } from "node:perf_hooks";

const BFF = process.env.BFF_URL ?? "http://localhost:4001";
const LOG_FILE = process.env.BFF_LOG ?? ".run/logs/bff-web.log";
const CONTAINER = process.env.VALKEY_CONTAINER ?? "resort-valkey";
const GROUP_ADMIN = "admin@demo.resort";
const PASSWORD = "demo1234";
const READS = 10;
const PHASE_ATTEMPTS = 5;

const PROPERTIES_QUERY = `query CacheProofProperties($includeArchived: Boolean) {
  properties(includeArchived: $includeArchived) { id slug name occupancyPct status }
}`;
const DASHBOARD_QUERY = `query CacheProofDashboard {
  groupDashboard {
    totalRevenueCents
    totalBookings
    totalPointsIssued
    totalActiveProperties
    averageRevenueCents
    properties { property { id name } revenueCents bookings isLowRevenue }
  }
}`;
const TOUCH_PROPERTY = `mutation CacheProofTouch($propertyId: ID!, $name: String!) {
  updateProperty(propertyId: $propertyId, name: $name) {
    id name occupancyPct
  }
}`;

let cookie = "";

function fail(message) {
  console.error(`✘ ${message}`);
  process.exit(1);
}

function dockerValkey(args) {
  try {
    return execFileSync("docker", ["exec", CONTAINER, "valkey-cli", ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

function valkeyOrFail(args, label) {
  const output = dockerValkey(args);
  if (output === null) {
    fail(
      `valkey-cli is unreachable (docker exec ${CONTAINER} valkey-cli ${args.join(" ")}). ` +
        "Start the stack with `bash scripts/stack.sh up`.",
    );
  }
  return output;
}

function clearPatterns(patterns) {
  let deleted = 0;
  for (const pattern of patterns) {
    const listing = dockerValkey(["--scan", "--pattern", pattern]);
    if (!listing) continue;
    const keys = listing
      .split("\n")
      .map((key) => key.trim())
      .filter(Boolean);
    if (keys.length === 0) continue;
    valkeyOrFail(["unlink", ...keys], `unlink ${pattern}`);
    deleted += keys.length;
  }
  return deleted;
}

function deleteKey(key) {
  return valkeyOrFail(["unlink", key], `unlink ${key}`) !== "0";
}

function logSize() {
  return existsSync(LOG_FILE) ? statSync(LOG_FILE).size : 0;
}

function readNewLogLines(offset) {
  if (!existsSync(LOG_FILE)) return [];
  const size = statSync(LOG_FILE).size;
  if (size <= offset) return [];
  const fd = openSync(LOG_FILE, "r");
  try {
    const buffer = Buffer.alloc(size - offset);
    readSync(fd, buffer, 0, buffer.length, offset);
    return buffer
      .toString("utf8")
      .split("\n")
      .filter(Boolean)
      .flatMap((line) => {
        try {
          return [JSON.parse(line)];
        } catch {
          return [];
        }
      });
  } finally {
    closeSync(fd);
  }
}

function cacheEntries(lines, keyPrefix) {
  return lines.filter(
    (entry) =>
      (entry.cache === "hit" || entry.cache === "miss") &&
      typeof entry.key === "string" &&
      entry.key.startsWith(keyPrefix),
  );
}

/**
 * Attribute at most one cache line to each request using wall-clock windows.
 * Extra lines (another reader on the same key) stay unmatched and are printed
 * separately instead of being silently folded into the counts.
 */
function matchEntries(requests, lines, key) {
  const queue = cacheEntries(lines, key)
    .filter((entry) => entry.key === key)
    .sort((left, right) => left.time - right.time);
  const matched = [];
  for (const request of requests) {
    const index = queue.findIndex(
      (entry) => entry.time >= request.startedAt - 2 && entry.time <= request.endedAt + 300,
    );
    if (index === -1) {
      matched.push({ ...request, cache: "?" });
      continue;
    }
    const [entry] = queue.splice(index, 1);
    matched.push({ ...request, cache: entry.cache, cacheMs: entry.ms });
  }
  return { matched, extra: queue };
}

async function gql(query, variables = {}) {
  const response = await fetch(`${BFF}/graphql`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify({ query, variables }),
  });
  const body = await response.json();
  if (!response.ok || body.errors) {
    const detail =
      body.errors?.map((error) => error.message).join("; ") ?? `HTTP ${response.status}`;
    throw new Error(detail);
  }
  return body.data;
}

async function login() {
  const response = await fetch(`${BFF}/graphql`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      query: `mutation CacheProofLogin($email: String!, $password: String!) {
        login(email: $email, password: $password) { id email role }
      }`,
      variables: { email: GROUP_ADMIN, password: PASSWORD },
    }),
  });
  const body = await response.json();
  if (!response.ok || body.errors) {
    throw new Error(body.errors?.[0]?.message ?? `login failed with HTTP ${response.status}`);
  }
  const setCookie = response.headers.getSetCookie?.() ?? [];
  const session = setCookie.find((value) => value.startsWith("session="));
  if (!session) throw new Error("login did not return a session cookie");
  cookie = session.split(";")[0];
  return body.data.login;
}

async function timed(query, variables) {
  const startedAt = Date.now();
  const startClock = performance.now();
  const data = await gql(query, variables);
  const ms = performance.now() - startClock;
  return { startedAt, endedAt: Date.now(), ms, data };
}

function sizeLabel(data) {
  if (Array.isArray(data.properties)) return `${data.properties.length} properties`;
  if (data.groupDashboard) return `${data.groupDashboard.properties.length} dashboard rows`;
  return "ok";
}

function printPhase(label, result) {
  console.log(
    `\n${label}${result.attempts > 1 ? ` (clean start after ${result.attempts} attempts)` : ""}`,
  );
  console.log("  #   latency    cache   result");
  result.matched.forEach((request, index) => {
    console.log(
      `  ${String(index + 1).padStart(2, "0")}  ${request.ms.toFixed(1).padStart(7)} ms  ` +
        `${request.cache.padEnd(5)}  ${sizeLabel(request.data)}`,
    );
  });
  const sorted = [...result.matched].sort((left, right) => left.ms - right.ms);
  console.log(
    `  latency: p50 ${sorted[Math.floor(sorted.length / 2)].ms.toFixed(1)} ms · ` +
      `min ${sorted[0].ms.toFixed(1)} ms · max ${sorted[sorted.length - 1].ms.toFixed(1)} ms`,
  );
  const hits = result.matched.filter((request) => request.cache === "hit").length;
  const misses = result.matched.filter((request) => request.cache === "miss").length;
  console.log(
    `  cache: ${misses} miss + ${hits} hit (expected 1 + ${READS - 1}) — ` +
      `parsed from ${LOG_FILE}`,
  );
  result.matched.forEach((request) => {
    if (request.cache === "?")
      console.log(`    no cache line observed for request ${request.startedAt}`);
  });
  if (result.extra.length > 0) {
    console.log(`  other readers on this key during the phase: ${result.extra.length}`);
    result.extra.forEach((entry) =>
      console.log(`    ${entry.cache.padEnd(4)} ${String(entry.ms).padStart(5)} ms  ${entry.key}`),
    );
  }
  return { hits, misses };
}

/** Deletes the exact key, runs N reads, and retries if another reader warmed it first. */
async function runPhase(label, key, query, variables) {
  for (let attempt = 1; attempt <= PHASE_ATTEMPTS; attempt += 1) {
    deleteKey(key);
    await new Promise((resolve) => setTimeout(resolve, 50));
    const offset = logSize();
    const requests = [];
    for (let index = 0; index < READS; index += 1) {
      requests.push(await timed(query, variables));
    }
    // Let pino's async destination flush the final cache line.
    await new Promise((resolve) => setTimeout(resolve, 150));
    const lines = readNewLogLines(offset);
    const result = matchEntries(requests, lines, key);
    if (result.matched[0]?.cache === "miss") {
      return { ...result, attempts: attempt };
    }
  }
  fail(
    `could not get a clean first miss for ${label}: another reader warmed ${key} ` +
      `on ${PHASE_ATTEMPTS} consecutive attempts`,
  );
}

async function discoverKey(prefix, suffix, query, variables) {
  const offset = logSize();
  await gql(query, variables);
  const entries = cacheEntries(readNewLogLines(offset), prefix).filter((entry) =>
    entry.key.endsWith(suffix),
  );
  const key = entries[entries.length - 1]?.key;
  if (!key) fail(`no cache key starting ${prefix} and ending ${suffix} was logged`);
  return key;
}

async function main() {
  console.log("Heimdall cache proof (read-through + CDC invalidation)");
  console.log(`  BFF      ${BFF}`);
  console.log(`  log      ${LOG_FILE}`);
  console.log(`  valkey   docker exec ${CONTAINER} valkey-cli`);

  const health = await fetch(`${BFF}/healthz`);
  if (!health.ok) fail(`bff-web is not healthy at ${BFF}/healthz (HTTP ${health.status})`);
  if (!existsSync(LOG_FILE)) {
    fail(
      `BFF log not found at ${LOG_FILE}. Start the stack with scripts/stack.sh ` +
        "or set BFF_LOG to the running bff-web log.",
    );
  }

  const account = await login();
  console.log(`\n✔ login ${account.email} (${account.role})`);

  const cleared = clearPatterns([
    "v1:properties:*",
    "v1:shows:*",
    "v1:perks:*",
    "v1:earn:*",
    "v1:analytics:*",
  ]);
  console.log(`✔ cleared ${cleared} catalogue/analytics key(s) before the run`);

  // The admin-only archive view uses a distinct `:all` key, so guest UI
  // traffic cannot warm the key the proof measures.
  const propertyKey = await discoverKey("v1:properties:group:", ":all", PROPERTIES_QUERY, {
    includeArchived: true,
  });
  const propertyRun = await runPhase(
    `properties x${READS} (catalog TTL 30 s)`,
    propertyKey,
    PROPERTIES_QUERY,
    { includeArchived: true },
  );
  const propertyCounts = printPhase(`properties x${READS} (catalog TTL 30 s)`, propertyRun);

  const sample = propertyRun.matched[0]?.data.properties?.[0];
  if (!sample) fail("properties returned no rows; is the database seeded?");
  const propertyId = sample.id;
  const propertyName = sample.name;

  // `v1:properties:group:<groupId>:all` -> the dashboard key for the same group.
  const groupId = propertyKey.split(":")[3];
  if (!groupId) fail(`could not derive groupId from ${propertyKey}`);
  const dashboardKey = await discoverKey(`v1:analytics:group:${groupId}`, "", DASHBOARD_QUERY, {});
  const dashboardRun = await runPhase(
    `groupDashboard x${READS} (analytics TTL 20 s)`,
    dashboardKey,
    DASHBOARD_QUERY,
    {},
  );
  const dashboardCounts = printPhase(`groupDashboard x${READS} (analytics TTL 20 s)`, dashboardRun);

  // ── CDC invalidation ───────────────────────────────────────────────────────
  const invalidationsBefore = Number(dockerValkey(["get", "metrics:cache:invalidations"]) ?? "0");
  const mutationOffset = logSize();
  const exitedAt = Date.now();
  await gql(TOUCH_PROPERTY, { propertyId, name: propertyName });
  console.log(`\n✔ touched property ${propertyName} (property.updated outbox row written)`);

  let invalidatedAt = null;
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (dockerValkey(["exists", propertyKey]) === "0") {
      invalidatedAt = Date.now();
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  if (invalidatedAt === null) {
    fail(
      `CDC invalidation did not remove ${propertyKey} within 20 s. ` +
        "Check that Debezium is registered and the workers process is running.",
    );
  }
  const lagMs = invalidatedAt - exitedAt;
  const invalidationsAfter = Number(dockerValkey(["get", "metrics:cache:invalidations"]) ?? "0");
  console.log(
    `✔ valkey-invalidator deleted ${propertyKey} ${lagMs} ms after the mutation ` +
      `(metrics:cache:invalidations ${invalidationsBefore} → ${invalidationsAfter})`,
  );

  const refresh = await timed(PROPERTIES_QUERY, { includeArchived: true });
  await new Promise((resolve) => setTimeout(resolve, 150));
  const postInvalidation = cacheEntries(readNewLogLines(mutationOffset), propertyKey)
    .filter((entry) => entry.key === propertyKey && entry.time >= invalidatedAt - 2)
    .sort((left, right) => left.time - right.time);
  const refreshModes = postInvalidation.map((entry) => entry.cache);
  console.log(
    `✔ refresh read ${refresh.ms.toFixed(1)} ms — first post-invalidation cache line(s): ` +
      `${refreshModes.join(", ") || "none"}`,
  );
  if (!refreshModes.includes("miss")) {
    fail(
      "no cache miss observed after CDC invalidation " +
        `(lines after ${new Date(invalidatedAt).toISOString()}: ${refreshModes.join(", ") || "none"})`,
    );
  }

  const checks = [
    [propertyCounts.misses === 1, `${propertyCounts.misses} properties miss`],
    [propertyCounts.hits === READS - 1, `${propertyCounts.hits} properties hits`],
    [dashboardCounts.misses === 1, `${dashboardCounts.misses} dashboard miss`],
    [dashboardCounts.hits === READS - 1, `${dashboardCounts.hits} dashboard hits`],
    [lagMs < 20_000, `invalidation lag ${lagMs} ms`],
    [refreshModes.includes("miss"), "fresh miss after invalidation"],
  ];
  const failed = checks.filter(([passed]) => !passed);
  console.log("\n---");
  console.log(
    `cache proof: ${propertyCounts.misses + dashboardCounts.misses} miss + ` +
      `${propertyCounts.hits + dashboardCounts.hits} hit, invalidation ${lagMs} ms, ` +
      "refresh miss confirmed",
  );
  if (failed.length > 0) fail(`${failed.length} cache assertion(s) failed`);
  console.log("PASS — read-through cache, hit/miss logs and CDC invalidation are live");
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)));
