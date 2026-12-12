/**
 * Heimdall service worker — shell cache only.
 *
 * Every state-changing request goes to the network untouched: GraphQL
 * mutations are not idempotent, SSE is a live stream, and federated remotes
 * are versioned independently of this shell. Only Heimdall's own static build
 * (index.html + hashed JS/CSS) is cached.
 */

const VERSION = "v1";
const SHELL_CACHE = `heimdall-shell-${VERSION}`;
const RUNTIME_CACHE = `heimdall-runtime-${VERSION}`;
/** Also sweeps the pre-rebrand `resort-shell-*` caches on activate. */
const MANAGED_CACHE_PREFIXES = ["heimdall-", "resort-shell-"];
const OFFLINE_URL = "/index.html";

const PRECACHE_URLS = ["/manifest.webmanifest", "/icon.svg"];

/** Paths the worker must never answer itself. */
const NETWORK_ONLY_PATHS = ["/graphql", "/events"];

function isNetworkOnly(url) {
  if (NETWORK_ONLY_PATHS.some((path) => url.pathname === path || url.pathname.startsWith(`${path}/`))) {
    return true;
  }
  return url.pathname.endsWith("remoteEntry.js");
}

/** Content-hashed build assets can be served from cache forever. */
function isHashedAsset(pathname) {
  return /[.-][0-9a-f]{8,}\.(?:js|css)$/i.test(pathname);
}

function extractBuildAssets(html) {
  const assets = new Set();
  const pattern = /(?:src|href)="([^"]+\.(?:js|css))"/g;
  let match = pattern.exec(html);
  while (match) {
    const value = match[1];
    if (!value.startsWith("data:")) {
      const resolved = new URL(value, self.location.href);
      if (resolved.origin === self.location.origin) assets.add(resolved.pathname);
    }
    match = pattern.exec(html);
  }
  return [...assets];
}

async function precacheShell() {
  const shell = await caches.open(SHELL_CACHE);

  await Promise.all(
    PRECACHE_URLS.map((url) =>
      shell.add(url).catch(() => {
        // A missing optional asset must not fail the whole worker install.
      }),
    ),
  );

  try {
    const response = await fetch(OFFLINE_URL, { cache: "no-cache" });
    if (!response.ok) return;
    const html = await response.clone().text();
    await shell.put(OFFLINE_URL, response.clone());
    // Root and history-fallback navigations resolve to the same shell.
    await shell.put("/", response.clone());

    const runtime = await caches.open(RUNTIME_CACHE);
    await Promise.all(
      extractBuildAssets(html).map((url) =>
        runtime.add(url).catch(() => {
          // Chunks not referenced at boot are cached on first fetch instead.
        }),
      ),
    );
  } catch {
    // Offline install: the browser retries on the next registration update.
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(precacheShell().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const current = new Set([SHELL_CACHE, RUNTIME_CACHE]);
      const names = await caches.keys();
      await Promise.all(
        names
          .filter(
            (name) =>
              MANAGED_CACHE_PREFIXES.some((prefix) => name.startsWith(prefix)) && !current.has(name),
          )
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

async function networkFirstNavigation(request) {
  const shell = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) {
      const copy = response.clone();
      await shell.put(OFFLINE_URL, copy.clone());
      await shell.put("/", copy);
    }
    return response;
  } catch {
    const cached = (await shell.match(OFFLINE_URL)) || (await shell.match("/"));
    if (cached) return cached;
    return new Response(
      "<!doctype html><meta charset=\"utf-8\"><title>Heimdall</title><body style=\"background:#0b0b0b;color:#f4f1ea;font-family:system-ui;padding:40px\"><h1>Heimdall</h1><p>You are offline and this device has no saved shell yet.</p></body>",
      { status: 503, headers: { "content-type": "text/html; charset=utf-8" } },
    );
  }
}

async function cacheFirst(request) {
  const runtime = await caches.open(RUNTIME_CACHE);
  const cached = await runtime.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await runtime.put(request, response.clone());
  return response;
}

async function networkFirst(request) {
  const runtime = await caches.open(RUNTIME_CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) await runtime.put(request, response.clone());
    return response;
  } catch {
    const cached = await runtime.match(request);
    if (cached) return cached;
    throw new Error("Offline and not cached");
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Never call respondWith for live data or independently versioned remotes:
  // mutations, SSE, and remote entries must always hit the real network.
  if (isNetworkOnly(url)) return;
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  event.respondWith(isHashedAsset(url.pathname) ? cacheFirst(request) : networkFirst(request));
});
