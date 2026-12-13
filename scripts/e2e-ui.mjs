#!/usr/bin/env node
/**
 * Heimdall UI end-to-end smoke — dependency-free.
 *
 * Drives the real app in headless Chrome over the DevTools Protocol:
 * login cookie → wallet → venues → limits → PWA assets → SSE dot → offline drawer.
 *
 * Requires `bash scripts/stack.sh up` first. Exits non-zero on any failed check.
 */
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const APP_URL = process.env.E2E_URL ?? "http://localhost:3000";
const DEBUG_PORT = Number(process.env.E2E_CDP_PORT ?? 9222);
const PAGE_TIMEOUT = Number(process.env.E2E_TIMEOUT_MS ?? 25_000);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const userDataDir = await mkdtemp(join(tmpdir(), "heimdall-e2e-"));

let chrome;
let cdp;
let pass = 0;
let perkVoucherToken = null;
const failures = [];

function logOk(label) {
  pass += 1;
  console.log(`  \u2714 ${label}`);
}

function logFail(label, reason) {
  failures.push(label);
  console.log(`  \u2718 ${label}${reason ? ` — ${reason}` : ""}`);
}

/** Minimal CDP client over Node's built-in WebSocket. */
class Cdp {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      const onOpen = () => resolve();
      const onError = () => reject(new Error("CDP websocket failed"));
      this.ws.addEventListener("open", onOpen, { once: true });
      this.ws.addEventListener("error", onError, { once: true });
    });
    this.ws.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.id) {
        const pending = this.pending.get(message.id);
        if (!pending) return;
        this.pending.delete(message.id);
        if (message.error) pending.reject(new Error(message.error.message));
        else pending.resolve(message.result);
        return;
      }
      this.events.push(message);
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout: ${method}`));
      }, 15_000);
      this.pending.set(id, {
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    this.ws?.close();
  }
}

async function pageTarget() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === "page" && t.url.startsWith(APP_URL));
      if (page?.webSocketDebuggerUrl) return page;
    } catch {
      // Chrome not listening yet.
    }
    await sleep(250);
  }
  throw new Error(`Chrome did not expose a page target for ${APP_URL}`);
}

async function evalJs(expression) {
  const result = await cdp.send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true,
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.text ?? "page exception");
  }
  return result.result?.value;
}

async function waitFor(expression, label, timeout = PAGE_TIMEOUT) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    try {
      if (await evalJs(`Boolean(${expression})`)) {
        logOk(label);
        return;
      }
    } catch {
      // Navigation swaps the execution context; retry until timeout.
    }
    await sleep(250);
  }
  logFail(label, "timeout");
}

async function check(label, expression) {
  await waitFor(expression, label, 5_000);
}

async function main() {
  console.log(`Heimdall UI smoke → ${APP_URL}`);
  chrome = spawn(
    "google-chrome",
    [
      "--headless=new",
      `--remote-debugging-port=${DEBUG_PORT}`,
      `--user-data-dir=${userDataDir}`,
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-background-networking",
      APP_URL,
    ],
    { stdio: "ignore" },
  );

  const target = await pageTarget();
  cdp = new Cdp(target.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Network.enable");

  await waitFor("document.readyState === 'complete'", "page loads");
  await check("title is Heimdall", "document.title === 'Heimdall'");
  await check("login screen renders", "document.body.innerText.includes('Sign in')");

  const login = await evalJs(`(async () => {
    const res = await fetch('/graphql', {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: 'mutation { login(email:"guest@demo.resort", password:"demo1234") { email role } }' }),
    });
    return res.json();
  })()`);
  if (login?.data?.login?.email === "guest@demo.resort") logOk("guest login sets a cookie");
  else logFail("guest login sets a cookie", JSON.stringify(login));

  await cdp.send("Page.reload", { ignoreCache: true });
  await waitFor("document.readyState === 'complete'", "authenticated reload");

  await check("wallet shows 12,400 points", "document.body.innerText.includes('12,400')");
  await check("tier is GOLD", "document.body.innerText.includes('GOLD')");
  await check(
    "3x boost badge is visible",
    "/3x|×3|3×/.test(document.body.innerText)",
  );

  const openTab = async (label) => {
    const clickedTab = await evalJs(`(() => {
      const button = Array.from(document.querySelectorAll('button')).find((el) =>
        el.textContent.replace(/\\s+/g, ' ').trim() === ${JSON.stringify(label)});
      if (!button) return false;
      button.click();
      return true;
    })()`);
    if (clickedTab) await waitFor("document.readyState === 'complete'", `${label} tab settles`);
    return clickedTab;
  };

  if (await openTab("Book")) {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await check("venue list renders", "document.body.innerText.includes('Sunset Ragas')");
  } else {
    logFail("venue list renders", "Book tab not found");
  }

  if (await openTab("Limits")) {
    await new Promise((resolve) => setTimeout(resolve, 800));
    await check("limits are group-wide", "document.body.innerText.includes('GROUP-WIDE')");

    const topUpFilled = await evalJs(`(() => {
      const field = document.getElementById('top-up-amount');
      if (!field) return false;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(field, '25');
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    if (topUpFilled) {
      const topUpClicked = await evalJs(`(() => {
        const button = Array.from(document.querySelectorAll('button')).find((el) =>
          el.textContent.replace(/\\s+/g, ' ').trim().startsWith('Add ₹'));
        if (!button) return false;
        button.click();
        return true;
      })()`);
      if (topUpClicked) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        await check(
          "wallet top-up credits stored value",
          "document.body.innerText.includes('Cash balance')",
        );
      } else {
        logFail("wallet top-up credits stored value", "Add button not found");
      }
    } else {
      logFail("wallet top-up credits stored value", "top-up input not found");
    }

    const locked = await evalJs(`(async () => {
      const headers = { 'content-type': 'application/json' };
      await fetch('/graphql', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ query: 'mutation { setLimits(dailyCapCents: 100) { dailyCapCents } }' }),
      });
      // Stored value is debited by the same write; ₹1 always fits the wallet.
      const res = await fetch('/graphql', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          query: 'mutation { simulateSpend(amountCents: 100) { dailyCapCents spentTodayCents locked } }',
        }),
      });
      return res.json();
    })()`);
    if (locked?.data?.simulateSpend?.locked === true) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await check(
        "server lock surfaces in the UI",
        "/locked|Top-ups are locked/i.test(document.body.innerText)",
      );
      await check(
        "pace forecast renders on the limits screen",
        "document.body.innerText.includes('Pace forecast')",
      );
      await check(
        "forecast reports the reached cap",
        "/daily limit is reached/i.test(document.body.innerText)",
      );
    } else {
      logFail("server lock surfaces in the UI", JSON.stringify(locked).slice(0, 120));
    }
  } else {
    logFail("limits are group-wide", "Limits tab not found");
  }

  await check(
    "live SSE dot reached Live",
    `Array.from(document.querySelectorAll('[role="status"]')).some((el) => el.textContent.trim() === 'Live')`,
  );

  const assets = await evalJs(`(async () => ({
    manifest: (await fetch('/manifest.webmanifest')).status,
    sw: (await fetch('/sw.js')).status,
  }))()`);
  if (assets?.manifest === 200 && assets?.sw === 200) logOk("PWA manifest + service worker served");
  else logFail("PWA manifest + service worker served", JSON.stringify(assets));

  const perk = await evalJs(`(async () => {
    const headers = { 'content-type': 'application/json' };
    const perks = await (await fetch('/graphql', {
      method: 'POST', credentials: 'include', headers,
      body: JSON.stringify({ query: 'query { perks { id name pointCost } }' }),
    })).json();
    const dining = (perks?.data?.perks ?? []).find((entry) => entry.name === 'Dining Credit');
    if (!dining) return { error: 'Dining Credit perk missing' };
    const res = await fetch('/graphql', {
      method: 'POST', credentials: 'include', headers,
      body: JSON.stringify({
        query: 'mutation($id:ID!) { redeemPerk(perkId:$id) { pointsSpent voucher { id token } } }',
        variables: { id: dining.id },
      }),
    });
    const body = await res.json();
    return { token: body?.data?.redeemPerk?.voucher?.token ?? null, error: body?.errors?.[0]?.message };
  })()`);
  if (perk?.token) {
    perkVoucherToken = perk.token;
    logOk("guest redeems Dining Credit into an hp1 voucher");
  } else {
    logFail("guest redeems Dining Credit into an hp1 voucher", perk?.error ?? "no token");
  }

  const clickedBook = await evalJs(`(() => {
    const tabs = Array.from(document.querySelectorAll('button')).filter((el) =>
      el.textContent.replace(/\\s+/g, ' ').trim() === 'Book');
    if (tabs.length === 0) return false;
    tabs[0].click();
    return true;
  })()`);
  await new Promise((resolve) => setTimeout(resolve, 700));
  const clickedPasses = clickedBook
    ? await evalJs(`(() => {
        const passes = Array.from(document.querySelectorAll('button')).find((el) =>
          el.textContent.replace(/\\s+/g, ' ').trim().startsWith('Passes'));
        if (!passes) return false;
        passes.click();
        return true;
      })()`)
    : false;
  if (clickedPasses) {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await check(
      "offline passes surface opens",
      "document.body.innerText.includes('No saved passes yet') || document.body.innerText.includes('Offline')",
    );
    await check(
      "perk voucher section lists Dining Credit",
      "document.body.innerText.includes('Perk vouchers') && document.body.innerText.includes('Dining Credit')",
    );
    const openedPerk = await evalJs(`(() => {
      const buttons = Array.from(document.querySelectorAll('button')).filter((el) =>
        el.textContent.replace(/\\s+/g, ' ').trim() === 'View pass');
      const target = buttons.at(-1);
      if (!target) return false;
      target.click();
      return true;
    })()`);
    if (openedPerk) {
      await new Promise((resolve) => setTimeout(resolve, 600));
      await check(
        "perk voucher dialog exposes the QR and token copy",
        "/perk token/i.test(document.body.innerText) && document.body.innerText.includes('Copy token')",
      );
      await evalJs(`(() => {
        const close = document.querySelector('[role="dialog"] button[aria-label="Close"]');
        if (close) { close.click(); return true; }
        const footer = Array.from(document.querySelectorAll('[role="dialog"] button')).find((el) =>
          el.textContent.replace(/\\s+/g, ' ').trim() === 'Close');
        if (footer) { footer.click(); return true; }
        return false;
      })()`);
      await new Promise((resolve) => setTimeout(resolve, 400));
    } else {
      logFail("perk voucher dialog exposes the QR and token copy", "View pass not found");
    }
  } else {
    logFail("offline passes surface opens", "Passes segment not found");
  }

  // F1 — public sign-up through the real form.
  await evalJs(`(async () => {
    await fetch('/graphql', {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: 'mutation { logout }' }),
    });
    return true;
  })()`);
  await cdp.send("Page.reload", { ignoreCache: true });
  await waitFor("document.readyState === 'complete'", "signed-out reload");
  await waitFor("document.body ? document.body.innerText.includes('Create an account') : false", "login form ready", 10_000);
  const openedSignup = await evalJs(`(() => {
    const button = Array.from(document.querySelectorAll('button, a')).find((el) =>
      el.textContent.replace(/\\s+/g, ' ').trim() === 'Create an account');
    if (!button) return false;
    button.click();
    return true;
  })()`);
  if (openedSignup) {
    const signupEmail = `e2e-${Date.now()}@demo.resort`;
    const filled = await evalJs(`(() => {
      const set = (id, value) => {
        const field = document.getElementById(id);
        if (!field) return false;
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        setter?.call(field, value);
        field.dispatchEvent(new Event('input', { bubbles: true }));
        field.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      };
      return [
        set('signup-name', 'E2E Tester'),
        set('signup-email', ${JSON.stringify(signupEmail)}),
        set('signup-password', 'feature1234'),
        set('signup-confirm', 'feature1234'),
      ].every(Boolean);
    })()`);
    if (!filled) logFail("sign-up form fields are addressable", "missing signup-* inputs");
    const submitted = await evalJs(`(() => {
      const button = Array.from(document.querySelectorAll('button')).find((el) =>
        el.textContent.replace(/\\s+/g, ' ').trim() === 'Create account');
      if (!button) return false;
      button.click();
      return true;
    })()`);
    if (submitted) {
      await waitFor(
        "document.body ? (document.body.innerText.includes('HOME') || document.body.innerText.includes('POINTS')) : false",
        "signup settles",
        12_000,
      );
      await evalJs("window.location.hash = '#/home'; true");
      await new Promise((resolve) => setTimeout(resolve, 1200));
      const signedUp = await evalJs(
        "document.body.innerText.includes('Good ') && document.body.innerText.includes('POINTS BALANCE')",
      );
      if (signedUp) logOk("sign-up creates a session and lands on Home");
      else logFail("sign-up creates a session and lands on Home", "shell not reached");
    } else {
      logFail("sign-up creates a session and lands on Home", "Create account button not found");
    }
  } else {
    logFail("sign-up creates a session and lands on Home", "Create an account link not found");
  }

  // F2 — property selection exposes coins-per-dollar ratio.
  const openedPicker = await evalJs(`(() => {
    const btn = document.querySelector('button[aria-label^="Property:"]');
    if (!btn) return false;
    btn.click();
    return true;
  })()`);
  if (openedPicker) {
    await new Promise((resolve) => setTimeout(resolve, 600));
    await check(
      "property selector displays coins per rupee",
      "document.body.innerText.includes('coins / ₹1')",
    );
    await evalJs(`(() => {
      const close = document.querySelector('[role="dialog"] button[aria-label="Close"]');
      if (close) { close.click(); return true; }
      return false;
    })()`);
    await new Promise((resolve) => setTimeout(resolve, 300));
  }

  // F3 — property admin lands on Property Dashboard with Team, Events & Logs tabs.
  const adminLogin = await evalJs(`(async () => {
    const res = await fetch('/graphql', {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: 'mutation { login(email:"padmin@demo.resort", password:"demo1234") { role } }' }),
    });
    return res.json();
  })()`);
  if (adminLogin?.data?.login?.role === 'PROPERTY_ADMIN') {
    await cdp.send("Page.reload", { ignoreCache: true });
    await waitFor("document.readyState === 'complete'", "property admin reload");
    await waitFor(
      "document.body ? document.body.innerText.toLowerCase().includes('property dashboard') : false",
      "property admin dashboard",
      12_000,
    );
    await new Promise((resolve) => setTimeout(resolve, 900));
    await check(
      "property admin exposes Team, Events and Logs",
      "(() => { const t = document.body.innerText.toLowerCase(); return t.includes('team') && t.includes('events') && t.includes('logs'); })()",
    );
    if (await openTab("Team")) {
      await new Promise((resolve) => setTimeout(resolve, 800));
      await check("team panel renders the add form", "document.body.innerText.toLowerCase().includes('add member')");
    } else {
      logFail("team panel renders the add form", "Team tab not found");
    }
    if (await openTab("Logs")) {
      await new Promise((resolve) => setTimeout(resolve, 800));
      await check("audit logs panel renders", "document.body.innerText.toLowerCase().includes('audit log')");
    } else {
      logFail("audit logs panel renders", "Logs tab not found");
    }
  } else {
    logFail("property admin can sign in", "login mutation failed");
  }

  // F4 — staff lands on Desk/Events with no guest Wallet/Limits tabs.
  const staffLogin = await evalJs(`(async () => {
    const res = await fetch('/graphql', {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: 'mutation { login(email:"staff@demo.resort", password:"demo1234") { role } }' }),
    });
    return res.json();
  })()`);
  if (staffLogin?.data?.login?.role === 'STAFF') {
    await cdp.send("Page.reload", { ignoreCache: true });
    await waitFor("document.readyState === 'complete'", "staff reload");
    await waitFor(
      "document.body ? document.body.innerText.includes('Scan a pass') : false",
      "staff desk workspace",
      12_000,
    );
    await check(
      "staff has no guest Wallet or Limits tabs",
      "!document.body.innerText.includes('POINTS BALANCE') && !Array.from(document.querySelectorAll('nav button')).some((b) => ['Wallet','Limits','Book'].includes(b.textContent.trim()))",
    );
    if (perkVoucherToken) {
      const submittedVoucher = await evalJs(`(() => {
        const field = document.getElementById('check-in-reservation');
        const form = field?.closest('form');
        if (!field || !form) return false;
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        setter?.call(field, ${JSON.stringify(perkVoucherToken)});
        field.dispatchEvent(new Event('input', { bubbles: true }));
        form.requestSubmit();
        return true;
      })()`);
      if (submittedVoucher) {
        await new Promise((resolve) => setTimeout(resolve, 1400));
        await check(
          "staff validates the perk voucher in the Desk",
          "document.body.innerText.includes('Voucher redeemed') && document.body.innerText.includes('Dining Credit')",
        );
      } else {
        logFail("staff validates the perk voucher in the Desk", "voucher field/form not found");
      }
    }
    if (await openTab("Events")) {
      await new Promise((resolve) => setTimeout(resolve, 800));
      await check("staff events workspace exposes Host event", "document.body.innerText.includes('Host event')");
    }
  } else {
    logFail("staff can sign in", "login mutation failed");
  }

  // F5 — group admin lands on Group Overview with low-revenue detection & Properties tab.
  const groupLogin = await evalJs(`(async () => {
    const res = await fetch('/graphql', {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: 'mutation { login(email:"admin@demo.resort", password:"demo1234") { role } }' }),
    });
    return res.json();
  })()`);
  if (groupLogin?.data?.login?.role === 'GROUP_ADMIN') {
    await cdp.send("Page.reload", { ignoreCache: true });
    await waitFor("document.readyState === 'complete'", "group admin reload");
    await waitFor(
      "document.body ? document.body.innerText.toLowerCase().includes('group overview') : false",
      "group admin overview",
      12_000,
    );
    await new Promise((resolve) => setTimeout(resolve, 800));
    await check(
      "group dashboard flags low-revenue property",
      "(() => { const t = document.body.innerText.toLowerCase(); return t.includes('low revenue') && t.includes('group revenue'); })()",
    );
  } else {
    logFail("group admin can sign in", "login mutation failed");
  }

  const exceptions = cdp.events.filter((event) => event.method === "Runtime.exceptionThrown");
  if (exceptions.length === 0) logOk("no uncaught page exceptions");
  else logFail("no uncaught page exceptions", `${exceptions.length} exception(s)`);
}

try {
  await main();
} catch (error) {
  logFail("e2e run", error instanceof Error ? error.message : String(error));
} finally {
  cdp?.close();
  chrome?.kill("SIGTERM");
  await sleep(500);
  await rm(userDataDir, { recursive: true, force: true }).catch(() => undefined);
  console.log(`\n  ${pass} passed, ${failures.length} failed`);
  process.exit(failures.length === 0 ? 0 : 1);
}
