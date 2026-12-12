/**
 * k6 smoke for the web BFF. Proves the read path under light concurrency; it is
 * not a capacity benchmark. Run against the local stack:
 *
 *   docker run --rm --network host -v "$PWD/perf:/scripts" \
 *     -e BASE_URL=http://localhost:4001 grafana/k6 run /scripts/k6-smoke.js
 */
import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  vus: 10,
  duration: "10s",
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<800"],
  },
};

const BASE = __ENV.BASE_URL || "http://localhost:4001";

const JSON_HEADERS = { "content-type": "application/json", accept: "application/json" };

export default function () {
  const login = http.post(
    `${BASE}/graphql`,
    JSON.stringify({
      query: 'mutation { login(email: "guest@demo.resort", password: "demo1234") { id role } }',
    }),
    { headers: JSON_HEADERS, tags: { name: "login" } },
  );
  const cookie = String(login.headers["Set-Cookie"] || "").split(";")[0];
  check(login, {
    "login 200": (r) => r.status === 200,
    "login has session": () => cookie.startsWith("session="),
  });

  const wallet = http.post(
    `${BASE}/graphql`,
    JSON.stringify({ query: "{ wallet { points tier } limits { dailyCapCents spentTodayCents } }" }),
    { headers: { ...JSON_HEADERS, cookie }, tags: { name: "wallet" } },
  );
  check(wallet, {
    "wallet 200": (r) => r.status === 200,
    "wallet data": (r) => String(r.body).includes("points"),
  });

  const properties = http.post(
    `${BASE}/graphql`,
    JSON.stringify({ query: "{ properties { id slug name currency occupancyPct } }" }),
    { headers: JSON_HEADERS, tags: { name: "properties" } },
  );
  check(properties, {
    "properties 200": (r) => r.status === 200,
    "properties data": (r) => String(r.body).includes("INR"),
  });

  sleep(0.5);
}
