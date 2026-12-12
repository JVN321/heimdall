#!/usr/bin/env node
/**
 * Assembles the Capacitor web root from the already-built browser artifacts.
 *
 * Layout required by MF2: the shell owns `/` and the remotes are served from
 * `/remotes/<name>/`, which is exactly what the shell's production remote URLs
 * expect (`/remotes/mfe-loyalty/remoteEntry.js`).
 */
import { cp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const REMOTES = ["mfe-loyalty", "mfe-shows", "mfe-limits"];
export const NATIVE_BRIDGE_SRC = 'src="/native-bridge.js"';
export const NATIVE_BRIDGE_TAG = '<script src="/native-bridge.js" defer></script>';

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

/**
 * Copies the shell to www/ and each remote to www/remotes/<name>/.
 * Fails before touching www/ when the shell entry is missing.
 */
export async function assembleWww({ appsDir, wwwDir }) {
  const shellDist = resolve(appsDir, "web-shell", "dist");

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

  // The WebView loads the shell bundle, and apps must not import another app,
  // so the camera bridge is injected as a plain script at boot. It is a no-op
  // outside a native platform.
  const bridgeSource = resolve(appsDir, "web-shell", "public", "native-bridge.js");
  try {
    await cp(bridgeSource, resolve(wwwDir, "native-bridge.js"));
    const indexPath = resolve(wwwDir, "index.html");
    const html = await readFile(indexPath, "utf8");
    if (!html.includes(NATIVE_BRIDGE_SRC) && html.includes("</body>")) {
      await writeFile(indexPath, html.replace("</body>", `  ${NATIVE_BRIDGE_TAG}\n  </body>`), "utf8");
    }
  } catch {
    // A shell build without the bridge still ships; the Desk falls back to the
    // still-capture input, so this is a warning, not a failed assembly.
    console.warn("[assemble-www] native camera bridge not injected (source missing)");
  }

  console.log(
    `[assemble-www] ok → ${wwwDir} (shell + ${REMOTES.length} remotes: ${REMOTES.join(", ")})`,
  );
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const scriptDir = dirname(fileURLToPath(import.meta.url));
  const appDir = resolve(scriptDir, "..");
  assembleWww({
    appsDir: resolve(appDir, ".."),
    wwwDir: resolve(appDir, "www"),
  }).catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
