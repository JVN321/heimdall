import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { assembleWww, NATIVE_BRIDGE_TAG, REMOTES } from "./assemble-www.mjs";

const roots = [];

async function fixture({ withShell = true, withRemotes = true } = {}) {
  const root = await mkdtemp(join(tmpdir(), "heimdall-www-"));
  roots.push(root);
  const appsDir = join(root, "apps");

  if (withShell) {
    const dist = join(appsDir, "web-shell", "dist");
    await mkdir(dist, { recursive: true });
    await writeFile(
      join(dist, "index.html"),
      "<html><body><div id=\"root\"></div></body></html>",
      "utf8",
    );
    await writeFile(join(dist, "manifest.webmanifest"), "{}", "utf8");
  }

  if (withShell) {
    const publicDir = join(appsDir, "web-shell", "public");
    await mkdir(publicDir, { recursive: true });
    await writeFile(join(publicDir, "native-bridge.js"), "// bridge", "utf8");
  }

  if (withRemotes) {
    for (const remote of REMOTES) {
      const dist = join(appsDir, remote, "dist");
      await mkdir(dist, { recursive: true });
      await writeFile(join(dist, "remoteEntry.js"), `// ${remote}`, "utf8");
    }
  }

  return { root, appsDir, wwwDir: join(root, "www") };
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("assembleWww", () => {
  it("copies the shell and every remote into the MF2 layout", async () => {
    const { appsDir, wwwDir } = await fixture();
    await assembleWww({ appsDir, wwwDir });

    const html = await readFile(join(wwwDir, "index.html"), "utf8");
    expect(html).toContain('id="root"');
    expect(html).toContain(NATIVE_BRIDGE_TAG);
    expect(await readFile(join(wwwDir, "native-bridge.js"), "utf8")).toContain("bridge");
    for (const remote of REMOTES) {
      await expect(access(join(wwwDir, "remotes", remote, "remoteEntry.js"))).resolves.toBeUndefined();
    }
  });

  it("fails loudly when the shell build is missing", async () => {
    const { appsDir, wwwDir } = await fixture({ withShell: false });
    await expect(assembleWww({ appsDir, wwwDir })).rejects.toThrow(/web-shell/);
  });

  it("fails loudly when a remote build is missing", async () => {
    const { appsDir, wwwDir } = await fixture({ withRemotes: false });
    await expect(assembleWww({ appsDir, wwwDir })).rejects.toThrow(/mfe-loyalty/);
  });
});
