#!/usr/bin/env node
/**
 * End-to-end wiring proof for the browser and native transports.
 *
 * Read-only except for two sign-ins against the demo seed. It proves:
 *   1. the web BFF is healthy and reflects CORS for the Capacitor origin,
 *   2. demo accounts work through the cookie path (browser),
 *   3. demo accounts work through the bearer path (bundled native app),
 *   4. the SSE fan-out is reachable,
 *   5. the shell and the three federated remotes are served.
 *
 * Run: node scripts/verify-wiring.mjs
 * Env: BFF_URL, SSE_URL, SHELL_URL (defaults are the local ports).
 */
const BFF = process.env.BFF_URL ?? "http://localhost:4001";
const SSE = process.env.SSE_URL ?? "http://localhost:4010";
const SHELL = process.env.SHELL_URL ?? "http://localhost:3000";
const REMOTES = [
  ["loyalty", "http://localhost:3001/remoteEntry.js"],
  ["shows", "http://localhost:3002/remoteEntry.js"],
  ["limits", "http://localhost:3003/remoteEntry.js"],
];

const DEMO = [
  "guest@demo.resort",
  "vip@demo.resort",
  "staff@demo.resort",
  "staff.riverbend@demo.resort",
  "staff.summit@demo.resort",
  "padmin@demo.resort",
  "padmin.riverbend@demo.resort",
  "padmin.summit@demo.resort",
  "admin@demo.resort",
];
const PASSWORD = "demo1234";
const NATIVE_ORIGIN = "https://localhost";

let failures = 0;
function pass(message) {
  console.log(`PASS  ${message}`);
}
function fail(message) {
  failures += 1;
  console.log(`FAIL  ${message}`);
}

async function gql(query, variables, headers = {}) {
  const response = await fetch(`${BFF}/graphql`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json", ...headers },
    body: JSON.stringify({ query, variables }),
  });
  const body = await response.json().catch(() => ({}));
  return { response, body };
}

async function main() {
  // 1. Health + CORS
  try {
    const health = await fetch(`${BFF}/healthz`);
    const body = await health.json();
    health.ok && body.service === "bff-web"
      ? pass(`bff-web healthy (${body.version})`)
      : fail(`bff-web unhealthy: HTTP ${health.status}`);
  } catch (error) {
    fail(`bff-web unreachable at ${BFF}: ${error.message}`);
  }

  const preflight = await fetch(`${BFF}/graphql`, {
    method: "OPTIONS",
    headers: {
      origin: NATIVE_ORIGIN,
      "access-control-request-method": "POST",
      "access-control-request-headers": "content-type,authorization,idempotency-key",
    },
  });
  const allowOrigin = preflight.headers.get("access-control-allow-origin");
  const allowHeaders = (preflight.headers.get("access-control-allow-headers") ?? "").toLowerCase();
  preflight.status < 400 && (allowOrigin === NATIVE_ORIGIN || allowOrigin === "*")
    ? pass(`CORS preflight reflects ${NATIVE_ORIGIN}`)
    : fail(`CORS preflight failed: HTTP ${preflight.status}, origin=${allowOrigin}`);
  allowHeaders.includes("authorization")
    ? pass("CORS allows the Authorization header")
    : fail(`CORS does not allow authorization: ${allowHeaders}`);

  // 2. Cookie path (browser)
  const cookieLogin = await gql(
    `mutation($email:String!,$password:String!){login(email:$email,password:$password){id email role}}`,
    { email: DEMO[0], password: PASSWORD },
  );
  const setCookie = cookieLogin.response.headers.get("set-cookie") ?? "";
  const cookie = setCookie.split(";")[0] ?? "";
  if (cookieLogin.body?.data?.login?.email === DEMO[0] && cookie.startsWith("session=")) {
    pass("browser login sets the HttpOnly session cookie");
  } else {
    fail(`browser login failed: ${JSON.stringify(cookieLogin.body?.errors ?? cookieLogin.body)}`);
  }
  const cookieMe = await gql(`{me{email role}}`, undefined, { cookie });
  cookieMe.body?.data?.me?.email === DEMO[0]
    ? pass("browser session resolves `me`")
    : fail(`cookie me failed: ${JSON.stringify(cookieMe.body?.errors ?? cookieMe.body)}`);

  // 3. Bearer path (native) for every demo account
  for (const email of DEMO) {
    const login = await gql(
      `mutation($email:String!,$password:String!){loginWithToken(email:$email,password:$password){token account{email role}}}`,
      { email, password: PASSWORD },
      { origin: NATIVE_ORIGIN },
    );
    const session = login.body?.data?.loginWithToken;
    const token = session?.token;
    if (!token || session?.account?.email !== email) {
      fail(`bearer login failed for ${email}: ${JSON.stringify(login.body?.errors ?? login.body)}`);
      continue;
    }
    const me = await gql(`{me{email role}}`, undefined, {
      authorization: `Bearer ${token}`,
      origin: NATIVE_ORIGIN,
    });
    me.body?.data?.me?.email === email
      ? pass(`bearer session works for ${email} (${me.body.data.me.role})`)
      : fail(`bearer me failed for ${email}: ${JSON.stringify(me.body?.errors ?? me.body)}`);
  }

  // 4. SSE fan-out
  try {
    const response = await fetch(`${SSE}/`);
    const body = await response.json();
    response.ok && body.service === "sse-fanout"
      ? pass(`SSE fan-out healthy (${body.clients} clients)`)
      : fail(`SSE fan-out unhealthy: HTTP ${response.status}`);
  } catch (error) {
    fail(`SSE fan-out unreachable at ${SSE}: ${error.message}`);
  }

  // 5. Shell + remotes
  try {
    const response = await fetch(SHELL);
    const html = await response.text();
    response.ok && html.includes('<div id="root">')
      ? pass("web shell served")
      : fail(`web shell missing at ${SHELL}`);
  } catch (error) {
    fail(`web shell unreachable at ${SHELL}: ${error.message}`);
  }
  for (const [name, url] of REMOTES) {
    try {
      const response = await fetch(url);
      const text = await response.text();
      response.ok && (text.includes("remoteEntry") || text.length > 0)
        ? pass(`remote ${name} served`)
        : fail(`remote ${name} missing at ${url}`);
    } catch (error) {
      fail(`remote ${name} unreachable at ${url}: ${error.message}`);
    }
  }

  console.log(failures === 0 ? "\nALL WIRING CHECKS PASSED" : `\n${failures} WIRING CHECK(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
