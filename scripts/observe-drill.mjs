#!/usr/bin/env node
/**
 * Deterministic alert drills for rubric #8. Does not start the stack.
 *
 *   node scripts/observe-drill.mjs --p95      # drive HTTP p95 above 800 ms
 *   node scripts/observe-drill.mjs --sse      # hold one SSE client open
 *   node scripts/observe-drill.mjs --status   # read both /metrics snapshots
 *
 * --p95 relies on the BFF being started with OBSERVE_FAULT_ENABLED=true; the
 * script proves the hook is armed before it burns requests, so a silent no-op
 * cannot masquerade as a fired alert. The rule needs 2 minutes of breaches.
 *
 * Env: BFF_WEB_URL (default http://localhost:4001), SSE_URL
 *      (default http://localhost:4010/events).
 */
const BFF_WEB = (process.env.BFF_WEB_URL ?? "http://localhost:4001").replace(/\/+$/, "");
const SSE_URL = process.env.SSE_URL ?? "http://localhost:4010/events";

function arg(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  if (index === -1) return fallback;
  const value = process.argv[index + 1];
  return value && !value.startsWith("--") ? value : fallback;
}

function usage() {
  console.log(`usage:
  node scripts/observe-drill.mjs --p95 [--requests 240] [--fault-ms 900] [--concurrency 8]
  node scripts/observe-drill.mjs --sse [--seconds 300]
  node scripts/observe-drill.mjs --status`);
}

async function metrics(base) {
  const response = await fetch(`${base}/metrics`, { signal: AbortSignal.timeout(3000) });
  if (!response.ok) throw new Error(`${base}/metrics → ${response.status}`);
  return response.json();
}

async function drillP95() {
  // p95 only crosses 800 ms when *more than 5%* of the 5-minute scrape window
  // is slow. The UI polls GraphQL continuously, so a handful of slow requests
  // is diluted away; 240 at 900 ms beats the poller even on a busy demo.
  const requests = Number(arg("requests", 240));
  const faultMs = Number(arg("fault-ms", 900));
  const concurrency = Number(arg("concurrency", 8));

  const probeStarted = Date.now();
  const probe = await fetch(`${BFF_WEB}/healthz`, {
    headers: { "x-observe-fault-ms": String(faultMs) },
    signal: AbortSignal.timeout(faultMs + 5000),
  });
  const probeMs = Date.now() - probeStarted;
  if (!probe.ok) throw new Error(`/healthz → ${probe.status}`);
  if (probeMs < faultMs * 0.8) {
    console.error(
      `  \u2718 drill not armed: /healthz answered in ${probeMs} ms, expected ≥ ${Math.round(faultMs * 0.8)} ms.\n` +
        "    Restart the BFF with OBSERVE_FAULT_ENABLED=true (see docs/OBSERVABILITY.md).",
    );
    process.exit(1);
  }
  console.log(`  \u2714 fault hook armed (${probeMs} ms for a ${faultMs} ms fault)`);

  const deadline = Date.now() + 120_000;
  let sent = 0;
  const workers = Array.from({ length: Math.max(1, concurrency) }, async () => {
    while (sent < requests && Date.now() < deadline) {
      sent += 1;
      await fetch(`${BFF_WEB}/healthz`, {
        headers: { "x-observe-fault-ms": String(faultMs) },
        signal: AbortSignal.timeout(faultMs + 5000),
      });
    }
  });
  await Promise.all(workers);

  const snapshot = await metrics(BFF_WEB).catch(() => null);
  console.log(`  \u2714 sent ${requests} slow requests at ${faultMs} ms each`);
  if (snapshot?.http) console.log(`    BFF snapshot: ${JSON.stringify(snapshot.http)}`);
  console.log(
    "\n  Wait ~2-3 minutes, then the rule `heimdall-http-p95` flips Pending → Firing\n" +
      "  (Grafana → Alerting, or `node scripts/observe-check.mjs` for its state).\n",
  );
}

async function drillSse() {
  const seconds = Number(arg("seconds", 300));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), seconds * 1000);
  const response = await fetch(SSE_URL, {
    headers: { accept: "text/event-stream" },
    signal: controller.signal,
  });
  if (!response.ok || !response.body) throw new Error(`${SSE_URL} → ${response.status}`);

  console.log(`  \u2714 SSE client connected for ${seconds}s (Ctrl-C to drop early)`);
  const reader = response.body.getReader();
  const pump = (async () => {
    try {
      while (true) {
        const { done } = await reader.read();
        if (done) break;
      }
    } catch {
      // Abort is the normal exit.
    }
  })();

  const poll = setInterval(async () => {
    try {
      const snapshot = await metrics("http://localhost:4010");
      console.log(`    sse.clients = ${snapshot.gauges?.["sse.clients"] ?? "?"}`);
    } catch {
      // Worker not answering; the connection itself is still the proof.
    }
  }, 10_000);

  await pump;
  clearInterval(poll);
  clearTimeout(timer);
  console.log("  \u2714 SSE client closed — the `heimdall-sse-clients` rule can fire after its 2m window.");
}

async function status() {
  for (const [label, base] of [
    ["bff-web", BFF_WEB],
    ["workers", "http://localhost:4010"],
    ["bff-mobile", "http://localhost:4002"],
  ]) {
    try {
      const snapshot = await metrics(base);
      console.log(
        `${label}: provider=${snapshot.telemetryEnabled ? "otlp" : "off"} http=${JSON.stringify(snapshot.http)} gauges=${JSON.stringify(snapshot.gauges)}`,
      );
      console.log(`  counters=${JSON.stringify(snapshot.counters)}`);
    } catch (error) {
      console.log(`${label}: unreachable (${error instanceof Error ? error.message : error})`);
    }
  }
}

const mode = process.argv[2];
try {
  if (mode === "--p95") await drillP95();
  else if (mode === "--sse") await drillSse();
  else if (mode === "--status") await status();
  else {
    usage();
    process.exitCode = 2;
  }
} catch (error) {
  console.error(`  \u2718 ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
}
