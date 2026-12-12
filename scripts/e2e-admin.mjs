#!/usr/bin/env node
/**
 * Admin-console E2E: create a staff member and a venue through the real UI.
 * Dependency-free CDP, same harness as `scripts/e2e-ui.mjs`.
 *
 * Requires `pnpm stack:up` and a seeded DB. Mutates the DB (one account, one show).
 */
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const APP_URL = process.env.E2E_URL ?? "http://localhost:3000";
const DEBUG_PORT = Number(process.env.E2E_CDP_PORT ?? 9224);
const userDataDir = await mkdtemp(join(tmpdir(), "heimdall-admin-"));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let chrome;
let cdp;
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
    throw new Error(
      result.exceptionDetails.exception?.description ??
        result.exceptionDetails.text ??
        "page exception",
    );
  }
  return result.result?.value;
}

async function waitText(text, timeout = 12_000) {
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

async function capture(name) {
  const { data } = await cdp.send("Page.captureScreenshot", { format: "png" });
  const { writeFile } = await import("node:fs/promises");
  await writeFile(`/tmp/${name}.png`, Buffer.from(data, "base64"));
}

async function clickText(text) {
  const clicked = await evalJs(`(() => {
    const el = Array.from(document.querySelectorAll('button, a, [role="tab"]')).find((node) =>
      node.textContent.replace(/\\s+/g, ' ').trim() === ${JSON.stringify(text)});
    if (!el) return false;
    el.click();
    return true;
  })()`);
  if (clicked) await sleep(700);
  return clicked;
}

async function clickDeleteFor(title) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const count = await evalJs(
      `document.querySelectorAll('button[aria-label^="Delete "]').length`,
    );
    if (count > 0) break;
    await sleep(300);
  }
  const clicked = await evalJs(`(() => {
    const direct = Array.from(document.querySelectorAll('button[aria-label^="Delete "]')).find((el) =>
      (el.getAttribute('aria-label') ?? '').includes(${JSON.stringify(title)}));
    if (direct) {
      direct.click();
      return true;
    }
    const row = Array.from(document.querySelectorAll('li, [data-card]')).find((el) =>
      el.textContent.includes(${JSON.stringify(title)}));
    if (!row) return false;
    const button = Array.from(row.querySelectorAll('button')).find((el) =>
      el.textContent.replace(/\\s+/g, ' ').trim() === 'Delete');
    if (!button) return false;
    button.click();
    return true;
  })()`);
  if (clicked) await sleep(700);
  return clicked;
}

async function fill(id, value) {
  return evalJs(`(() => {
    const field = document.getElementById(${JSON.stringify(id)});
    if (!field) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(field, ${JSON.stringify(value)});
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
}

async function main() {
  console.log(`Heimdall admin E2E → ${APP_URL}`);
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
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  });

  const login = await evalJs(`(async () => {
    const res = await fetch('/graphql', {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: 'mutation { login(email:"padmin@demo.resort", password:"demo1234") { role } }' }),
    });
    return res.json();
  })()`);
  if (login?.data?.login?.role !== "PROPERTY_ADMIN") throw new Error("padmin login failed");

  await cdp.send("Page.reload", { ignoreCache: true });
  await waitText("Property dashboard");
  ok("property admin dashboard loads", "Gross revenue");

  // Team: create, edit, and delete a staff member through the dedicated Team tab.
  if (!(await clickText("Team"))) throw new Error("Team tab not found");
  const suffix = Date.now();
  const email = `ui-staff-${suffix}@demo.resort`;
  const filledTeam =
    (await fill("team-name", "UI Front Desk")) &&
    (await fill("team-email", email)) &&
    (await fill("team-password", "feature1234"));
  if (!filledTeam) fail("team form fields are addressable", "missing team-* inputs");
  if (await clickText("Add member")) {
    const created = await waitText(email, 12_000);
    if (created) ok("team member created from the admin UI", email);
    else fail("team member created from the admin UI", "row did not appear");
  } else {
    fail("team member created from the admin UI", "Add member not found");
  }

  // Edit the created member through the inline editor.
  if (await clickText("Edit member")) {
    const editId = await evalJs(`(() => {
      const field = Array.from(document.querySelectorAll('input')).find((el) =>
        el.id.startsWith('team-edit-name-'));
      return field ? field.id : null;
    })()`);
    if (editId) {
      const newName = `UI Front Desk ${suffix}`;
      await fill(editId, newName);
      if (await clickText("Save member")) {
        const renamed = await waitText(newName, 10_000);
        if (renamed) ok("team member edited from the admin UI", newName);
        else fail("team member edited from the admin UI", "new name did not appear");
      } else {
        fail("team member edited from the admin UI", "Save member not found");
      }
    } else {
      fail("team member edited from the admin UI", "edit field not found");
    }
  } else {
    fail("team member edited from the admin UI", "Edit member not found");
  }

  // Delete the created staff member through the UI (by displayName aria-label).
  if (await clickDeleteFor(`UI Front Desk ${suffix}`)) {
    if (await clickText("Confirm delete")) {
      let gone = false;
      for (let attempt = 0; attempt < 20; attempt += 1) {
        gone = await evalJs(
          `!document.body.innerText.includes(${JSON.stringify(email)})`,
        );
        if (gone) break;
        await sleep(300);
      }
      if (gone) ok("team member deleted from the admin UI", email);
      else fail("team member deleted from the admin UI", "row still present");
    } else {
      fail("team member deleted from the admin UI", "Confirm delete not found");
    }
  } else {
    fail("team member deleted from the admin UI", "Delete not found");
  }

  // Events: create, edit, and delete a venue through the dedicated Events tab.
  if (!(await clickText("Events"))) throw new Error("Events tab not found");
  const title = `UI Night ${suffix}`;
  const starts = new Date(Date.now() + 4 * 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, "0");
  const startsLocal = `${starts.getFullYear()}-${pad(starts.getMonth() + 1)}-${pad(
    starts.getDate(),
  )}T${pad(starts.getHours())}:${pad(starts.getMinutes())}`;
  const filledVenue =
    (await fill("venue-title", title)) &&
    (await fill("venue-starts", startsLocal)) &&
    (await fill("venue-capacity", "30")) &&
    (await fill("venue-price", "25"));
  if (!filledVenue) fail("venue form fields are addressable", "missing venue-* inputs");
  if (await clickText("Add venue")) {
    const created = await waitText(title, 12_000);
    if (created) ok("venue created from the admin UI", title);
    else fail("venue created from the admin UI", "venue did not appear");
  } else {
    fail("venue created from the admin UI", "Add venue not found");
  }

  // Edit and delete the first venue row.
  if (await clickText("Edit")) {
    const titleInput = await evalJs(`(() => {
      const field = Array.from(document.querySelectorAll('input')).find((el) =>
        el.id.startsWith('venue-edit-title-'));
      return field ? field.id : null;
    })()`);
    if (titleInput) {
      const editedTitle = `Edited Venue ${suffix}`;
      await fill(titleInput, editedTitle);
      if (await clickText("Save venue")) {
        const renamed = await waitText(editedTitle, 10_000);
        if (renamed) ok("venue edited from the admin UI", editedTitle);
        else fail("venue edited from the admin UI", "new title did not appear");
      } else {
        fail("venue edited from the admin UI", "Save venue not found");
      }
    } else {
      fail("venue edited from the admin UI", "edit field not found");
    }
  } else {
    fail("venue edited from the admin UI", "Edit not found");
  }

  if (await clickDeleteFor(`Edited Venue ${suffix}`)) {
    if (await clickText("Confirm delete")) {
      let gone = false;
      for (let attempt = 0; attempt < 20; attempt += 1) {
        gone = await evalJs(
          `!document.body.innerText.includes('Edited Venue ${suffix}')`,
        );
        if (gone) break;
        await sleep(300);
      }
      if (gone) ok("venue deleted from the admin UI");
      else {
        await capture("admin-delete-still-there");
        fail("venue deleted from the admin UI", "row still present");
      }
    } else {
      fail("venue deleted from the admin UI", "Confirm delete not found");
    }
  } else {
    await capture("admin-delete-debug");
    const labels = await evalJs(`Array.from(document.querySelectorAll('button[aria-label^="Delete "]')).map((el) => el.getAttribute('aria-label'))`);
    fail("venue deleted from the admin UI", `Delete not found: ${JSON.stringify(labels)}`);
  }

  // Account sheet: edit the display name through the real form.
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
    await sleep(400);
    const profileId = await evalJs(`(() => {
      const field = document.getElementById('profile-name');
      return field ? field.id : null;
    })()`);
    if (profileId && (await fill(profileId, "Marina Ops Admin"))) {
      if (await clickText("Save profile")) {
        const saved = await waitText("Profile saved.", 10_000);
        if (saved) ok("profile saved from the account sheet");
        else fail("profile saved from the account sheet", "no confirmation");
      } else {
        fail("profile saved from the account sheet", "Save profile not found");
      }
    } else {
      fail("profile saved from the account sheet", "profile field not found");
    }
  } else {
    fail("profile saved from the account sheet", "Profile & security not found");
  }

  if (openedProfile) {
    await fill("profile-current-password", "demo1234");
    await fill("profile-new-password", "feature1234");
    if (await clickText("Change password")) {
      const changed = await waitText("Password changed.", 10_000);
      if (changed) {
        ok("password changed from the account sheet");
        await fill("profile-current-password", "feature1234");
        await fill("profile-new-password", "demo1234");
        if (await clickText("Change password")) {
          const restored = await waitText("Password changed.", 10_000);
          if (restored) ok("password restored for the demo seed");
          else fail("password restored for the demo seed", "no confirmation");
        } else {
          fail("password restored for the demo seed", "button missing");
        }
      } else {
        fail("password changed from the account sheet", "no confirmation");
      }
    } else {
      fail("password changed from the account sheet", "Change password not found");
    }
  }

  // Group admin: overview, low-revenue flag, and properties management.
  const groupLogin = await evalJs(`(async () => {
    const res = await fetch('/graphql', {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: 'mutation { login(email:"admin@demo.resort", password:"demo1234") { role } }' }),
    });
    return res.json();
  })()`);
  if (groupLogin?.data?.login?.role === "GROUP_ADMIN") {
    await evalJs("window.location.hash = '#/home'; true");
    await cdp.send("Page.reload", { ignoreCache: true });
    if (await waitText("Group overview", 12_000)) {
      ok("group admin overview loads");
      const lowRev = await evalJs("document.body.innerText.toLowerCase().includes('low revenue')");
      if (lowRev) ok("group overview flags low-revenue property");
      else fail("group overview flags low-revenue property", "Low Revenue badge missing");
      if (await clickText("Properties")) {
        const propsOk = await waitText("Add property", 10_000);
        if (propsOk) ok("group properties panel loads");
        else fail("group properties panel loads", "Add property missing");
      } else {
        fail("group properties panel loads", "Properties tab not found");
      }
    } else {
      fail("group admin overview loads", "Group overview missing");
    }
  } else {
    fail("group admin login", "failed");
  }

  const exceptions = await evalJs(`window.__heimdallErrors ?? 0`);
  if (exceptions === 0) ok("no uncaught page exceptions");
  else fail("no uncaught page exceptions", `${exceptions}`);

  console.log(`\n  ${passed} checks passed, ${failures.length} failed`);
  if (failures.length > 0) process.exitCode = 1;
}

try {
  await main();
} catch (error) {
  console.error("\nAdmin E2E failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  cdp?.close();
  chrome?.kill("SIGTERM");
  await sleep(300);
  await rm(userDataDir, { recursive: true, force: true }).catch(() => undefined);
}
