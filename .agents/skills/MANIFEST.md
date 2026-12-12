# Installed Agent Skills — Hackathon Kit

32 skills, installed 2026-12-11 for the **Agentic AI & Skills Hackathon** build
(rubric rows #1–#10 in `docs/00-RUBRIC-STRATEGY.md`).

Format: [Agent Skills](https://agentskills.io/specification) — a folder with
`SKILL.md` + frontmatter. The same folders are loaded by Antigravity, Codex,
OpenCode and Claude Code.

## Load paths on this machine

| Harness | Location this kit is installed to |
|---|---|
| Antigravity (App / CLI / IDE) | `~/.gemini/config/skills/<name>/SKILL.md` (global, all surfaces) |
| Antigravity (workspace) | `<repo>/.agents/skills/<name>/SKILL.md` (this folder — commit to share) |
| Codex | `~/.codex/skills/<name>/SKILL.md` |
| OpenCode | `~/.config/opencode/skills/<name>/` and `~/.claude/skills/<name>/` |
| Claude Code | `~/.claude/skills/<name>/` |

Antigravity scan depth is one level: a skills folder must sit directly inside
`skills/`. It also accepts `.agent/`, `_agent/`, `_agents/`.

## Rubric → skill map

| Rubric row | Skills |
|---|---|
| #1 Cross-platform front end | `expo-overview`, `expo-project-structure`, `expo-router`, `expo-ui`, `expo-dom`, `expo-data-fetching` |
| #2 MFE + BFF | `react-native-best-practices`, `api-and-interface-design` |
| #3 BFF API protocol | `api-and-interface-design`, `spec-driven-development` |
| #4 Caching | `performance-optimization` |
| #5 Polyglot persistence | `postgres-best-practices` |
| #6 Event streaming & CDC | *(gap — author a project skill; see below)* |
| #7 Code review & security | `security-best-practices`, `security-threat-model`, `security-ownership-map`, `semgrep-rule-creator`, `semgrep-scanning`, `codeql-scanning`, `sarif-parsing`, `differential-review`, `supply-chain-risk-auditor`, `gh-fix-ci` |
| #8 Observability & alerting | `observability-and-instrumentation`, `sentry`, `browse-local-sentry` |
| #9 Deployment & scaling | `performance-optimization` |
| #10 Legacy integration | `deprecation-and-migration`, `documentation-and-adrs` |
| Agent-native differentiator | `mcp-builder` |
| Build quality loop | `test-driven-development`, `code-review-and-quality`, `webapp-testing`, `browser-testing-with-devtools` |
| Demo / deck | `presentation-creator` |

## Sources & licences

| Repository | Skills taken | Licence |
|---|---|---|
| [anthropics/skills](https://github.com/anthropics/skills) | `mcp-builder`, `webapp-testing` | per-skill (Apache-2.0) |
| [openai/skills](https://github.com/openai/skills) `.curated` | `security-best-practices`, `security-threat-model`, `security-ownership-map`, `gh-fix-ci`, `sentry` | Apache-2.0 (per-skill `LICENSE.txt`) |
| [expo/skills](https://github.com/expo/skills) | 6 `expo-*` skills | MIT |
| [callstackincubator/agent-skills](https://github.com/callstackincubator/agent-skills) | `react-native-best-practices` | MIT |
| [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) | `api-and-interface-design`, `spec-driven-development`, `documentation-and-adrs`, `observability-and-instrumentation`, `performance-optimization`, `deprecation-and-migration`, `test-driven-development`, `code-review-and-quality`, `browser-testing-with-devtools` | MIT |
| [trailofbits/skills](https://github.com/trailofbits/skills) | `semgrep-rule-creator`, `semgrep-scanning`, `codeql-scanning`, `sarif-parsing`, `differential-review`, `supply-chain-risk-auditor` | CC-BY-SA-4.0 |
| [getsentry/skills](https://github.com/getsentry/skills) | `browse-local-sentry`, `presentation-creator` | Apache-2.0 |
| [supabase/agent-skills](https://github.com/supabase/agent-skills) | `postgres-best-practices` | MIT |

Rename notes: `supabase-postgres-best-practices` installed as
`postgres-best-practices`; Trail of Bits `semgrep` / `codeql` installed as
`semgrep-scanning` / `codeql-scanning` to avoid ambiguity.

## Deliberately skipped

- `obra/superpowers`, `mattpocock/skills` — heavy methodologies that duplicate
  the repo's own WGLL + `AGENTS.md` contract and would fight `caveman-*` modes.
- `cloudflare/skills` — already installed (12 Cloudflare skills present).
- Anthropic document skills (`docx`, `pdf`, `pptx`, `xlsx`) — already installed.
- `anthropics/skills/frontend-design` — `impeccable` + `frontend-design` already present.

## Known gaps (author before Day 1)

- **#6 Kafka / Redpanda / Debezium / outbox** — no good public skill; write one
  with `skill-creator` from `docs/02-ARCHITECTURE.md` §2b and §3.
- **GraphQL Yoga/Pothos conventions** — partially covered by
  `api-and-interface-design`; a 60-line project skill pinning the schema
  conventions in `packages/contracts` would remove the remaining ambiguity.
