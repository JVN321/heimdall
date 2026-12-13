#!/usr/bin/env node
/**
 * Phone-viewport verification for the shell.
 *
 * Launches a headless Chromium, emulates 390×844 (the primary phone frame),
 * and proves:
 *   - the sign-in and sign-up cards are vertically centred and do not scroll,
 *   - the quick-access dropdown signs in every seeded demo role,
 *   - each role lands on its own scoped navigation,
 *   - the account/profile modal is centred, not bottom-docked,
 *   - no primary screen has horizontal overflow.
 *
 * Run: node scripts/verify-mobile.mjs        (stack must be up)
 */
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const APP_URL = process.env.E2E_URL ?? "http://localhost:3000";
const PORT = Number(process.env.E2E_CDP_PORT ?? 9224);
const VIEWPORT_WIDTH = Number(process.env.E2E_WIDTH ?? 390);
const VIEWPORT_HEIGHT = Number(process.env.E2E_HEIGHT ?? 844);
const userDataDir = await mkdtemp(join(tmpdir(), "heimdall-mobile-"));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let failures = 0;
const pass = (name, detail = "") => console.log(`  ✔ ${name}${detail ? ` — ${detail}` : ""}`);
const fail = (name, detail = "") => {
  failures += 1;
  console.log(`  ✘ ${name}${detail ? ` — ${detail}` : ""}`);
};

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
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  close() {
    this.ws?.close();
  }
}

async function pageTarget() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const targets = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json());
      const page = targets.find((target) => target.type === "page");
      if (page) return page;
    } catch {
      // Chrome is still starting.
    }
    await sleep(250);
  }
  throw new Error("headless Chrome did not expose a page target");
}

let cdp;
async function evalJs(script) {
  // A navigation can destroy the execution context mid-evaluate, in which case
  // Chrome never answers. Bound the wait so a dropped response surfaces as an
  // error instead of hanging the whole run.
  let timer;
  try {
    const result = await Promise.race([
      cdp.send("Runtime.evaluate", {
        expression: script,
        awaitPromise: true,
        returnByValue: true,
      }),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("CDP evaluate timed out")), 10_000);
      }),
    ]);
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.text ?? "page evaluation failed");
    }
    return result.result?.value;
  } finally {
    clearTimeout(timer);
  }
}

async function waitFor(expression, label, timeoutMs = 12_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const found = await evalJs(
        `(() => { try { return Boolean(${expression}); } catch { return false; } })()`,
      );
      if (found) return true;
    } catch {
      // The execution context may be between documents; poll again.
    }
    await sleep(200);
  }
  throw new Error(`timed out waiting for ${label}`);
}

async function reloadAndWait() {
  // Marker the old document, then wait until the new one no longer carries it.
  // Without this, readyState can still report "complete" from the document that
  // is a moment away from being replaced.
  await evalJs(`window.__verifyReload = true; true`).catch(() => {});
  await cdp.send("Page.reload", { ignoreCache: true });
  await waitFor(
    `document.readyState === "complete" && window.__verifyReload !== true`,
    "document ready",
  );
  await sleep(700);
}

async function logoutAndReload() {
  // A logout is a cookie-clearing mutation followed by a hard reload. The dev
  // server can occasionally miss the reload while an SSE stream is open, so
  // retry the pair before failing the whole run.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const loggedOut = await evalJs(`(async () => {
      try {
        const response = await fetch('/graphql', {
          method: 'POST',
          credentials: 'include',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ query: 'mutation { logout }' }),
        });
        return response.ok;
      } catch {
        return false;
      }
    })()`);
    await reloadAndWait();
    const onLogin = await evalJs(`document.querySelector('#quick-access') !== null`);
    if (onLogin) return;
    if (!loggedOut) await sleep(400);
  }
  throw new Error("logout did not return to the sign-in screen");
}

async function selectDemo(email) {
  // The quick access control is a custom listbox, not a native select: open
  // the trigger, then pick the option whose description carries the email.
  // Re-tap if the first click lands before the freshly reloaded tree is ready.
  let opened = false;
  for (let attempt = 0; attempt < 4 && !opened; attempt += 1) {
    const clicked = await evalJs(`(() => {
      const trigger = document.querySelector('#quick-access');
      if (!trigger) return false;
      trigger.click();
      return true;
    })()`);
    if (!clicked) throw new Error("quick-access trigger not found");
    try {
      await waitFor(`document.querySelector('[role="listbox"]') !== null`, "quick-access listbox", 1500);
      opened = true;
    } catch {
      await sleep(250);
    }
  }
  if (!opened) throw new Error("quick-access listbox did not open");
  const chosen = await evalJs(`(() => {
    const wanted = ${JSON.stringify(email)};
    const options = Array.from(document.querySelectorAll('[role="listbox"] [role="option"]'));
    // Options read "<detail> · <email>"; compare the trailing segment so
    // "padmin@…" can never satisfy a request for "admin@…".
    const match = options.find((el) => {
      const text = (el.textContent || '').replace(/\\s+/g, ' ').trim();
      const tail = text.split('·').pop().trim();
      return tail === wanted;
    });
    if (!match) return false;
    match.click();
    return true;
  })()`);
  if (!chosen) throw new Error(`quick-access option for ${email} not found`);
  await waitFor(`document.querySelector('#quick-access') === null`, `sign-in as ${email}`);
  await sleep(700);
}

async function navLabels() {
  return evalJs(
    `Array.from(document.querySelectorAll('.hd-tab')).map((el) => el.textContent.replace(/\\s+/g, ' ').trim())`,
  );
}

const TAB_IDS = {
  Home: "home",
  Dashboard: "home",
  Overview: "home",
  Wallet: "wallet",
  Book: "book",
  Limits: "limits",
  Desk: "desk",
  Events: "events",
  Properties: "properties",
  Team: "team",
  Tiers: "tiers",
  Logs: "logs",
};

/** Visible layout offenders: viewport spill, card spill, overlapping controls. */
async function layoutIssues() {
  return evalJs(`(() => {
    const vw = window.innerWidth;
    const issues = [];
    const visible = (el) => {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1;
    };
    const excluded = (el) => {
      if (el.closest('[aria-hidden="true"], .hd-tabbar, .hd-appbar, .hd-grainient, .hd-ui-dialog-scrim')) return true;
      const closed = el.closest('details:not([open])');
      return Boolean(closed && !el.closest('summary'));
    };
    const label = (el) => (el.innerText || el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.tagName)
      .replace(/\\s+/g, ' ').trim().slice(0, 60);
    const push = (el, kind) => {
      const r = el.getBoundingClientRect();
      issues.push({
        kind,
        tag: el.tagName.toLowerCase(),
        label: label(el),
        left: Math.round(r.left),
        right: Math.round(r.right),
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        width: Math.round(r.width),
        parent: (el.parentElement ? el.parentElement.tagName.toLowerCase() + '.' + el.parentElement.className : ''),
        detailsOpen: el.closest('details') ? el.closest('details').open : null,
      });
    };
    for (const el of document.querySelectorAll('body *')) {
      if (!(el instanceof HTMLElement) || excluded(el) || !visible(el)) continue;
      if (el.classList.contains('hd-ui-dialog')) continue;
      const r = el.getBoundingClientRect();
      if (r.left < -1 || r.right > vw + 1) push(el, 'viewport');
    }
    for (const el of document.querySelectorAll('input, select, textarea, button')) {
      if (excluded(el) || !visible(el)) continue;
      const card = el.closest('.hd-ui-card');
      if (!card) continue;
      const cr = card.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      if (r.right > cr.right + 1 || r.left < cr.left - 1) push(el, 'card');
    }
    const controls = [...document.querySelectorAll('button, input, select, textarea')]
      .filter((el) => !excluded(el) && visible(el));
    for (let i = 0; i < controls.length; i += 1) {
      for (let j = i + 1; j < controls.length; j += 1) {
        const a = controls[i];
        const b = controls[j];
        if (a.contains(b) || b.contains(a)) continue;
        const ar = a.getBoundingClientRect();
        const br = b.getBoundingClientRect();
        const ix = Math.min(ar.right, br.right) - Math.max(ar.left, br.left);
        const iy = Math.min(ar.bottom, br.bottom) - Math.max(ar.top, br.top);
        if (ix > 2 && iy > 2) {
          push(a, 'overlap:' + label(b));
          break;
        }
      }
    }
    return {
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: vw,
      issues: issues.slice(0, 12),
    };
  })()`);
}

async function goTab(id) {
  await evalJs(`(() => { window.location.hash = '#/${id}'; return true; })()`);
  await sleep(650);
}

async function main() {
  const chrome = spawn(
    "google-chrome",
    [
      "--headless=new",
      `--remote-debugging-port=${PORT}`,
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

  try {
    const target = await pageTarget();
    cdp = new Cdp(target.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: VIEWPORT_WIDTH,
      height: VIEWPORT_HEIGHT,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await reloadAndWait();
    await waitFor(`document.querySelector('#quick-access') !== null`, "login screen");

    // Sign-in centring and fit
    const signIn = await evalJs(`(() => {
      const wrap = document.querySelector('.hd-login-wrap');
      const content = wrap?.firstElementChild;
      if (!content) return null;
      const rect = content.getBoundingClientRect();
      return {
        top: rect.top,
        bottom: rect.bottom,
        centerGap: Math.abs((rect.top + rect.bottom) / 2 - window.innerHeight / 2),
        scrollHeight: document.documentElement.scrollHeight,
        innerHeight: window.innerHeight,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      };
    })()`);
    if (!signIn) fail("sign-in measurements");
    else {
      signIn.centerGap <= 8
        ? pass("sign-in vertically centred", `${signIn.centerGap.toFixed(1)}px off center`)
        : fail("sign-in vertically centred", `${signIn.centerGap.toFixed(1)}px off center`);
      signIn.scrollHeight <= signIn.innerHeight + 1
        ? pass("sign-in fits without scrolling", `${signIn.scrollHeight}px / ${signIn.innerHeight}px`)
        : fail("sign-in fits without scrolling", `${signIn.scrollHeight}px > ${signIn.innerHeight}px`);
      signIn.scrollWidth <= signIn.innerWidth + 1
        ? pass("sign-in has no horizontal overflow")
        : fail("sign-in has no horizontal overflow");
    }

    // Sign-up fit
    await evalJs(`(() => {
      const button = Array.from(document.querySelectorAll('button')).find((el) =>
        el.textContent.replace(/\\s+/g, ' ').trim() === 'Create an account');
      button?.click();
      return Boolean(button);
    })()`);
    await waitFor(`document.body.innerText.includes('Create your account')`, "sign-up");
    await sleep(400);
    const signUp = await evalJs(`(() => ({
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
    }))()`);
    signUp.scrollHeight <= signUp.innerHeight + 1
      ? pass("sign-up fits without scrolling", `${signUp.scrollHeight}px / ${signUp.innerHeight}px`)
      : fail("sign-up fits without scrolling", `${signUp.scrollHeight}px > ${signUp.innerHeight}px`);
    await evalJs(`(() => {
      const button = Array.from(document.querySelectorAll('button')).find((el) =>
        el.textContent.replace(/\\s+/g, ' ').trim() === 'Back to sign in');
      button?.click();
      return Boolean(button);
    })()`);
    await waitFor(`document.querySelector('#quick-access') !== null`, "sign-in");

    // Every seeded demo account through the dropdown.
    const expected = {
      "guest@demo.resort": ["Home", "Wallet", "Book", "Limits"],
      "vip@demo.resort": ["Home", "Wallet", "Book", "Limits"],
      "staff@demo.resort": ["Desk", "Events"],
      "staff.riverbend@demo.resort": ["Desk", "Events"],
      "staff.summit@demo.resort": ["Desk", "Events"],
      "padmin@demo.resort": ["Dashboard", "Team", "Events", "Tiers", "Logs"],
      "padmin.riverbend@demo.resort": ["Dashboard", "Team", "Events", "Tiers", "Logs"],
      "padmin.summit@demo.resort": ["Dashboard", "Team", "Events", "Tiers", "Logs"],
      "admin@demo.resort": ["Overview", "Properties", "Team", "Tiers", "Logs"],
    };
    for (const [email, tabs] of Object.entries(expected)) {
      await selectDemo(email);
      const labels = await navLabels();
      const ok = JSON.stringify(labels) === JSON.stringify(tabs);
      ok ? pass(`role nav for ${email}`, labels.join(" · ")) : fail(`role nav for ${email}`, labels.join(" · "));
      const overflow = await evalJs(`document.documentElement.scrollWidth > window.innerWidth + 1`);
      !overflow ? pass(`no horizontal overflow for ${email}`) : fail(`no horizontal overflow for ${email}`);

      for (const tabLabel of tabs) {
        const tabId = TAB_IDS[tabLabel];
        if (!tabId) continue;
        await goTab(tabId);
        const layout = await layoutIssues();
        const bad = layout.scrollWidth > layout.innerWidth + 1 || layout.issues.length > 0;
        if (!bad) {
          pass(`${email} · ${tabLabel} layout`);
        } else {
          fail(
            `${email} · ${tabLabel} layout`,
            JSON.stringify({ scrollWidth: layout.scrollWidth, innerWidth: layout.innerWidth, issues: layout.issues.slice(0, 4) }),
          );
        }
      }
      await goTab("home");

      if (email === "guest@demo.resort") {
        await goTab("limits");
        await evalJs(`(() => {
          const button = Array.from(document.querySelectorAll('button')).find((el) =>
            el.textContent.replace(/\\s+/g, ' ').trim() === 'Adjust limit');
          button?.click();
          return Boolean(button);
        })()`);
        await waitFor(`document.querySelector('[role="dialog"]') !== null`, "adjust-limit sheet");
        await sleep(250);
        const sheet = await evalJs(`(() => {
          const panel = document.querySelector('[role="dialog"]');
          const scrim = panel?.parentElement;
          if (!panel || !scrim) return null;
          const r = panel.getBoundingClientRect();
          const s = scrim.getBoundingClientRect();
          return {
            centerGap: Math.abs((r.top + r.bottom) / 2 - window.innerHeight / 2),
            bottomGap: window.innerHeight - r.bottom,
            left: r.left,
            right: r.right,
            innerWidth: window.innerWidth,
            scrim: { left: s.left, top: s.top, right: s.right, bottom: s.bottom },
          };
        })()`);
        if (!sheet) fail("adjust-limit sheet measured");
        else {
          sheet.centerGap <= 40
            ? pass("adjust-limit sheet is centred", `${sheet.centerGap.toFixed(1)}px off center`)
            : fail("adjust-limit sheet is centred", `${sheet.centerGap.toFixed(1)}px off center`);
          sheet.bottomGap > 16
            ? pass("adjust-limit sheet is not bottom-docked", `${sheet.bottomGap.toFixed(1)}px below`)
            : fail("adjust-limit sheet is not bottom-docked", `${sheet.bottomGap.toFixed(1)}px below`);
          sheet.left >= -1 && sheet.right <= sheet.innerWidth + 1
            ? pass("adjust-limit sheet fits the phone width")
            : fail("adjust-limit sheet fits the phone width", `${sheet.left}..${sheet.right}/${sheet.innerWidth}`);
          sheet.scrim.left <= 0 && sheet.scrim.top <= 0 && sheet.scrim.right >= sheet.innerWidth - 1
            ? pass("adjust-limit scrim covers the viewport")
            : fail("adjust-limit scrim covers the viewport", JSON.stringify(sheet.scrim));
        }
        await evalJs(`(() => {
          const close = document.querySelector('[role="dialog"] button[aria-label="Close"]');
          close?.click();
          return Boolean(close);
        })()`);
        await sleep(250);
      }

      if (email === "guest@demo.resort") {
        await goTab("home");
        const homeFit = await evalJs(`(() => ({
          scrollHeight: document.documentElement.scrollHeight,
          innerHeight: window.innerHeight,
        }))()`);
        homeFit.scrollHeight <= homeFit.innerHeight + 1
          ? pass("guest home fits without scrolling", `${homeFit.scrollHeight}px / ${homeFit.innerHeight}px`)
          : fail("guest home fits without scrolling", `${homeFit.scrollHeight}px > ${homeFit.innerHeight}px`);

        // Account/profile modal is centred, not docked to the bottom.
        await evalJs(`(() => {
          const button = document.querySelector('button[aria-label^="Account:"]');
          button?.click();
          return Boolean(button);
        })()`);
        await waitFor(`document.querySelector('[role="dialog"]') !== null`, "account modal");
        await sleep(300);
        const modal = await evalJs(`(() => {
          const panel = document.querySelector('[role="dialog"]');
          if (!panel) return null;
          const rect = panel.getBoundingClientRect();
          return {
            top: rect.top,
            bottom: rect.bottom,
            left: rect.left,
            right: rect.right,
            width: rect.width,
            innerWidth: window.innerWidth,
            centerGap: Math.abs((rect.top + rect.bottom) / 2 - window.innerHeight / 2),
            bottomGap: window.innerHeight - rect.bottom,
          };
        })()`);
        if (!modal) fail("account modal measured");
        else {
          modal.centerGap <= 40
            ? pass("account modal is centred", `${modal.centerGap.toFixed(1)}px off center`)
            : fail("account modal is centred", `${modal.centerGap.toFixed(1)}px off center`);
          modal.bottomGap > 16
            ? pass("account modal is not bottom-docked", `${modal.bottomGap.toFixed(1)}px below`)
            : fail("account modal is not bottom-docked", `${modal.bottomGap.toFixed(1)}px below`);
          modal.left >= -1 && modal.right <= modal.innerWidth + 1
            ? pass(
                "account modal fits the phone width",
                `${modal.width.toFixed(1)}px in ${modal.innerWidth}px`,
              )
            : fail(
                "account modal fits the phone width",
                `left ${modal.left.toFixed(1)} · right ${modal.right.toFixed(1)} · viewport ${modal.innerWidth}`,
              );
        }
        await evalJs(`(() => {
          const close = document.querySelector('[role="dialog"] button[aria-label="Close"]');
          close?.click();
          return Boolean(close);
        })()`);
      }

      await logoutAndReload();
    }
  } finally {
    cdp?.close();
    chrome.kill("SIGKILL");
    await rm(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 });
  }

  console.log(
    failures === 0 ? "\nMOBILE VIEWPORT CHECKS PASSED" : `\n${failures} MOBILE CHECK(S) FAILED`,
  );
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
