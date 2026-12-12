## T1
TASK: Create `.agents/skills/event-spine/SKILL.md` defining conventions for the PostgreSQL transactional outbox, Debezium CDC, and Redpanda event spine.
CONTEXT: `docs/02-ARCHITECTURE.md` (§2b, §3, §4, §6, §8), `docs/03-STACK-PICKS.md` (Version ledger; Postgres 18; Debezium; OTel), `docs/08-RISK-REGISTER.md` (R6, R7, R13; Event spine down ladder), `.agents/skills/MANIFEST.md` (Load paths; Known gaps).
TOUCH: `.agents/skills/event-spine/SKILL.md`
CONSTRAINTS:
- Write domain mutations and `outbox` inserts (`id`, `aggregate_type`, `aggregate_id`, `event_type`, `payload`, `created_at`) in the same PostgreSQL transaction; never dual-write.
- Require `wal_level = logical`, explicit `CREATE PUBLICATION` (not `FOR ALL TABLES`), `REPLICA IDENTITY FULL` on updated tables, and Debezium `3.x` `pgoutput` with `EventRouter` routing to `domain.${routedByValue}.v1`.
- Propagate `traceparent` via KafkaJS `2.x` headers (`propagation.inject` / `propagation.extract`), enforce consumer idempotency on `event_id`, and invalidate cache via tag/versioned keys.
- Include the `docs/08-RISK-REGISTER.md` Event spine down fallback ladder (`Debezium` -> `pg_logical_slot_get_changes` poller -> `LISTEN/NOTIFY` trigger -> `2s` polling) and Redpanda `25.x` memory flags (`--smp 1 --memory 1G --overprovisioned`).
DONE WHEN: `head -n 20 .agents/skills/event-spine/SKILL.md` shows valid `SKILL.md` YAML frontmatter per `.agents/skills/MANIFEST.md`, and all four constraints above are present with exact table columns, connector settings, and fallback rungs.
DO NOT: Edit `docs/*`, `.agents/skills/MANIFEST.md`, or create/modify files under `apps/`, `packages/`, or `infra/`.

## T2
TASK: Create `.agents/skills/graphql-conventions/SKILL.md` pinning project conventions for GraphQL Yoga, Pothos, per-request DataLoader, and persisted queries in `bff-web` and `packages/contracts`.
CONTEXT: `docs/02-ARCHITECTURE.md` (§3, §4, §6, §7 ADR-004, §8), `docs/03-STACK-PICKS.md` (Version ledger; Hono + GraphQL Yoga + Pothos; Better Auth), `.agents/skills/MANIFEST.md` (Load paths; Known gaps).
TOUCH: `.agents/skills/graphql-conventions/SKILL.md`
CONSTRAINTS:
- Keep the skill ~60 lines with `SKILL.md` YAML frontmatter per `.agents/skills/MANIFEST.md`, scoping GraphQL to `apps/bff-web` while REST serves `apps/bff-mobile`.
- Pin Pothos `4.x` code-first schema conventions to `packages/contracts` GraphQL SDL and mount GraphQL Yoga `5.x` in Hono `4.x` on `GET` and `POST` `/graphql` via `yoga.fetch(c.req.raw)`.
- Require `@graphql-yoga/plugin-persisted-operations` (`GET /graphql` persisted query hash for CDN/Valkey caching), setting `allowArbitraryOperations` and `graphiql` off and `maskedErrors` on when `NODE_ENV === 'production'`.
- Instantiate DataLoader per request beside resolvers (never module-global, avoiding cross-tenant leaks), and require `idempotency-key` on mutations plus `bff-web` cookie sessions (`SameSite=Lax`, `HttpOnly`, CSRF token).
DONE WHEN: `wc -l .agents/skills/graphql-conventions/SKILL.md` is ~60 lines, `head -n 10 .agents/skills/graphql-conventions/SKILL.md` shows valid YAML frontmatter, and all four constraints above are explicitly covered.
DO NOT: Edit `docs/*`, `.agents/skills/MANIFEST.md`, or create/modify files under `apps/` or `packages/`.
