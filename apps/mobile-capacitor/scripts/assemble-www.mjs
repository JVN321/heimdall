#!/usr/bin/env node
/**
 * Assembles the Capacitor web root from the already-built browser artifacts.
 *
 * Layout required by MF2: the shell owns `/` and the remotes are served from
 * `/remotes/<name>/`, which is exactly what the shell's production remote URLs
 * expect (`/remotes/mfe-loyalty/remoteEntry.js`).
 */
import { cp, mkdir, rm, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const appDir = resolve(scriptDir, "..");
const appsDir = resolve(appDir, "..");
const wwwDir = resolve(appDir, "www");

const REMOTES = ["mfe-loyalty", "mfe-shows", "mfe-limits"];

async function requireDir(path, label) {
  try {
    const info = await stat(path);
    if (!info.isDirectory()) throw new Error("not a directory");
  } catch {
    throw new Error(
      `[assemble-www] missing ${label}: ${path}\n` +
        `Build the browser apps first: pnpm --filter @resort/web-shell build && pnpm --filter "./apps/mfe-*" build`,
    );
  }
}

async function main() {
  const shellDist = resolve(appsDir, "web-shell", "dist");

  // The shell entry is the one hard requirement: without it the APK would
  // launch to a blank WebView, so fail before touching www/.
  await requireDir(shellDist, "web-shell dist");
  try {
    const index = await stat(resolve(shellDist, "index.html"));
    if (!index.isFile()) throw new Error("not a file");
  } catch {
    throw new Error(
      `[assemble-www] missing web-shell entry: ${resolve(shellDist, "index.html")}\n` +
        `Run: pnpm --filter @resort/web-shell build`,
    );
  }

  const remoteDirs = [];
  for (const remote of REMOTES) {
    const dist = resolve(appsDir, remote, "dist");
    await requireDir(dist, `${remote} dist`);
    const entry = resolve(dist, "remoteEntry.js");
    try {
      const info = await stat(entry);
      if (!info.isFile()) throw new Error("not a file");
    } catch {
      throw new Error(
        `[assemble-www] missing ${remote} entry: ${entry}\n` +
          `Run: pnpm --filter @resort/${remote} build`,
      );
    }
    remoteDirs.push([remote, dist]);
  }

  await rm(wwwDir, { recursive: true, force: true });
  await mkdir(resolve(wwwDir, "remotes"), { recursive: true });
  await cp(shellDist, wwwDir, { recursive: true });

  for (const [remote, dist] of remoteDirs) {
    await cp(dist, resolve(wwwDir, "remotes", remote), { recursive: true });
  }

  console.log(
    `[assemble-www] ok → ${wwwDir} (shell + ${REMOTES.length} remotes: ${REMOTES.join(", ")})`,
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
