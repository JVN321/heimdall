# 09 — Running three agents without stepping on yourself

You have three tools that all want to edit the same repo:

| Tool | Best at | Do not use it for |
|---|---|---|
| **Antigravity** (IDE) | Multi-file planning, artifacts, browser-in-the-loop verification, visual diff review | Long unattended refactors |
| **opencode** (CLI) | Repo-wide mechanical work: renames, migrations, codemods, test scaffolding, batch edits across packages | Deciding architecture (it will happily invent some) |
| **T3 Code** (desktop) | Long, conversational sessions; parallel "what if" threads; holding a spec in context for hours | The final write on a file another agent touched |

They are not a team. They are three very fast juniors with the same keyboard.
The failure mode is not bad code — it is **lost edits**.

---

## The one rule

> **One writer per worktree at a time.**

Everything else in this document is a consequence of that sentence.

```bash
# One task = one branch = one worktree = one agent
git worktree add ../wt-mfe-contracts -b feat/mfe-contracts
git worktree add ../wt-cdc-fallback  -b feat/cdc-fallback

# Agent A works in ../wt-mfe-contracts (Antigravity)
# Agent B works in ../wt-cdc-fallback  (opencode)
# You review both from the main clone
```

Rules:

1. **Never point two agents at the same working tree.** Not even "just for a
   quick question" — they will both write.
2. **Commit before switching agents.** A dirty tree is an invitation.
3. **Rebase, don't merge, before review.** Keeps the diff readable.
4. **The architect is you.** Neither agent may change a decision in
   `docs/adr/` without an explicit instruction.

---

## `AGENTS.md` — the highest-leverage file in the repo

Every one of those tools reads it. Put it at the repo root and keep it under
~120 lines. It is not documentation; it is a contract.

```md
# AGENTS.md

## What this is
Solo hackathon build. Monorepo, TypeScript strict. Read docs/02-ARCHITECTURE.md
and docs/adr/ before changing anything structural.

## Commands
pnpm dev            # all apps
pnpm dev:web        # web-shell :3000
pnpm dev:mobile     # expo
pnpm test           # vitest, all packages
pnpm test:contract  # pact
pnpm lint           # eslint + dependency-cruiser
pnpm typecheck      # tsc --noEmit
make up / make down / make seed / make doctor

## Architecture rules (enforced by dependency-cruiser)
- apps/mfe-* MUST NOT import from another apps/mfe-*.
- apps/* MUST NOT import from apps/* directly; go through packages/.
- packages/domain MUST NOT import React, Express, Hono, or any driver.
- Only apps/bff-* may import packages/cache.
- Only packages/events may produce/consume Kafka.
- No `any`. No `as unknown as`. Parse at boundaries with Zod.
- No new dependency without adding it to docs/03-STACK-PICKS.md.

## Data rules
- Writes go through core-api. BFFs never write to Postgres directly.
- Every state change inserts an outbox row in the same transaction.
- Every consumer is idempotent on event_id.
- Never dual-write to Postgres and Mongo.

## Style
- Named exports. No default exports except route files.
- Error handling: Result-style at boundaries, throw only for programmer error.
- Tests colocated as *.test.ts. Every bug fix gets a regression test.
- Comments explain *why*, never *what*.

## Do not
- Do not edit generated files (packages/contracts/generated, *.compiled.json).
- Do not run destructive git commands without asking.
- Do not add auth providers, ORMs, state libraries, or CSS frameworks.
- Do not "improve" formatting of untouched files.
- Do not write to .env; use .env.example and tell me what to add.

## When you finish
- Run pnpm typecheck && pnpm test && pnpm lint.
- Update STATUS.md if a rubric row moved to green.
- Commit with conventional commits. One concern per commit.
```

Why this matters beyond tidiness: the AI reviewer in CI reads the same file, so
your architecture rules become an automated check. That is a real artifact for
rubric #7, not a config exercise.

---

## Task spec format (paste this, don't improvise)

Agents fail on ambiguity, not on difficulty. Every task gets five lines:

```md
TASK: Add a `cancelOrder` mutation to bff-web.
CONTEXT: docs/02-ARCHITECTURE.md §4, packages/domain/src/order.ts
TOUCH: apps/bff-web/src/graphql/**, packages/domain/src/order.ts
CONSTRAINTS: mutation writes only through core-api; outbox row required;
             emit order.cancelled.v1; idempotent on event_id.
DONE WHEN: mutation returns 202, projector updates the read model,
           cache tag order:<id> is evicted, pnpm test passes.
DO NOT: touch the mobile BFF, do not add dependencies, do not refactor.
```

The `TOUCH` line is what prevents a "helpful" 40-file diff. The `DO NOT` line is
what prevents a 3-hour detour.

---

## The loop

```
1. SPEC      you write the 5 lines above                (2 min)
2. PLAN      agent returns a plan, no edits             (2 min)
3. VERIFY    you approve or correct the plan            (2 min)
4. BUILD     agent edits, runs tests, iterates          (10–40 min)
5. PROVE     you run the acceptance command yourself    (2 min)
6. REVIEW    a *different* agent reviews the diff       (5 min)
7. COMMIT    you commit; one concern per commit         (1 min)
```

Step 2 and step 6 are the ones people skip, and they are the two that save the
most time. A plan costs 2 minutes; a wrong plan costs 40.

### The review prompt (use the other tool, not the one that wrote it)

```md
Review the diff against main. Do not edit.
Check, in order:
1. Does it violate any rule in AGENTS.md? Quote the rule.
2. Is there a path where a DB write happens without an outbox row?
3. Is any consumer non-idempotent?
4. Is there an N+1 in a resolver or a missing index for a new query?
5. Is any error swallowed, or any `any` introduced?
6. Are the acceptance criteria in the task actually met by a test?
Return: blocking issues, non-blocking issues, and a one-line verdict.
```

---

## Work allocation that actually works

### Antigravity — the visual loop
- The three-platform screen work, because you need to *see* the emulator and the
  browser at once.
- Any task where the acceptance criterion is "it looks right".
- Reviewing a diff with a rendered UI next to it.

### opencode — the mechanical loop
- Renames, package moves, codemods, migration files, test backfill.
- Anything you can describe as "do X to all N files".
- Running the security/lint fixes it just reported.
- Batch: update 12 GraphQL resolvers to add a span.

### T3 Code — the thinking loop
- Holding the whole spec while you ask "what breaks if the brief is about
  bookings instead of orders?"
- Generating the deck outline from `docs/`.
- Writing the ADRs (it is good at "context / options / decision / consequences").
- Never the final write on a file open in another tool.

### You — the only one allowed to
- Change an ADR.
- Touch `.github/workflows/**` on the day of the event (CI is load-bearing).
- Merge to `main`.
- Decide a fallback from `08-RISK-REGISTER.md`.

---

## Parallelism that is safe

Three things can run at once, because they touch different trees:

| Slot | Worktree | Agent |
|---|---|---|
| 1 | `wt-ui` | Antigravity — screens |
| 2 | `wt-infra` | opencode — CDC fallback / k6 / compose |
| 3 | `wt-docs` | T3 Code — deck + ADRs + README |

Three things that must **never** run at once: two agents in `apps/bff-web`, two
agents editing `packages/contracts`, two agents touching `.github/`.

If you want parallel research without parallel edits, use read-only subagents:

```bash
# opencode
opencode run --agent explore "Where is the outbox written and who consumes it?"
```

Read-only investigation in parallel is free. Parallel writing is not.

---

## Context hygiene

The agents degrade before they fail. Signals: it re-reads the same file three
times, it invents a package, it "fixes" something you did not ask for.

- **One concern per session.** "Add the mutation" and "also fix the flaky test"
  are two sessions.
- **`STATUS.md` is the handoff document.** What is green, what is broken, what is
  next. Every new session starts by reading it.
- **ADRs are cheap memory.** Ten short files beat one long context window.
- **Never paste the whole repo.** Name files; the tool can read.
- **Kill a session at 15 minutes if it is looping.** Restart with a tighter spec.

Suggested `STATUS.md`:

```md
# STATUS — updated HH:MM

## Green (verified today)
- [x] #6 CDC → SSE (trace 4f2a…)
- [x] #4 cache hit ratio 91%

## Broken
- [ ] projector OOM after ~40 min (fallback: restart, R12)

## Next
1. …

## Do not touch
- .github/workflows (frozen)
- apps/bff-web (Antigravity has it in wt-ui)
```

---

## MCP servers worth wiring

| Server | Why |
|---|---|
| `postgres` | Inspect schema and run read-only queries without leaving the agent |
| `github` | Read PRs, checks, annotations during the security demo |
| `playwright` / browser | Verify a UI change actually rendered; screenshot for the deck |
| `filesystem` (scoped) | Narrow access beats a whole-disk grant |
| `context7` / docs | Current API signatures instead of hallucinated ones |
| `codegraph` | Symbol-level navigation in a monorepo (if indexed) |

Give the agent **read-only** DB credentials. A write-capable agent will eventually
truncate the demo data at the worst possible moment.

---

## Guardrails

- **Approval allowlist** for `git push`, `rm`, `docker system prune`, `kubectl delete`.
- **No secrets in prompts.** If a task needs a key, the agent edits `.env.example`
  and tells you the name.
- **CI is the source of truth**, not the agent's claim that tests pass.
- **Pin versions** in `package.json`; a floating `^` during the event turns a
  dependency release into an outage.
- **Budget:** cap LLM spend per session. A looping agent is expensive *and* slow.
- **Daily snapshot:** `git bundle create ../backup-$(date +%F).bundle --all` to a
  USB drive. Two minutes, immune to GitHub, disk failure, and account problems.

---

## What this buys you on the rubric

| Rubric row | Agent-workflow artifact |
|---|---|
| #2 MFE | `dependency-cruiser` rules + Pact contracts generated and maintained by agents |
| #7 Security | `AGENTS.md` doubles as the AI-reviewer rule file; the review prompt is in the repo |
| #8 Observability | Agents add spans consistently because `packages/observability` is the only way in |
| #9 / #10 | T3 Code drafts the slides and ADRs from `docs/`; you edit for accuracy |

The narrative for the panel: *"I ran three agents with a written contract, a
worktree per task, an independent reviewer, and CI as the arbiter."* That is a
more impressive sentence than any single feature, and it is true.
