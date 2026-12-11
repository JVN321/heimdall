# 08 — Risk Register

Pre-decided fallbacks. The point is to never make a triage decision at 02:00.

Severity = probability × impact. **DL** = decision deadline (when you must pick
the fallback, not when you discover the problem).

---

## Tier 1 — threats to the submission itself

| # | Risk | Sev | Early signal | Mitigation | Fallback | DL |
|---|---|---|---|---|---|---|
| R1 | **Event date is not what you think** (handbook says Nov 12–13; today is Dec 11) | High | — | Confirm date + rules with the organiser in writing | If the event is < 7 days away, execute the "minimum viable rubric" cut list in `00-RUBRIC-STRATEGY.md` | **today** |
| R2 | **Commit after the 17:00 cutoff = disqualification** | Fatal | You are still coding at 16:30 | Hard stop 16:15. Tag + upload by 16:30 | Ship what is on `main`; no exceptions | Day 2 13:00 |
| R3 | **Laptop fails / disk corrupts** | Fatal | — | Every 90 min: commit + push. Keep the repo public from Day 0 | Re-image + `git clone`; Docker images cached on an external SSD | Day 0 |
| R4 | **Video not recorded** | High | 15:00 and no takes | Record section-by-section from 13:00; deck audio first | Screen-record the deck only + a 3-min app walkthrough; still a valid entry | Day 2 15:00 |
| R5 | **Venue network unusable** | High | Same wifi as 200 people | Everything local; `make up` must work offline | Hotspot tether; ship a pre-recorded demo as backup | Day 1 09:00 |

---

## Tier 2 — threats to specific points

| # | Risk | Sev | Early signal | Mitigation | Fallback | DL |
|---|---|---|---|---|---|---|
| R6 | **Debezium won't connect on the day** | High (10 pts) | Connector `FAILED` with a WAL/pgoutput error | Rehearsed twice; connector config in git; `make doctor` checks it | `pg_logical_slot_get_changes` + a 30-line poller, or `LISTEN/NOTIFY` → SSE. Say "logical replication, demoed via trigger-driven notify due to environment" | Day 1 22:00 |
| R7 | **Redpanda won't start (memory)** | High (10 pts) | Container OOM-killed | `--smp 1 --memory 1G --overprovisioned`; 4 GB free before boot | Kafka 4.4 single-node, or Redis Streams (weaker but functional) | Day 1 21:00 |
| R8 | **MFE share-scope version clash** | Med (10 pts) | Two Reacts in the bundle; hooks error | Pin `react`/`react-dom` as strict singletons; check `__webpack_share_scopes__` in devtools | Drop second remote; one remote + host still earns the point | Day 1 20:00 |
| R9 | **Expo native build/signing fails** | Med (10 pts) | EAS queue > 30 min, provisioning error | EAS dev client built **before** the event; keep the artifact | Expo Go on the simulator + a previously built APK on a real phone; never debug signing live | Day 0 |
| R10 | **SigNoz eats all RAM** | Med (10 pts) | ClickHouse OOM | Run `observe` profile only while recording; collector-only locally | SigNoz Cloud free tier; keep the collector local | Day 1 23:00 |
| R11 | **Security scanners block every PR** | Med (10 pts) | 300 Semgrep findings on first run | Start with `p/typescript` + 3 custom rules; baseline the pre-existing findings; `--severity=ERROR` only | Keep Gitleaks + Trivy + Semgrep(ERROR); drop CodeQL if it exceeds 20 min | Day 1 12:00 |
| R12 | **Agent code review spams / hallucinates** | Low (10 pts) | Comments on every line | Rules file with architecture constraints; `paths` filter; comment-only, never a required check | Remove the AI reviewer; the four scanners still earn the point | Day 1 18:00 |
| R13 | **Cache invalidation races** | Med (10 pts) | Stale reads after invalidation | Tag-based eviction + versioned keys (`feed:7:v42`) — a stale writer cannot resurrect an old key | Short TTL (5 s) + demo shows a MISS, still valid | Day 1 22:00 |
| R14 | **k3d / k6 run fails** | Low (10 pts) | Cluster won't schedule | Rehearse once; keep the YAML | Vendor sizing math + the formula slide; explicitly say "modelled, not measured" | Day 2 11:00 |
| R15 | **SOAP simulator won't talk to the adapter** | Low (10 pts) | WSDL parse error | Pin the WSDL as a fixture, not a live fetch | Show the adapter code + a recorded response; the diagram still earns most of the point | Day 2 12:00 |

---

## Tier 3 — threats to quality

| # | Risk | Sev | Early signal | Mitigation | Fallback | DL |
|---|---|---|---|---|---|---|
| R16 | **Domain brief doesn't fit the pre-built model** (e.g. offline-first, video, hardware) | High | Entities don't map to CRUD | The architecture is noun-agnostic: `orders`→whatever, CDC→whatever; only the UI screens change | Keep the domain half thin; the rubric half is 80 points | Day 1 10:00 |
| R17 | **Over-building: 12 features, none deep** | High | No rubric row is fully green by 18:00 | Ship row-by-row to green; `STATUS.md` is the scoreboard | Cut every feature not on the checklist | Day 1 18:00 |
| R18 | **Two agents edit the same file** (Antigravity + opencode) | High | Conflicting writes, lost edits | One writer per worktree (`docs/09`); commit between agent sessions | `git stash` the loser; re-apply by hand | always |
| R19 | **Context exhaustion in the coding agent** | Med | Agent forgets conventions mid-task | `AGENTS.md` + ADRs + small tasks; one concern per session | Start a fresh session with `STATUS.md` as the brief | always |
| R20 | **Demo runs long / rambles** | Med | Rehearsal > 18 min | Script with per-segment timings; record segments | Cut B1/B6 (three-platform and polyglot detail) — keep B5/B7/B8 | Day 2 15:00 |
| R21 | **Voice/audio unusable** | Med | Fan noise, echo | Headset mic, record in a quiet room, check the first take immediately | Re-record audio over the muted video in post | Day 2 15:30 |
| R22 | **Deck has no architecture diagram at 2×** | Low | Blurry export | Export PNG at 2×; keep the Mermaid source in the repo | Screenshot at 200% zoom | Day 2 13:30 |

---

## The three fallback ladders

Write these on a sticky note. They are the only fallbacks you need to remember.

### Event spine down

```
Debezium ──fail──► pg_logical_slot_get_changes poller ──fail──► LISTEN/NOTIFY trigger ──fail──► 2s polling endpoint
```
Each rung still demonstrates *a change in the DB reaching the UI without a
user refresh*. Narrate the rung you are on. Never pretend it is the rung above.

### MFE down

```
2 remotes ──fail──► 1 remote + host ──fail──► host with lazy-loaded package, deployed separately
```
The point survives as long as there are **two independently deployable
artifacts** and you show the runtime fetch.

### Native down

```
iOS sim + Android emu ──fail──► Android emulator only ──fail──► Expo web + a prerecorded phone clip
```
Never spend more than 20 minutes on a signing error. It is worth 10 points, not
the event.

---

## Pre-mortem: "it is 16:50 and the submission is weak — why?"

1. You started the deck at 15:30 instead of 13:00.
2. You debugged the broker for three hours instead of taking the fallback at 22:00.
3. You built a fourth screen instead of the security demo.
4. You have no number on any slide — everything is an adjective.
5. You recorded one 15-minute take and it has a 90-second dead spot.
6. You committed at 17:04.

Every one of those is preventable by a clock, not by skill.
