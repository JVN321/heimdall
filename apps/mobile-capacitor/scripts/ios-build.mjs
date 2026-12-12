#!/usr/bin/env node
/**
 * Guarded iOS build. Capacitor generates the Xcode project on any host, but the
 * compile step needs macOS + Xcode; this script refuses to pretend otherwise on
 * Linux/Windows, then syncs the web assets and runs `xcodebuild` for the
 * simulator (no signing required).
 *
 * Usage: pnpm --filter @resort/mobile build:ios
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const appDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const projectPath = resolve(appDir, "ios", "App", "App.xcodeproj");

function fail(message) {
  console.error(`[ios-build] ${message}`);
  process.exit(1);
}

function run(command, args) {
  execFileSync(command, args, { cwd: appDir, stdio: "inherit" });
}

if (process.platform !== "darwin") {
  fail(
    [
      `iOS builds require macOS (this host is ${process.platform}).`,
      "The Xcode project is already generated and synced; build it on a Mac with:",
      "  pnpm --filter @resort/mobile cap:sync:ios",
      "  open apps/mobile-capacitor/ios/App/App.xcodeproj",
      "Details: docs/IOS.md in the repo root.",
    ].join("\n"),
  );
}

if (!existsSync(projectPath)) {
  fail(`missing ${projectPath}; run: pnpm --filter @resort/mobile exec cap add ios`);
}

try {
  execFileSync("xcodebuild", ["-version"], { stdio: "ignore" });
} catch {
  fail("xcodebuild not found. Install Xcode 16+ and run `sudo xcode-select -s /Applications/Xcode.app`.");
}

run("node", ["scripts/assemble-www.mjs"]);
run("pnpm", ["exec", "cap", "sync", "ios"]);

// Xcode generates the "App" scheme the first time the project is opened. Until
// then xcodebuild has nothing to build, so say that instead of failing opaquely.
const list = execFileSync("xcodebuild", ["-project", projectPath, "-list", "-json"], {
  cwd: appDir,
  encoding: "utf8",
});
const schemes = (() => {
  try {
    return JSON.parse(list).project?.schemes ?? [];
  } catch {
    return [];
  }
})();

if (!schemes.includes("App")) {
  fail(
    "the App scheme does not exist yet. Open ios/App/App.xcodeproj in Xcode once " +
      "(it generates the scheme), then re-run: pnpm --filter @resort/mobile build:ios",
  );
}

run("xcodebuild", [
  "-project",
  projectPath,
  "-scheme",
  "App",
  "-configuration",
  "Debug",
  "-sdk",
  "iphonesimulator",
  "-destination",
  "generic/platform=iOS Simulator",
  "-derivedDataPath",
  resolve(appDir, "ios", "App", "build"),
  "CODE_SIGNING_ALLOWED=NO",
  "build",
]);

console.log("[ios-build] ok — simulator .app in ios/App/build/Build/Products/Debug-iphonesimulator");
