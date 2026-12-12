import { createServer } from "node:http";
import type { Server, ServerResponse } from "node:http";

import { env } from "../env.js";
import { runConsumer } from "../kafka.js";
import type { ConsumerHandle } from "../kafka.js";

const clients = new Set<ServerResponse>();

/**
 * Server-Sent Events fan-out. `id:` is the event id, so a browser can resume
 * with Last-Event-ID; the UI never polls for wallet or seat changes.
 */
export async function startSseFanout(): Promise<ConsumerHandle> {
  const server: Server = createServer((req, res) => {
    if (req.url !== "/events") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ status: "ok", service: "sse-fanout", clients: clients.size }));
      return;
    }

    res.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "access-control-allow-origin": "*",
      "x-accel-buffering": "no",
    });
    res.write("retry: 2000\n\n");
    clients.add(res);

    req.on("close", () => {
      clients.delete(res);
    });
  });

  const heartbeat = setInterval(() => {
    for (const client of clients) client.write(": ping\n\n");
  }, 25_000);

  await new Promise<void>((resolve) => server.listen(env.ssePort, resolve));

  const handle = await runConsumer({
    groupId: "sse-fanout",
    topics: [
      "domain.account.v1",
      "domain.wallet.v1",
      "domain.reservation.v1",
      "domain.limit.v1",
      "domain.show.v1",
      "domain.property.v1",
    ],
    handler: async (event) => {
      const frame = `id: ${event.eventId}\ndata: ${JSON.stringify({
        type: event.type,
        payload: event.payload,
        receivedAt: event.receivedAt,
      })}\n\n`;
      for (const client of clients) client.write(frame);
    },
  });

  return {
    stop: async () => {
      clearInterval(heartbeat);
      await handle.stop();
      for (const client of clients) client.end();
      clients.clear();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
