# Security scan report — Heimdall (Brief #06)

**Date:** 2026-12-13 (IST) · **Lane:** S1 · **Baseline:** `649699f`
**Scope:** rubric #7 — code review and security scans.
**Verdict:** all locally runnable gates pass; CI-only CodeQL is configured but has not been
executed from this host. No scan is claimed that did not run.

---

## 1. What runs

| Scanner | Purpose | Local status | CI job | Fails the build on |
| --- | --- | --- | --- | --- |
| **Semgrep** `p/security-audit` + `.semgrep/rules.yml` | OWASP-style audit rules + 10 repo rules | **Ran** (Docker) | `semgrep` | any `ERROR`-severity finding |
| **Gitleaks** | secrets in the full git history | **Ran** (Docker) | `gitleaks` | any leak |
| **Trivy fs** | dependency CVEs + secrets in lockfiles | **Ran** (Docker) | `trivy` | `HIGH`/`CRITICAL` |
| **Trivy config** | IaC / compose / Dockerfile misconfiguration | **Ran** (Docker), 0 targets | `trivy` | `HIGH`/`CRITICAL` |
| **zizmor** | GitHub Actions workflow audit | **Ran** (Docker) | `zizmor` | `HIGH` confidence (online audits skipped without a token) |
| **CodeQL** JS/TS | cross-file data-flow analysis | **Not run locally** (GitHub-only) | `codeql` | surfaces alerts in code scanning; gate via branch protection |
| **CodeRabbit** | automated PR review | config only (`.coderabbit.yaml`) | GitHub App | reviewer findings |

Workflow: `.github/workflows/security.yml`. Triggers: push to `main`, every PR, weekly cron
(`17 3 * * 1`), manual dispatch. Top-level `permissions: contents: read`; each job adds only
`security-events: write` for SARIF upload. Fork PRs skip SARIF upload (read-only token) but
still run the scanners.

### Pinned tooling

Actions are pinned to full commit SHAs (resolved from the GitHub API on 2026-12-13):

| Action | SHA | Ref |
| --- | --- | --- |
| `actions/checkout` | `11d5960a326750d5838078e36cf38b85af677262` | v4 |
| `actions/setup-node` | `49933ea5288caeca8642d1e84afbd3f7d6820020` | v4 |
| `pnpm/action-setup` | `b906affcce14559ad1aafd4ab0e942779e9f58b1` | v4 |
| `github/codeql-action/*` | `bd1677e6543e453c6fa94c1e3b3227af5a7d69d6` | v3 |

Container images are pinned by digest in `scripts/security/run-scans.sh`:

| Tool | Version | Image digest |
| --- | --- | --- |
| Semgrep | 1.188.0 | `semgrep/semgrep@sha256:6b9720fe4840fd9469f9189ce61a8cfa5ff6200c786e7ef5a822c3ec58f880c8` |
| Gitleaks | v8.30.1 | `zricethezav/gitleaks@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f` |
| Trivy | 0.77.0 | `aquasec/trivy@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36` |
| zizmor | 1.7.0 | `ghcr.io/woodruffw/zizmor@sha256:3d53be4e0f48952112aa4ca00f45e724b70598082e7202c5c412a6779ca38134` |

---

## 2. Repo-specific Semgrep rules

`.semgrep/rules.yml` (10 rules, all `ERROR` = blocking):

| Rule | Enforces |
| --- | --- |
| `heimdall-no-explicit-any` | no `any`, `as any`, `any[]`, `Array<any>` |
| `heimdall-no-double-assertion` | no `as unknown as T` |
| `heimdall-no-sql-string-interpolation` | no untagged SQL templates / concatenation; tagged `sql\`...\`` is excluded because it is parameterized |
| `heimdall-no-client-secret-env` | no `VITE_*SECRET` / token / password reads in `apps/mfe-*`, `apps/web-shell`, `apps/mobile-capacitor` |
| `heimdall-no-cross-mfe-import-loyalty` | `mfe-loyalty` cannot import `mfe-limits` / `mfe-shows` |
| `heimdall-no-cross-mfe-import-limits` | `mfe-limits` cannot import `mfe-loyalty` / `mfe-shows` |
| `heimdall-no-cross-mfe-import-shows` | `mfe-shows` cannot import `mfe-loyalty` / `mfe-limits` |
| `heimdall-no-cross-app-shell-import` | `web-shell` cannot import an MFE package or sibling app path |
| `heimdall-no-eval` | no `eval(...)` |
| `heimdall-no-new-function` | no `new Function(...)` |

Each rule was validated against a probe tree (positive cases fire, safe cases do not), and the
ruleset was then run over the repository: **0 findings**.

---

## 3. Local run — exact commands and output

Local binaries (`semgrep`, `gitleaks`, `trivy`, `zizmor`) are **not installed** on this Linux
host. The wrapper therefore used the pinned Docker images; it reports local absence explicitly
and exits non-zero if a scanner cannot run at all.

```bash
bash scripts/security/run-scans.sh --check
# semgrep/gitleaks/trivy/zizmor: MISSING locally; docker fallback enabled

bash scripts/security/run-scans.sh
```

Result (2026-12-13 02:40 IST, full log in `docs/security/reports/summary.txt`):

```text
semgrep: docker semgrep/semgrep@sha256:6b9720fe...
  Scanning 430 files tracked by git with 58 Code rules
  Rules run: 42 · Targets scanned: 247
  Findings: 0 (0 blocking)
PASS semgrep: no ERROR-severity findings

gitleaks: docker zricethezav/gitleaks@sha256:c00b6bd0...
  220 commits scanned · ~214.74 MB
  no leaks found
PASS gitleaks: no leaks

trivy: docker aquasec/trivy@sha256:6c905f47...
  pnpm-lock.yaml, .agents/.../uv.lock — 0 vulnerabilities, 0 secrets
  (dev dependencies suppressed by Trivy)
PASS trivy fs: no HIGH/CRITICAL vulnerabilities or secrets
  Detected config files: 0
PASS trivy config: no failing misconfigurations

zizmor: docker ghcr.io/woodruffw/zizmor@sha256:3d53be4e...
  audited ci.yml + security.yml
  No findings to report. Good job!
PASS zizmor: no HIGH-confidence workflow findings

Summary: 0 blocking tool(s), 0 unavailable tool(s).
```

Exit code: **0**.

### zizmor before/after

The gate was proven by first running it against the unmodified `ci.yml`:

```text
error[unpinned-uses]: unpinned action reference
  --> .github/workflows/ci.yml:19:9
   |
19 |       - uses: pnpm/action-setup@v4
   |         ^^^^^^^^^^^^^^^^^^^^^^^^^^ action is not pinned to a hash
4 findings (2 ignored, 1 suppressed): ... 1 high
FAIL zizmor: HIGH-confidence workflow findings (exit 14)
```

After pinning `ci.yml` (and writing the new workflow with SHA pins plus
`persist-credentials: false`), zizmor reports 0 findings.

### Trivy config coverage — honest limitation

The repository has one IaC file, `docker-compose.yml`, and no Dockerfile, Terraform or
Kubernetes manifests. Trivy 0.77.0 `config` reports **0 detected config files** for the compose
file; a control probe with a Dockerfile produced the expected `DS-*` findings, so the scanner
itself works but compose discovery does not in this version. The job is therefore a guard for
future IaC, not current coverage. This is recorded as a gap, not a pass with hidden findings.

---

## 4. Triage and suppressions

| ID | Finding | Disposition |
| --- | --- | --- |
| FP-1 | `python.lang.security.use-defused-xml` on `scripts/render-excalidraw.py:4` | **False positive.** The file imports `xml.sax.saxutils.escape` to escape text for SVG output; it never parses XML and has no untrusted input. Excluded by exact path in `run-scans.sh`; the rule stays enabled everywhere else. |
| FP-2 | p/security-audit findings in `.agents/skills/**` | **Vendored third-party sample code**, not shipped. The whole `.agents/` tree is excluded from Semgrep. |
| AL-1 | Gitleaks `curl-auth-header` on `.swarm/logs/2026-12-13-legacy.md` | Value is the documented local cage key `demo-legacy-cage-key`. Allowlisted by exact value in `gitleaks.toml`; not a live secret. |
| AL-2 | `.env.example` placeholders (`dev-only-change-me…`) | Demo placeholders documented in `.env.example`. Allowlisted; production values are not committed. |
| AL-3 | `demo1234` seed password | Shared demo credential published in README. Allowlisted as a stopword. |

No application source, test or existing doc was modified to silence a finding.

### Deliberately not suppressed

- `sql\`...\`` tagged templates across `packages/core` are accepted (they are parameterized);
  the SQL rule only matches **untagged** interpolation, which is the dangerous case.
- The SQL rule was tightened after an initial run flagged CSS/UI templates; positive and
  negative probes are part of the validation described in §2.

### Known gaps (accepted for this build)

- **Semgrep gates ERROR only.** `--severity ERROR --error` keeps the check focused on
  high-severity issues, but WARNING findings are neither uploaded nor failed. Splitting the
  SARIF run (all severities) from the gate is the next step if medium findings matter.
- **zizmor online audits are off** (`--offline`) because no `GH_TOKEN` is available locally;
  CI keeps the same deterministic behaviour instead of silently enabling network audits.
- **Trivy cannot see `docker-compose.yml`** with version 0.77.0 (see §3); it still covers
  lockfile CVEs and secrets, and will cover Dockerfiles/Terraform/K8s if added later.
- **CodeQL quality queries may raise alerts** that are reported in code scanning but do not
  fail the job by themselves; require the "Code scanning results" check in branch protection
  to make them blocking.

---

## 5. How to run locally

```bash
# Everything (Docker fallback if binaries are absent)
bash scripts/security/run-scans.sh

# One scanner
bash scripts/security/run-scans.sh semgrep
bash scripts/security/run-scans.sh gitleaks
bash scripts/security/run-scans.sh trivy
bash scripts/security/run-scans.sh zizmor

# Availability only
bash scripts/security/run-scans.sh --check
```

`package.json` is **not** edited by this lane (root scripts are manager-owned). The manager
should add:

```json
"security:scan": "bash scripts/security/run-scans.sh"
```

so the documented gate is `pnpm security:scan`.

Reports are written to:

```text
docs/security/reports/semgrep.sarif
docs/security/reports/gitleaks.sarif
docs/security/reports/trivy-fs.sarif
docs/security/reports/trivy-config.sarif
docs/security/reports/zizmor.sarif
docs/security/reports/summary.txt
```

Optional local installs (not performed here): `python3 -m pip install semgrep`,
`pipx install zizmor`, or the release binaries for Gitleaks/Trivy. The wrapper prefers a local
binary automatically.

---

## 6. Not executed here

| Item | Why | Where it runs |
| --- | --- | --- |
| `security.yml` end-to-end | No GitHub runner in this environment | GitHub Actions on push/PR |
| CodeQL JS/TS | Requires the CodeQL bundle / GitHub code scanning | `codeql` job |
| CodeRabbit review | GitHub App, configured by `.coderabbit.yaml` | PRs after the app is installed |
| zizmor online audits | No `GH_TOKEN` locally; intentionally `--offline` | same, offline in CI for determinism |

The blocked-PR proof (branch, diff, scanner output) is in
[`BLOCKED-PR.md`](./BLOCKED-PR.md); the raw scanner output is under
`docs/security/reports/blocked-pr/`.

---

## 7. Files touched by this lane

```text
.github/workflows/security.yml      # Semgrep, Gitleaks, Trivy, zizmor, CodeQL jobs
.github/workflows/ci.yml            # actions pinned to SHAs, least-privilege permissions
.semgrep/rules.yml                  # 10 repo-specific rules
gitleaks.toml                       # default rules + documented demo allowlist
trivy.yaml                          # HIGH/CRITICAL gate, skip generated dirs
.coderabbit.yaml                    # security/tests/docs/lane review guidance
scripts/security/run-scans.sh       # local + CI wrapper, Docker fallback
docs/security/SCAN-REPORT.md        # this report
docs/security/BLOCKED-PR.md         # blocked-PR proof
docs/security/reports/**            # SARIF + summary evidence
```
