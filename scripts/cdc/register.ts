import { readFileSync } from "node:fs";

/**
 * Registers (or updates) the Debezium outbox connector via the Kafka Connect
 * REST API. Run after `pnpm docker:up` and before `pnpm cdc:smoke`.
 */
const connectUrl = process.env.KAFKA_CONNECT_URL ?? "http://localhost:8083";
const connectorName = process.env.DEBEZIUM_CONNECTOR ?? "resort-outbox";
const configPath = process.env.DEBEZIUM_CONFIG ?? "infra/debezium/postgres-outbox.json";

const config = JSON.parse(readFileSync(configPath, "utf8")) as Record<string, unknown>;

async function waitForConnect(): Promise<void> {
  for (let attempt = 1; attempt <= 60; attempt += 1) {
    try {
      const res = await fetch(`${connectUrl}/`);
      if (res.ok) {
        console.log(`✔ Kafka Connect is up after ${attempt}s`);
        return;
      }
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 1_000));
  }
  throw new Error(`Kafka Connect not reachable at ${connectUrl}`);
}

async function upsertConnector(): Promise<void> {
  const res = await fetch(`${connectUrl}/connectors/${connectorName}/config`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(config),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`Connector registration failed (${res.status}): ${body}`);
  console.log(`✔ connector ${connectorName} accepted`);
}

async function waitForRunning(): Promise<void> {
  for (let attempt = 1; attempt <= 90; attempt += 1) {
    const res = await fetch(`${connectUrl}/connectors/${connectorName}/status`);
    if (res.ok) {
      const status = (await res.json()) as {
        connector: { state: string };
        tasks: Array<{ state: string }>;
      };
      const tasksRunning = status.tasks.every((t) => t.state === "RUNNING");
      if (status.connector.state === "RUNNING" && tasksRunning) {
        console.log(`✔ connector ${connectorName} RUNNING (${status.tasks.length} task)`);
        return;
      }
    }
    await new Promise((r) => setTimeout(r, 1_000));
  }
  throw new Error(`Connector ${connectorName} did not reach RUNNING`);
}

try {
  await waitForConnect();
  await upsertConnector();
  await waitForRunning();
  console.log("✔ CDC registration complete");
} catch (error) {
  console.error(`✘ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
