import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Static server for the Heimdall landing page.
 *
 * The page is deliberately build-free: one HTML file, no bundler, no toolchain.
 * It links out to the running stack (web-shell :3000, bff-mobile :4002,
 * Grafana :3005) on whatever host the visitor used, so the same process works
 * on localhost, a LAN address or a tunnel.
 */
const ROOT = resolve(fileURLToPath(new URL("../tools/landing/", import.meta.url)));
const PORT = Number(process.env.LANDING_PORT ?? 3004);

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, {
    "content-type": "text/plain; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    ...headers,
  });
  res.end(body);
}

const server = createServer(async (req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    send(res, 405, "Method Not Allowed", { allow: "GET, HEAD" });
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url ?? "/", "http://localhost").pathname);
  } catch {
    send(res, 400, "Bad Request");
    return;
  }

  if (pathname === "/healthz") {
    send(res, 200, JSON.stringify({ ok: true, service: "landing" }), {
      "content-type": "application/json; charset=utf-8",
    });
    return;
  }

  const relative = pathname.replace(/^\/+/, "") || "index.html";
  const filePath = resolve(ROOT, relative.endsWith("/") ? relative + "index.html" : relative);

  // Never escape the landing directory, even if the URL contains ../ segments.
  if (filePath !== ROOT && !filePath.startsWith(ROOT + sep)) {
    send(res, 403, "Forbidden");
    return;
  }

  try {
    const info = await stat(filePath);
    if (!info.isFile()) {
      send(res, 404, "Not Found");
      return;
    }

    res.writeHead(200, {
      "content-type": CONTENT_TYPES[extname(filePath).toLowerCase()] ?? "application/octet-stream",
      "content-length": info.size,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    });

    if (req.method === "HEAD") {
      res.end();
      return;
    }
    createReadStream(filePath).pipe(res);
  } catch {
    send(res, 404, "Not Found");
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Heimdall landing page: http://localhost:${PORT}`);
  console.log(`App: http://localhost:3000 · API docs: http://localhost:4002/docs`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
