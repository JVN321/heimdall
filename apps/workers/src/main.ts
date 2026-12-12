import { startLegacySettler } from "./consumers/legacy-settler.js";
import { startMongoProjector } from "./consumers/mongo-projector.js";
import { startSseFanout } from "./consumers/sse-fanout.js";
import { startValkeyInvalidator } from "./consumers/valkey-invalidator.js";
import { env } from "./env.js";

/**
 * All four consumers in one process for the hackathon, each with its own
 * consumer group. Scale-out later = one deployment per worker name.
 */
async function main() {
  console.log(
    JSON.stringify({
      level: "info",
      msg: "workers starting",
      brokers: env.brokers,
      ssePort: env.ssePort,
    }),
  );

  const handles = await Promise.all([
    startValkeyInvalidator(),
    startMongoProjector(),
    startSseFanout(),
    startLegacySettler(),
  ]);

  console.log(
    JSON.stringify({
      level: "info",
      msg: "workers ready",
      consumers: ["valkey-invalidator", "mongo-projector", "sse-fanout", "legacy-settler"],
    }),
  );

  const shutdown = async (signal: string) => {
    console.log(JSON.stringify({ level: "info", msg: "shutting down", signal }));
    await Promise.allSettled(handles.map((handle) => handle.stop()));
    process.exit(0);
  };

  process.once("SIGTERM", () => void shutdown("SIGTERM"));
  process.once("SIGINT", () => void shutdown("SIGINT"));
}

void main();
