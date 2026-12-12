/**
 * P0 gate helper: proves the machine and the compose stack are actually usable.
 * No mocks: every check shells out to the real tool or opens the real port.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";

type Outcome = { name: string; ok: boolean; required: boolean; detail: string };

const results: Outcome[] = [];

function sh(cmd: string, args: string[], timeout = 20_000) {
  const res = spawnSync(cmd, args, { encoding: "utf8", timeout });
  return {
    code: res.status ?? 1,
    out: (res.stdout ?? "").trim(),
    err: (res.stderr ?? "").trim(),
  };
}

function record(name: string, ok: boolean, detail: string, required = true) {
  results.push({ name, ok, required, detail });
}

function major(version: string): number {
  const m = version.match(/(\d+)/);
  return m ? Number(m[1]) : 0;
}

function portOpen(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ host: "127.0.0.1", port, timeout: 900 });
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("timeout", () => {
      socket.destroy();
      resolve(false);
    });
    socket.once("error", () => resolve(false));
  });
}

function parseComposePs(raw: string): Array<{ Service: string; State: string; Health?: string }> {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) return parsed as Array<{ Service: string; State: string; Health?: string }>;
    if (parsed && typeof parsed === "object") return [parsed as { Service: string; State: string; Health?: string }];
  } catch {
    // Older compose versions emit one JSON object per line.
    return raw
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line) as { Service: string; State: string; Health?: string });
  }
  return [];
}

async function main() {
  // 1. Toolchain
  const nodeVersion = process.versions.node;
  record(
    "node >= 22",
    major(nodeVersion) >= 22,
    `v${nodeVersion}`,
  );

  const pnpm = sh("pnpm", ["-v"]);
  record("pnpm", pnpm.code === 0 && major(pnpm.out) >= 10, `v${pnpm.out || "missing"}`);

  const docker = sh("docker", ["info", "--format", "{{.ServerVersion}}"]);
  record("docker engine", docker.code === 0, docker.out || docker.err.split("\n")[0] || "unreachable");

  const compose = sh("docker", ["compose", "config", "--quiet"]);
  record("compose config", compose.code === 0, compose.code === 0 ? "valid" : compose.err.split("\n")[0] ?? "invalid");

  const java = sh("java", ["-version"]);
  const javaLine = (java.err || java.out).split("\n")[0] ?? "";
  record("java >= 21", java.code === 0 && major(javaLine) >= 21, javaLine || "missing");

  const gradle = sh("gradle", ["-v"]);
  record("gradle", gradle.code === 0, gradle.code === 0 ? "available" : "missing", false);

  // 2. Compose services
  const ps = sh("docker", ["compose", "ps", "--format", "json"]);
  const services = parseComposePs(ps.out);
  const expected = ["postgres", "mongo", "valkey", "redpanda", "redpanda-console"];

  for (const name of expected) {
    const svc = services.find((s) => s.Service === name);
    const running = svc?.State?.toLowerCase() === "running";
    const healthy = !svc?.Health || svc.Health.toLowerCase() === "healthy";
    record(
      `container: ${name}`,
      running && healthy,
      svc ? `${svc.State}${svc.Health ? ` / ${svc.Health}` : ""}` : "not created (run pnpm docker:up)",
    );
  }

  // 3. Real protocol checks (not just container state)
  const wal = sh("docker", [
    "compose",
    "exec",
    "-T",
    "postgres",
    "psql",
    "-U",
    "resort",
    "-d",
    "resort",
    "-tAc",
    "show wal_level",
  ]);
  record("postgres wal_level=logical", wal.code === 0 && wal.out === "logical", wal.out || wal.err.split("\n")[0] || "query failed");

  const rs = sh("docker", [
    "compose",
    "exec",
    "-T",
    "mongo",
    "mongosh",
    "--quiet",
    "--eval",
    "rs.status().members[0].stateStr",
  ]);
  record("mongo replica set rs0", rs.code === 0 && rs.out.includes("PRIMARY"), rs.out || rs.err.split("\n")[0] || "not initiated");

  // 4. Ports
  for (const port of [5432, 27017, 6379, 9092, 8080]) {
    const open = await portOpen(port);
    record(`port ${port}`, open, open ? "listening" : "closed");
  }

  // 5. Host capacity (warn only — the build is sized for 15 GiB)
  const freeGb = os.freemem() / 1024 ** 3;
  record("free RAM > 1.5 GiB", freeGb > 1.5, `${freeGb.toFixed(1)} GiB free`, false);

  const disk = sh("df", ["-h", process.cwd()]);
  const diskLine = disk.out.split("\n")[1] ?? "";
  const avail = diskLine.split(/\s+/)[3] ?? "?";
  record("disk space", avail !== "?", `${avail} available`, false);

  record(".env present", fs.existsSync(".env"), fs.existsSync(".env") ? "found" : "copy .env.example -> .env", false);

  // Report
  const nameWidth = Math.max(...results.map((r) => r.name.length));
  for (const r of results) {
    const icon = r.ok ? "\u2714" : r.required ? "\u2718" : "\u26a0";
    const status = r.ok ? "ok" : r.required ? "FAIL" : "warn";
    console.log(`${icon} ${r.name.padEnd(nameWidth)}  ${status.padEnd(4)}  ${r.detail}`);
  }

  const failed = results.filter((r) => r.required && !r.ok);
  const passed = results.filter((r) => r.ok).length;
  console.log(`\n${passed}/${results.length} checks passed, ${failed.length} required failure(s).`);

  if (failed.length > 0) {
    console.log("\nFix the failures above, then re-run `pnpm doctor:env`.");
    process.exitCode = 1;
  }
}

void main();
