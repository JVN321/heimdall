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
