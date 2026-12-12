# Blocked PR proof — SQL injection

**Goal:** prove that a PR containing a real vulnerability is rejected by the repository's
scanners, not merely by convention.
**Branch:** `security-demo/sql-injection` (local only)
**Commit:** `13001f6a7029aeef3c2864522371c8bf61f3165e`
**Base:** `main` @ `649699f`
**Files:** `docs/security/fixtures/sql-injection.ts` (new, +12 lines)
**Outcome:** **not merged, not pushed** (this clone has no remote). Semgrep exits **1**.

---

## 1. The change

Created from `main` in a throwaway worktree so the shared working tree was never switched:

```bash
git worktree add -b security-demo/sql-injection /tmp/heimdall-security-demo main
# ... write docs/security/fixtures/sql-injection.ts ...
git -C /tmp/heimdall-security-demo add docs/security/fixtures/sql-injection.ts
git -C /tmp/heimdall-security-demo commit -m "security-demo: intentional SQL injection fixture"
git worktree remove /tmp/heimdall-security-demo
```

The branch still exists after removing the worktree. Proof:

```console
$ git branch --list 'security-demo/*'
  security-demo/sql-injection
$ git log -1 --format='%H %s' security-demo/sql-injection
13001f6a7029aeef3c2864522371c8bf61f3165e security-demo: intentional SQL injection fixture
$ git merge-base --is-ancestor security-demo/sql-injection main; echo $?
1                       # not an ancestor of main
$ ls docs/security/fixtures
ls: cannot access 'docs/security/fixtures': No such file or directory
$ git remote -v
                        # no remote configured; cannot be pushed
```

### Diff

```diff
diff --git a/docs/security/fixtures/sql-injection.ts b/docs/security/fixtures/sql-injection.ts
new file mode 100644
index 0000000..8662025
--- /dev/null
+++ b/docs/security/fixtures/sql-injection.ts
@@ -0,0 +1,12 @@
+// INTENTIONALLY VULNERABLE — blocked-PR proof fixture.
+//
+// This file exists only on the local branch `security-demo/sql-injection`.
+// It is never merged to `main`. See docs/security/BLOCKED-PR.md.
+
+declare function query(statement: string): Promise<unknown>;
+
+export async function findAccountByEmail(email: string) {
+  // SQL injection: attacker-controlled `email` is interpolated into SQL text.
+  const statement = `SELECT id, email FROM accounts WHERE email = '${email}'`;
+  return query(statement);
+}
```

`git diff --stat main..security-demo/sql-injection`:

```text
 docs/security/fixtures/sql-injection.ts | 12 ++++++++++++
 1 file changed, 12 insertions(+)
```

---

## 2. Scanner output

Command (same config and severity gate as CI, scanning the branch tree):

```bash
docker run --rm \
  -v "$PWD/.semgrep:/rules:ro" \
  -v /tmp/blocked-probe:/probe:ro \
  semgrep/semgrep:1.188.0 semgrep scan \
    --config /rules/rules.yml \
    --severity ERROR --error \
    --sarif --output /tmp/blocked.sarif \
    /probe/docs/security/fixtures/sql-injection.ts
```

Exit code: **1**.

```text
┌────────────────┐
│ 1 Code Finding │
└────────────────┘

    /probe/docs/security/fixtures/sql-injection.ts
   ❯❯❱ rules.heimdall-no-sql-string-interpolation
          ❰❰ Blocking ❱❱
          SQL assembled with template interpolation or string concatenation is a SQL-injection risk. Use
          parameterized queries (`SELECT id, email FROM accounts`, drizzle `eq()`), never interpolate values
          into SQL text.

           10┆ const statement = `SELECT id, email FROM accounts WHERE email = '${email}'`;

┌──────────────┐
│ Scan Summary │
└──────────────┘
✅ Scan completed successfully.
 • Findings: 1 (1 blocking)
 • Rules run: 5
 • Targets scanned: 1
 • Parsed lines: ~100.0%
Ran 5 rules on 1 file: 1 finding.
```

SARIF result:

```text
rules.heimdall-no-sql-string-interpolation
  docs/security/fixtures/sql-injection.ts:10
```

Raw evidence (committed under `docs/security/reports/blocked-pr/`):

- `semgrep.txt` — human-readable output above
- `semgrep.sarif` — machine-readable finding

Running the full CI configuration (`p/security-audit` + repo rules) on the branch tree also
exits 1 with this single fixture finding; the two p/security-audit findings from vendored
`.agents/` files are excluded by the wrapper, as documented in `SCAN-REPORT.md` §4.

---

## 3. Why this blocks a PR

1. `security.yml` job `semgrep` runs `scripts/security/run-scans.sh semgrep`, which passes
   `--severity ERROR --error`. A custom rule finding is `ERROR`, so the step exits 1 and the
   required check turns red.
2. The SARIF upload step is `if: always()`, so the finding still appears in the repository's
   code-scanning alerts (annotation on line 10) even though the job fails.
3. CodeRabbit's `.coderabbit.yaml` independently instructs the reviewer to block SQL built by
   interpolation and to request changes (`request_changes_workflow: true`).
4. The branch is never merged: `git merge-base --is-ancestor` returns 1 and `main` does not
   contain the fixture file.

The same rule is proven against a safe control: the tagged, parameterized `sql\`...\`` queries
in `packages/core/src/booking/service.ts` do **not** trigger it (see `SCAN-REPORT.md` §2).

---

## 4. Reproduction / cleanup

```bash
# Inspect the blocked branch without checking it out
git show security-demo/sql-injection:docs/security/fixtures/sql-injection.ts
git diff main..security-demo/sql-injection

# Re-run the scanner on the fixture (branch checked out or via worktree)
git worktree add /tmp/heimdall-security-demo security-demo/sql-injection
bash scripts/security/run-scans.sh semgrep   # against the worktree via the same command
git worktree remove /tmp/heimdall-security-demo

# Delete the demo branch when it is no longer needed
git branch -D security-demo/sql-injection
```
