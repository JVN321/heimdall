# AGENTS.md — build contract

Solo hackathon build. Monorepo, TypeScript strict, Node 26, pnpm workspaces + Turborepo.
Read `ARCHITECTURE.md` and `docs/10-PHASED-EXECUTION-PLAN.md` before changing anything structural.

## Commands

```bash
pnpm dev            # all apps (turbo, parallel)
pnpm typecheck      # tsc --noEmit, every package
pnpm lint           # eslint + (later) dependency-cruiser
pnpm test           # vitest, every package
pnpm build          # per-package build
pnpm doctor:env         # environment + compose health
pnpm docker:up      # postgres, mongo, valkey, redpanda, console
pnpm observe:up     # + grafana/otel-lgtm (profile "observe")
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
