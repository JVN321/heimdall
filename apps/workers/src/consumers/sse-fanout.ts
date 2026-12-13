import { createServer } from "node:http";
import type { Server, ServerResponse } from "node:http";

import { metricsSnapshot, setSseClients, startManualSpan } from "@resort/observability";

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
    if (req.url === "/metrics") {
      res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      res.end(`${JSON.stringify(metricsSnapshot(), null, 2)}\n`);
      return;
    }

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

    // One span per live connection. It ends on disconnect, so duration is the
    // time the guest actually listened — which is the interesting number.
    const span = startManualSpan(
      "sse.connection",
      { "http.request.method": "GET", "http.route": "/events" },
      { kind: "server" },
    );
    clients.add(res);
    setSseClients(clients.size);

    req.on("close", () => {
      span.end();
      clients.delete(res);
      setSseClients(clients.size);
    });
  });

  const heartbeat = setInterval(() => {
    for (const client of clients) client.write(": ping\n\n");
  }, 25_000);

  // Refresh so the gauge never goes stale between client churn and scrapes.
  const clientGauge = setInterval(() => setSseClients(clients.size), 15_000);

  await new Promise<void>((resolve) => server.listen(env.ssePort, resolve));

  const handle = await runConsumer({
    groupId: "sse-fanout",
    topics: [
      "domain.account.v1",
      "domain.wallet.v1",
      "domain.reservation.v1",
      "domain.limit.v1",
      "domain.cage.v1",
      "domain.show.v1",
      "domain.property.v1",
      "domain.tier.v1",
      "domain.perk.v1",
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
      clearInterval(clientGauge);
      await handle.stop();
      for (const client of clients) client.end();
      clients.clear();
      setSseClients(0);
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
