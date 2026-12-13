#!/usr/bin/env node
/**
 * Capture every surface at phone and desktop widths, light and dark.
 * Dependency-free CDP, same harness as `scripts/e2e-ui.mjs`.
 *
 * Usage: node scripts/screens.mjs   (stack must be up)
 * Output: docs/screens/<surface>-<variant>.png
 */
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const APP_URL = process.env.E2E_URL ?? "http://localhost:3000";
const DEBUG_PORT = Number(process.env.E2E_CDP_PORT ?? 9223);
const OUT_DIR = new URL("../docs/screens/", import.meta.url).pathname;
const userDataDir = await mkdtemp(join(tmpdir(), "heimdall-shots-"));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let chrome;
let cdp;

class Cdp {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
  }
  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener("open", () => resolve(), { once: true });
      this.ws.addEventListener("error", () => reject(new Error("CDP websocket failed")), {
        once: true,
      });
    });
    this.ws.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (!message.id) return;
      const pending = this.pending.get(message.id);
      if (!pending) return;
      this.pending.delete(message.id);
      if (message.error) pending.reject(new Error(message.error.message));
      else pending.resolve(message.result);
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
      // Chrome is still booting.
    }
    await sleep(250);
  }
  throw new Error("Chrome did not expose a page target");
}

async function evalJs(expression) {
  const result = await cdp.send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true,
  });
  if (result.exceptionDetails) {
    const detail =
      result.exceptionDetails.exception?.description ??
      result.exceptionDetails.text ??
      "page exception";
    throw new Error(detail);
  }
  return result.result?.value;
}

async function waitText(text, timeout = 15_000) {
  const needle = JSON.stringify(text.toLowerCase());
  const started = Date.now();
  while (Date.now() - started < timeout) {
    try {
      const found = await evalJs(
        `document.body ? document.body.innerText.toLowerCase().includes(${needle}) : false`,
      );
      if (found) return true;
    } catch {
      // Navigation swaps the execution context; retry until timeout.
    }
    await sleep(250);
  }
  return false;
}

async function setViewport(width, height, mobile) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 2,
    mobile,
  });
  await sleep(300);
}

async function shot(name) {
  const { data } = await cdp.send("Page.captureScreenshot", {
    format: "png",
    fromSurface: true,
    captureBeyondViewport: false,
  });
  await writeFile(join(OUT_DIR, `${name}.png`), Buffer.from(data, "base64"));
  console.log(`  saved docs/screens/${name}.png`);
}

async function login(email) {
  const result = await evalJs(`(async () => {
    const res = await fetch('/graphql', {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: 'mutation { login(email:${JSON.stringify(email)}, password:"demo1234") { email role } }' }),
    });
    return res.json();
  })()`);
  return result?.data?.login?.email ?? null;
}

async function clickText(text, tags = "button, a") {
  const clicked = await evalJs(`(() => {
    const el = Array.from(document.querySelectorAll(${JSON.stringify(tags)})).find((node) =>
      node.textContent.replace(/\\s+/g, ' ').trim() === ${JSON.stringify(text)});
    if (!el) return false;
    el.click();
    return true;
  })()`);
  if (clicked) await sleep(700);
  return clicked;
}

async function clickContains(text) {
  const clicked = await evalJs(`(() => {
    const el = Array.from(document.querySelectorAll('button')).find((node) =>
      node.textContent.replace(/\\s+/g, ' ').trim().includes(${JSON.stringify(text)}));
    if (!el) return false;
    el.click();
    return true;
  })()`);
  if (clicked) await sleep(900);
  return clicked;
}

async function goTab(id) {
  await evalJs(`(() => { window.location.hash = '#/${id}'; return true; })()`);
  await sleep(900);
  return true;
}

async function setTheme(mode) {
  await evalJs(`(() => {
    localStorage.setItem('heimdall.theme', ${JSON.stringify(mode)});
    document.documentElement.dataset.theme = ${JSON.stringify(mode)};
    window.dispatchEvent(new CustomEvent('heimdall:theme', { detail: ${JSON.stringify(mode)} }));
    return true;
  })()`);
  await sleep(250);
}

async function reloadAndWait(text) {
  await cdp.send("Page.reload", { ignoreCache: true });
  await waitText(text ?? "Good");
  await sleep(1000);
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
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
      "--hide-scrollbars",
      APP_URL,
    ],
    { stdio: "ignore" },
  );

  const target = await pageTarget();
  cdp = new Cdp(target.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");

  await setViewport(390, 844, true);
  await setTheme("dark");
  await cdp.send("Page.reload", { ignoreCache: true });
  await waitText("Sign in");
  await sleep(1000);
  await shot("login-dark-390");

  if (await clickText("Create an account")) {
    await sleep(500);
    await shot("signup-dark-390");
    await clickText("Back to sign in");
  }

  if (!(await login("guest@demo.resort"))) throw new Error("guest login failed");
  await setTheme("dark");
  await reloadAndWait();
  await shot("home-dark-390");

  // Light spot check before the demo mutates spend/limits.
  await setTheme("light");
  await goTab("home");
  await shot("home-light-390");
  await setTheme("dark");
  await goTab("home");

  // Guest property picker showing coins / ₹1 ratio & boost offers.
  const openedPicker = await evalJs(`(() => {
    const btn = document.querySelector('button[aria-label^="Property:"]');
    if (!btn) return false;
    btn.click();
    return true;
  })()`);
  if (openedPicker) {
    await waitText("coins / ₹1");
    await sleep(500);
    await shot("property-picker-dark-390");
    await evalJs(`(() => {
      const close = document.querySelector('[role="dialog"] button[aria-label="Close"]');
      if (close) { close.click(); return true; }
      return false;
    })()`);
    await sleep(400);
  }

  if (await clickText("Wallet")) {
    await sleep(800);
    await shot("wallet-dark-390");
  }

  if (await clickText("Book")) {
    await sleep(800);
    await waitText("Sunset Ragas");
    await shot("book-dark-390");
    if (await clickContains("Sunset Ragas")) {
      await sleep(700);
      await shot("book-detail-sheet-390");
      if (await clickText("Book seats")) {
        await waitText("Reservation confirmed");
        await sleep(600);
        await shot("booking-confirmed-390");
        await clickText("Done");
        await sleep(700);
      } else {
        await evalJs(`(() => {
          const close = document.querySelector('[role="dialog"] button[aria-label="Close"]');
          if (close) { close.click(); return true; }
          return false;
        })()`);
        await sleep(500);
      }
    }
    if (await clickContains("Bookings")) {
      await sleep(600);
      await shot("bookings-dark-390");
    }
    if (await clickContains("Passes")) {
      await sleep(700);
      await shot("passes-dark-390");
      if (await clickText("Preview expired")) {
        await sleep(700);
        await shot("passes-expired-390");
        await clickText("Hide expired");
      }
    }
  }

  if (await clickText("Limits")) {
    await sleep(800);
    await shot("limits-dark-390");
    if (await clickText("Adjust limit")) {
      await shot("limits-sheet-390");
      await evalJs(`(() => {
        const close = document.querySelector('[role="dialog"] button[aria-label="Close"]');
        if (close) { close.click(); return true; }
        return false;
      })()`);
      await sleep(600);
    }
    await evalJs(`(async () => {
      const headers = { 'content-type': 'application/json' };
      await fetch('/graphql', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ query: 'mutation { setLimits(dailyCapCents: 100) { dailyCapCents } }' }),
      });
      // Stored value is debited in the same write, so ₹1 keeps the screenshot
      // robust no matter what the earlier UI flows spent.
      await fetch('/graphql', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ query: 'mutation { simulateSpend(amountCents: 100) { locked } }' }),
      });
      return true;
    })()`);
    await sleep(1500);
    await shot("limits-locked-390");
  }

  // Desktop guest views (dark default).
  await setViewport(1440, 900, false);
  await setTheme("dark");
  await sleep(600);
  await goTab("home");
  await shot("home-dark-1440");
  await goTab("wallet");
  await shot("wallet-dark-1440");
  await goTab("book");
  await shot("book-dark-1440");
  await goTab("limits");
  await shot("limits-dark-1440");

  // Staff: Desk + Events (no guest tabs).
  if (!(await login("staff@demo.resort"))) throw new Error("staff login failed");
  await setViewport(390, 844, true);
  await setTheme("dark");
  await evalJs("window.location.hash = ''; true");
  await reloadAndWait("Scan a pass");
  await shot("staff-desk-dark-390");
  if (await clickText("Events")) {
    await waitText("Host event");
    await sleep(700);
    await shot("staff-events-dark-390");
  }

  // Property admin: Dashboard / Team / Events / Logs + Account sheet.
  if (!(await login("padmin@demo.resort"))) throw new Error("padmin login failed");
  await evalJs("window.location.hash = ''; true");
  await reloadAndWait("Property dashboard");
  await shot("padmin-dashboard-dark-390");
  if (await clickText("Team")) {
    await waitText("Add member");
    await sleep(700);
    await shot("padmin-team-dark-390");
  }
  if (await clickText("Events")) {
    await waitText("Add venue");
    await sleep(700);
    await shot("padmin-events-dark-390");
  }
  if (await clickText("Logs")) {
    await waitText("Audit log");
    await sleep(700);
    await shot("padmin-logs-dark-390");
  }
  await evalJs(`(() => {
    const btn = document.querySelector('button[aria-label^="Account:"]');
    if (btn) { btn.click(); return true; }
    return false;
  })()`);
  await sleep(700);
  const openedProfile = await evalJs(`(() => {
    const summary = document.querySelector('details summary');
    if (!summary) return false;
    summary.click();
    return true;
  })()`);
  if (openedProfile) {
    await sleep(500);
    await shot("account-profile-390");
  }

  // Group admin: Group Overview + Properties (mobile + desktop).
  if (!(await login("admin@demo.resort"))) throw new Error("group admin login failed");
  await evalJs("window.location.hash = ''; true");
  await reloadAndWait("Group overview");
  await shot("group-overview-dark-390");
  if (await clickText("Properties")) {
    await waitText("Add property");
    await sleep(700);
    await shot("group-properties-dark-390");
  }
  await setViewport(1440, 900, false);
  await goTab("home");
  await waitText("Group overview");
  await sleep(700);
  await shot("group-overview-dark-1440");
}

try {
  await main();
  console.log("\nScreens captured.");
} catch (error) {
  console.error("\nScreen capture failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  cdp?.close();
  chrome?.kill("SIGTERM");
  await sleep(300);
  await rm(userDataDir, { recursive: true, force: true }).catch(() => undefined);
}
