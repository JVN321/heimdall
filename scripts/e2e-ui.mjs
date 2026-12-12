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
  await check("venue list renders", "document.body.innerText.includes('Neon Tide')");
  await check("limits are group-wide", "document.body.innerText.includes('GROUP-WIDE')");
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

  const clicked = await evalJs(`(() => {
    const button = Array.from(document.querySelectorAll('button')).find((el) =>
      el.textContent.trim().startsWith('Passes'));
    if (!button) return false;
    button.click();
    return true;
  })()`);
  if (clicked) {
    await check("offline pass drawer opens", "document.body.innerText.includes('Offline access')");
    await check(
      "empty pass state is honest",
      "document.body.innerText.includes('No saved passes yet')",
    );
  } else {
    logFail("offline pass drawer opens", "Passes button not found");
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
