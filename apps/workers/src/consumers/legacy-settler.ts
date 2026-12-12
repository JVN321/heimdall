import { env } from "../env.js";
import type { DomainEvent } from "../env.js";
import { createKafka, runConsumer } from "../kafka.js";
import type { ConsumerHandle } from "../kafka.js";

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function settlementEnvelope(event: DomainEvent): string {
  const accountId = String(event.payload.accountId ?? "unknown");
  const points = String(event.payload.points ?? 0);
  return `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cage="http://resort.example/legacy/cage">
  <soapenv:Body>
    <cage:postCompSettlement>
      <cage:idempotencyKey>${escapeXml(event.eventId)}</cage:idempotencyKey>
      <cage:cageMemberId>${escapeXml(accountId)}</cage:cageMemberId>
      <cage:points>${escapeXml(points)}</cage:points>
    </cage:postCompSettlement>
  </soapenv:Body>
</soapenv:Envelope>`;
}

/**
 * Settles comp redemptions against the slow legacy mainframe, asynchronously.
 * The guest never waits on SOAP: failures go to domain.dlq.v1 for replay.
 */
export async function startLegacySettler(): Promise<ConsumerHandle> {
  const kafka = createKafka("resort-legacy-settler");
  const producer = kafka.producer();
  await producer.connect();

  let consecutiveFailures = 0;
  let openUntil = 0;

  const toDlq = async (event: DomainEvent, reason: string) => {
    await producer.send({
      topic: "domain.dlq.v1",
      messages: [
        {
          key: event.eventId,
          value: JSON.stringify({ ...event, dlqReason: reason, deadAt: new Date().toISOString() }),
        },
      ],
    });
  };

  const handle = await runConsumer({
    groupId: "legacy-settler",
    topics: ["domain.wallet.v1"],
    handler: async (event) => {
      const isCompRedemption =
        event.type === "wallet.debited" && event.payload.source === "COMP";
      if (!isCompRedemption) return;

      if (Date.now() < openUntil) {
        await toDlq(event, "circuit_open");
        return;
      }

      try {
        const response = await fetch(env.legacySoapUrl, {
          method: "POST",
          headers: { "content-type": "text/xml" },
          body: settlementEnvelope(event),
          signal: AbortSignal.timeout(4_000),
        });
        if (!response.ok) throw new Error(`SOAP ${response.status}`);
        consecutiveFailures = 0;

        console.log(
          JSON.stringify({
            level: "info",
            worker: "legacy-settler",
            eventId: event.eventId,
            settled: true,
          }),
        );
      } catch (error) {
        consecutiveFailures += 1;
        if (consecutiveFailures >= 3) openUntil = Date.now() + 30_000;
        await toDlq(event, error instanceof Error ? error.message : "settlement_failed");
      }
    },
  });

  return {
    stop: async () => {
      await handle.stop();
      await producer.disconnect();
    },
  };
}
