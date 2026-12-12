import { logger } from "@resort/observability";

import { WORKERS, workerTopics } from "./index.js";

// P0 sanity output. Real consumers are implemented in P4 and each runs via `pnpm --filter`.
for (const name of WORKERS) {
  logger.info({ worker: name, topics: workerTopics(name) }, "worker not started (P4)");
}
