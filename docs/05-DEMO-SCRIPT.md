# 05 — Demo Script

The handbook is explicit about order:

> *"The recording must begin by presenting the PowerPoint deck with a clear
> walkthrough explaining each slide, followed by a live application demo
> featuring the presenter's voice explaining both what the application is doing
> on screen and what is happening behind the scenes across the architecture."*

So: **deck first, then live demo.** Two parts, one recording, target **15 minutes**.

Two things the panel is scoring that are easy to forget:

- **"what is happening behind the scenes"** — narration must say *why* something
  happens, not just *what* appears. "This is a cache hit; the BFF never touched
  Postgres" is the sentence that earns the point.
- **Continuity** — one speaker, one voice, no music over the explanation. The
  requirement literally says "capture your voice".

---

## Recording setup (30 minutes, do it the night before)

| Item | Setting |
|---|---|
| Resolution | 1920×1080, 30 fps, one monitor |
| Voice | USB mic or headset, −12 dB peaks, no noise gate pumping |
| Cursor | Highlight clicks, hide desktop icons |
| Terminal | 18 pt, dark, no transparency |
| Browser | One window, no extensions, bookmarks bar hidden, zoom 110% |
| Tabs pre-opened | app, GraphiQL, OpenAPI docs, Redpanda Console, SigNoz, GitHub PR, deck |
| Notifications | Do Not Disturb, phone on silent, Slack closed |
| Recorder | OBS scene 1 = deck, scene 2 = app, scene 3 = terminal, scene 4 = dashboard |

Record **segment by segment**, then assemble. One 15-minute take will have a
mistake at minute 11 and you will not have time to redo it.

---

## Part A — Deck walkthrough (≈8:30)

Ten slides, ~50 seconds each, one rubric row per slide. Lead every slide with the
**claim**, then the **proof**.

| Time | Slide | Say this (almost verbatim) | Show |
|---|---|---|---|
| 0:00 | **0. Cold open** | "This is a solo build: three platforms, two micro-frontends, two BFFs, two databases, a CDC pipeline, a security gate and an observability stack. Every claim in the next 15 minutes is backed by something running." | Architecture diagram, slowly zooming |
| 0:30 | **1. Problem & scope** | One sentence on the brief. One sentence on the constraint: "one person, 32 hours, so the architecture had to be pre-built and the domain swapped in." | Brief → domain nouns table |
| 1:15 | **2. Cross-platform** | "One product, two thin shells, one shared core. Expo for iOS and Android, Rspack for web, and `packages/ui` renders the same component file on all three through react-native-web." | Side-by-side: web, iOS sim, Android emulator, same screen |
| 2:05 | **3. MFE** | "Two remotes, composed at runtime. Each has its own CI job and its own deploy URL — the shell does not know their build. If a remote fails, the shell degrades to a skeleton instead of a white screen." | Two deploy badges + runtime manifest + the fallback |
| 2:55 | **4. BFF** | "Two BFFs, because the clients are different. Web gets a cookie session and GraphQL aggregation; mobile gets bearer tokens, REST resources and a delta-sync endpoint. That is the BFF pattern, not a gateway." | Two folders, two `/healthz`, two contracts |
| 3:40 | **5. Protocol** | "GraphQL with persisted queries and DataLoader on web; OpenAPI 3.1 on mobile with a generated client. Structured contracts, versioned, validated with Zod at the boundary." | GraphiQL + Scalar docs |
| 4:25 | **6. Caching** | "Three tiers: TanStack Query on the client, ETag and CDN at the edge, Valkey cache-aside behind the BFF. Invalidation comes from the CDC stream, not from TTL guesswork. Steady-state hit ratio is 9x percent." | Hit-ratio chart + `x-cache` headers |
| 5:10 | **7. Polyglot** | "Postgres owns invariants — money, state machines, the outbox. Mongo owns shape-shifting documents — feeds, external payloads, agent transcripts. They are joined by an idempotent projector, never a dual write." | One request, two stores, one trace |
| 5:55 | **8. Streaming + CDC** | "The write path commits the row and the outbox event in one transaction. Debezium reads the WAL, Redpanda fans out, and four consumers act: invalidate cache, project the read model, push to the browser, write the audit trail. End to end, under 500 milliseconds." | The pipeline diagram, then the live number |
| 6:40 | **9. Security** | "Every PR runs Semgrep, CodeQL, Trivy, Gitleaks, zizmor and a ZAP baseline, plus an AI reviewer that reads our architecture rules. Required checks, signed commits, branch protection." | The red PR (still image here, live later) |
| 7:20 | **10. Observability** | "OpenTelemetry everywhere, one trace across HTTP, Postgres and Kafka, logs joined by trace ID, and five alerts with runbooks. The async hop joins the same trace because we propagate `traceparent` in the message headers." | One 8-span waterfall |
| 8:00 | **11. Scaling & legacy** | "Two slides the rubric calls theoretical — but the load numbers are measured, and the legacy adapter is not a drawing." | k6 output, HPA event log, legacy diagram |
| 8:30 | **Handoff** | "Now the application, live, in the same order as the rubric." | Cut to app |

> If you must cut deck time, cut slides 1 and 2. Never cut 8, 9 or 10.

---

## Part B — Live demo (≈6:30)

Rehearse this exact sequence **three times**. It is the part that can fail.

### B1. Three platforms, one component (0:45)

**Do**
1. Web: open the operations screen.
2. iOS simulator: same screen, side by side.
3. Android emulator: same screen.
4. Show `packages/ui/StatusCard.tsx` in the editor — one file.

**Say**
> "Same component file, three renderers. The only platform branches are the ones
> you see commented here: camera and push. Everything else is shared."

**Evidence:** three windows in one frame. Do not cut between them; the panel
must see them simultaneously.

---

### B2. MFE composition + graceful failure (0:50)

**Do**
1. DevTools → Network → filter `remoteEntry.js`. Reload. Show two different
   origins loading.
2. In `remotes.json`, point `operations` at a dead port. Reload.
3. Shell renders, `operations` shows the skeleton + "unavailable" chip.
4. Restore. Reload. It comes back without a shell rebuild.

**Say**
> "The shell fetches the manifest at runtime. Watch what happens when a remote is
> gone: the host survives, the boundary catches it, and the rest of the product
> is still usable. That is the difference between a micro-frontend and a folder."

**Evidence:** two origins in the network panel + the fallback state.

---

### B3. BFF protocol (0:40)

**Do**
1. GraphiQL: run one query with a persisted-query hash. Then send a bogus hash →
   rejected with a structured error.
2. `/docs`: show the OpenAPI page. Expand one operation, show the schema.
3. Show one Zod validation failure returning a 422 with field paths.

**Say**
> "Two clients, two protocols, both schema-first. Persisted queries mean the
> browser sends a hash, not a document — smaller payloads, no arbitrary queries
> in production."

---

### B4. Cache hit, then invalidation (1:00)

**Do**
1. Hit the read endpoint twice. DevTools: first `x-cache: MISS`, second `HIT`.
2. Open the cache dashboard: hit ratio number, p50/p95 by prefix.
3. Open a second browser window on the same feed.
4. In terminal, run the update (see B5) — **without** moving to B5 yet.
5. Back in window 1, refresh: `MISS` then fresh data.

**Say**
> "The second read never reached Postgres. Then the invalidation you are about to
> see is not a TTL expiring — it is an event. The cache consumer evicted the tag
> within a second of the database commit."

**Evidence:** `x-cache` headers + hit ratio + eviction log line.

---

### B5. The money shot: CDC → UI (1:10)

**Do**
1. Browser window A: the operations list, visible.
2. Terminal, split-screen, typed live:
   ```bash
   psql $DATABASE_URL -c \
     "update orders set status='shipped', shipped_at=now() where id='…';"
   ```
   Add `\timing on` first so the panel sees the commit time.
3. Without touching the browser: the row updates, a toast appears, the counter
   increments.
4. Switch to Redpanda Console: show the message with `traceparent` in headers.
5. Switch to SigNoz: open the trace. Walk the spans: `postgres → debezium →
   redpanda → projector → cache-invalidate → sse`.

**Say**
> "One SQL update. The application did not poll. The event went through the
> outbox, Debezium read the write-ahead log, Redpanda fanned out to four
> consumers, and the browser got it over SSE. This trace is one trace, including
> the asynchronous hop, because we propagate the trace context in the Kafka
> headers."

**Evidence:** the UI changing with no refresh + the trace waterfall. This is the
single most important 70 seconds of the submission.

---

### B6. Polyglot persistence (0:35)

**Do**
1. Run one query in psql: `select * from orders where id=…`.
2. Run one in `mongosh`: the feed document for the same aggregate.
3. In the trace, show both spans under one request.

**Say**
> "Postgres has the invariant. Mongo has the document that changes shape — the
> feed item with the actor, the rendered text and the external payload. The
> projector is keyed by event id, so replaying the topic is free."

---

### B7. Security gate, live (0:55)

**Do**
1. GitHub: open the pre-made PR `demo/planted-vulnerability`.
2. Show 4 red checks: Gitleaks (secret), Semgrep (SQL injection), CodeQL
   (dataflow), Trivy (vulnerable base image).
3. Click one annotation → the exact line.
4. Scroll to the AI reviewer comment: it cites the architecture rule file.
5. Show "Merging is blocked" + the branch protection rule.

**Say**
> "This is the workflow, not a badge. A secret, an injection, a vulnerable image
> and an unpinned action all fail the build, and the merge button is disabled by
> policy."

**Evidence:** red checks, annotations, blocked merge. Pre-open this PR; do not
create it live.

---

### B8. Observability and alerting (0:55)

**Do**
1. SigNoz: services list, error rate, p95.
2. Terminal: `docker stop projector`.
3. Wait ~40 s. The alert appears in Slack/Telegram with the runbook link.
4. SigNoz: consumer-lag panel spikes.
5. `docker start projector`. Lag returns to zero.

**Say**
> "The alert is not CPU. It is consumer lag, which is the thing that actually
> breaks this system. It carries a runbook link, and the dashboard shows recovery"

**Evidence:** the notification. If the webhook is flaky, pre-record this segment
and say "recorded a moment ago" — honesty beats a dead 40-second pause.

---

### B9. Legacy integration (0:40)

**Do**
1. Terminal: `curl` the adapter endpoint that calls the SOAP simulator.
2. Show the SOAP XML request and the JSON response side by side.
3. Show the MCP tool list: `legacy.getCustomer`, `legacy.listInvoices`
   (read-only), `legacy.createTicket` (requires approval).
4. Show the approval prompt in the agent panel.

**Say**
> "The legacy system has no API for agents and no cloud scale. We put a facade in
> front of it, an anti-corruption layer that speaks SOAP, CDC for the read path
> so we never hammer the mainframe, and an MCP gateway that exposes exactly three
> tools. Writes require human approval — the agent cannot mutate the legacy
> system on its own."

**Evidence:** a real SOAP round trip + the tool policy.

---

### B10. Close (0:20)

**Do**
1. Back to the architecture diagram.
2. One line per rubric row on screen as a checklist.

**Say**
> "Ten requirements, ten working artifacts, one person. The repo, the deck and the
> traces are linked in the submission."

---

## Failure playbook (rehearse these)

| Failure | Say | Do |
|---|---|---|
| Broker won't start | "The event spine is down, so I'll show the recorded trace and the fallback path." | Cut to pre-recorded B5 clip, then show the fallback with `LISTEN/NOTIFY` |
| Remote 404s | "This is the failure mode I designed for." | Show the skeleton, then restore and continue — turn it into B2 |
| Alert doesn't fire | "I recorded this firing 10 minutes ago." | Play the clip |
| Emulator won't boot | "Native build is on the device here." | Show the physical phone recording, pre-recorded |
| Network dies | nothing | Everything except GitHub is local; GitHub tab pre-loaded |

**Rule:** never debug live. Narrate the fallback, move on. The panel scores
composure as much as correctness.

---

## Post-production checklist

- [ ] Audio normalized to −16 LUFS, no clipping, no music over speech
- [ ] 1080p, < 1.5 GB, unlisted YouTube or Drive link with "anyone with link"
- [ ] Chapters: 00:00 Deck · 08:30 Demo
- [ ] Captions on (auto is fine, fix technical terms)
- [ ] Deck PDF exported with fonts embedded
- [ ] Repo README has: one-liner, architecture image, `make up`, demo link, video link
- [ ] Every rubric row has a timestamp in the video description
