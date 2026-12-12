import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Tiny static server for the standalone legacy cage simulator.
 *
 * The page is intentionally build-free: it is one HTML file that POSTs straight
 * to bff-mobile on :4002. This process only serves bytes, so it can stay up
 * beside the rest of the stack without touching the app toolchain.
 */
const ROOT = resolve(fileURLToPath(new URL("../tools/legacy-cage/", import.meta.url)));
const PORT = Number(process.env.LEGACY_CAGE_PORT ?? 8095);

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

  const relative = pathname.replace(/^\/+/, "") || "index.html";
  const filePath = resolve(ROOT, relative.endsWith("/") ? relative + "index.html" : relative);

  // Never escape the tool directory, even if the URL contains ../ segments.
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
  console.log(`Legacy cage simulator: http://localhost:${PORT}`);
  console.log("POST target: http://localhost:4002/api/v1/legacy/game-play");
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
