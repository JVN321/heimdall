# AGENTS.md — Heimdall build contract

**Project:** **Heimdall** — resort loyalty, show booking and play-limit platform (Brief #06).
Solo hackathon build. Monorepo, TypeScript strict, Node 26, pnpm workspaces + Turborepo.
Read `ARCHITECTURE.md`, `PROGRESS.md`, and `docs/10-PHASED-EXECUTION-PLAN.md` before changing
anything structural.

## Project identity

- The product is **Heimdall** in every user-facing string: UI brand, page titles, manifest,
  APK app name, README, decks, video.
- The internal npm scope stays **`@resort/*`**, the compose project name and database stay
  `resort`, and the Android app id stays `com.resort.rewards`. Renaming them is cosmetic and is
  deliberately deferred to avoid breaking imports, volumes and signing.
- New docs use "Heimdall" for the platform and "Brief #06" for the domain.

## Documentation maintenance (non-negotiable)

The root docs are the source of truth for a judge, a teammate, and the next agent. Update them
in the same commit as the change, not later.

| Change | Must update |
| --- | --- |
| Any gate passes/fails | `PROGRESS.md` snapshot + `docs/state/LOGBOOK.md` |
| Schema, API, port, worker, script | `ARCHITECTURE.md` §8 "As built" |
| Deviation or accepted gap | `PROGRESS.md` §4 + the lane log |
| New dependency | `ARCHITECTURE.md` §3/§4 and the package that owns it |
| Brand / demo credentials | `README.md` |
| Run/test commands, troubleshooting | `RUNBOOK.md` |

No doc = not done. Keep entries short, factual, dated (IST), and never rewrite history:
append a correction instead.

## Commands

```bash
pnpm dev            # all apps (turbo, parallel)
pnpm typecheck      # tsc --noEmit, every package
pnpm lint           # eslint + (later) dependency-cruiser
pnpm test           # vitest, every package
pnpm build          # per-package build
pnpm doctor:env     # environment + compose health
pnpm docker:up      # postgres, mongo, valkey, redpanda, console, debezium
pnpm observe:up     # + grafana/otel-lgtm (profile "observe")
pnpm db:reset && pnpm db:seed   # pristine demo data
pnpm cdc:register && pnpm cdc:smoke  # connector + 3-hop CDC proof
pnpm gate:0 / gate:p1 / gate:p4      # phase gates
pnpm stack:up / stack:down           # local stack (logs in .run/logs)
pnpm smoke:api / smoke:ui            # API + headless-Chrome E2E
pnpm test:all                        # gates + unit + stack + API + UI
pnpm verify:wiring                   # cookie + bearer + CORS + remotes (19 checks)
pnpm verify:mobile                   # 390/360 layout, quick access, modals (60 checks)
pnpm test:cache                      # read-through cache hit/miss + CDC invalidation
pnpm legacy:cage                     # legacy cage simulator on :8095
pnpm security:scan                   # Semgrep + Gitleaks + Trivy + zizmor
pnpm observe:up                      # Grafana/Tempo/Loki/Prometheus
pnpm k6:smoke                        # k6 read-path smoke (Docker)
pnpm diagram:arch                    # regenerate the Excalidraw architecture map

```

## Swarm protocol (required for long-running work)

The planner is **Antigravity** (`antigravity` / `gemini-4-hydrogen`). It writes plans,
never code. The manager (this session) validates the plan, splits it by lane, dispatches
workers, runs the gates, and commits. Use the swarm for any task that touches more than
3 files, spans more than one lane, or is estimated above ~15 minutes.

Plan workspace: `.swarm/plans/<phase>-<slug>.md`. The packet format is pinned by
`.swarm/pilot-plan.md` (T1/T2) and repeated here:

```md
## T<n>
TASK: one outcome
CONTEXT: doc sections + exact files to read
TOUCH: globs the worker may edit (nothing else)
CONSTRAINTS: invariants from ARCHITECTURE.md / this file
DONE WHEN: exact command that exits 0, plus the artifact it proves
DO NOT: frozen paths, other lanes, commits, new dependencies
```

Flow — never skipped:

1. **PLAN** — delegate to Antigravity with the objective, lane map, and gates. Ask for
   packets, not code. It may read the repo but must not edit it.
2. **VERIFY** — the manager rejects any packet with overlapping `TOUCH`, a `DONE WHEN`
   that is not a command, a frozen path, or a new dependency.
3. **DISPATCH** — one worker per lane. Native `subagent` for our own provider,
   `delegate_task` for another provider. Paste the packet verbatim plus "do not commit".
4. **PROVE** — the manager runs each lane gate itself. Red gate = fix packet in the same
   lane; scope never expands to fix it.
5. **MERGE** — commit per lane, tag the phase, update `STATUS.md`, `LOGBOOK.md`, `USAGE.md`.
6. **ESCALATE** — if Antigravity is exhausted, the DeepSeek manager plans inline in the
   same packet format and records `planner=deepseek` in `USAGE.md`.

Hard rules: the planner never edits code; workers never commit; one writer per lane;
`packages/contracts`, `drizzle/migrations`, and `.github/**` freeze outside their owner
lane; the phase tag is the only "done".

**Logs and communication.** Hub-and-spoke: workers append to `.swarm/logs/<lane>-<packet>.md`
and report to the manager; the manager records dispatch/gate/merge decisions in
`.swarm/logs/<date>-run.md` and consolidates into `docs/state/LOGBOOK.md`. Workers never edit
each other's logs. Concurrency ceiling: **5 workers + 1 planner**; never two writers in one
lane, and never during a gate run.

## Architecture rules (enforced by dependency-cruiser once P5 lands)

- `apps/mfe-*` MUST NOT import from another `apps/mfe-*`.
- `apps/*` MUST NOT import from another `apps/*`; go through `packages/*`.
- `packages/domain` MUST NOT import Node-only code or drivers.
- Only `apps/bff-*` may import `@resort/core`.
- Only `packages/core` may talk to Postgres/Mongo/Valkey/Kafka.
- No `any`, no `as unknown as`. Parse at boundaries with Zod.
- No new dependency without a line in `ARCHITECTURE.md` §3 / §4.

## Data rules

- Every state change = one Postgres transaction containing an `outbox` row.
- Every consumer is idempotent on `event_id` / `idempotency_key`.
- Never dual-write Postgres + Mongo. Mongo is a projection.
- Never write to `loyalty_wallets` without a matching `loyalty_ledger` row.
- `play_limits` is group-wide. Never add `property_id` to it.
- Gaming spend is never boosted. Boost applies to ROOM/DINING/SHOW/TABLE/SPA only.

## Style

- Named exports. No default exports except route files.
- Errors: Result-style at boundaries, throw only for programmer error.
- Tests colocated as `*.test.ts`. Every bug fix gets a regression test.
- Comments explain *why*, never *what*.
- **Production-ready UI copy only:** Do not add extra explanations for basic features (such as night/light mode descriptions, theme toggle hints, or "demo prototype" / "Judge demo tools" disclaimers). Treat Heimdall as a production-ready platform with crisp, direct labels and zero unnecessary tutorial or filler text.
- **Viewport-filling layout:** Use the full viewport deliberately. Center primary content vertically and horizontally, balance vertical and horizontal breathing room, and never leave unexplained dead space. On a 390×844 phone the primary view (login, home, dashboard, admin panel) must fit above the fold without scrolling; scrolling is only for lists, history and secondary detail.
- **Overlays are centered modals:** Profile, account, property picker, dialogs and forms open as centered frosted-glass modals on phone and desktop. Do not dock them to the bottom edge.
- **shadcn primitives first:** Build UI from `packages/ui` (`Button`, `Card`, `Badge`, `Input`, `Label`, `Select`, `Tabs`, `Dialog`/`Sheet`, `Progress`, `Separator`, `Alert`, `Table`) before reaching for a bespoke control.
- **Background restraint:** The React Bits Grainient shader is the only ambient background. Keep grain subtle (≤0.02) and slow; no grid, dot or wave meshes competing with content.

## Do not

- Edit `packages/contracts/generated/**` or `drizzle/migrations/**` without a dedicated L0 task.
- Run destructive git commands without asking.
- Add auth providers, ORMs, state libraries, or CSS frameworks.
- Reformat untouched files.
- Write secrets to `.env`; update `.env.example` and say what to add.
- Change an `ARCHITECTURE.md` decision without an ADR in `docs/adr/`.

## When you finish

1. `pnpm typecheck && pnpm test && pnpm lint`
2. Update `docs/state/STATUS.md` if a gate moved.
3. Append to `docs/state/LOGBOOK.md` (what changed, command output, next step).
4. Conventional commit, one concern. Never commit across lanes.
