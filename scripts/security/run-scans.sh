#!/usr/bin/env bash
# Heimdall security scan wrapper.
#
# Runs the same scanners as `.github/workflows/security.yml`, using a local
# binary when present and the pinned container image otherwise. Missing tools
# are reported, not silently ignored.
#
# Usage:
#   bash scripts/security/run-scans.sh              # all scanners
#   bash scripts/security/run-scans.sh semgrep      # one scanner
#   bash scripts/security/run-scans.sh gitleaks
#   bash scripts/security/run-scans.sh trivy
#   bash scripts/security/run-scans.sh zizmor
#   bash scripts/security/run-scans.sh --check      # availability only
#
# Reports are written to docs/security/reports/ (SARIF where supported).
# Exit code: 1 if a scanner reports a HIGH/CRITICAL (blocking) finding,
# 0 otherwise. Missing tools are warnings so the gate is honest about what ran.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
REPORTS="$ROOT/docs/security/reports"
CACHE="$ROOT/.run/trivy-cache"
TARGET="${1:-all}"

mkdir -p "$REPORTS" "$CACHE"

# Pinned by digest so CI and local runs execute the same bytes.
SEMGREP_IMAGE="${SEMGREP_IMAGE:-semgrep/semgrep@sha256:6b9720fe4840fd9469f9189ce61a8cfa5ff6200c786e7ef5a822c3ec58f880c8}"   # 1.188.0
GITLEAKS_IMAGE="${GITLEAKS_IMAGE:-zricethezav/gitleaks@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f}" # v8.30.1
TRIVY_IMAGE="${TRIVY_IMAGE:-aquasec/trivy@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36}"       # 0.77.0
ZIZMOR_IMAGE="${ZIZMOR_IMAGE:-ghcr.io/woodruffw/zizmor@sha256:3d53be4e0f48952112aa4ca00f45e724b70598082e7202c5c412a6779ca38134}"  # 1.7.0

SUMMARY="$REPORTS/summary.txt"
: > "$SUMMARY"
FAILURES=0
MISSING=0

say() { printf '%s\n' "$*" | tee -a "$SUMMARY"; }

have() { command -v "$1" >/dev/null 2>&1; }

DOCKER_OK=0
if have docker && docker info >/dev/null 2>&1; then
  DOCKER_OK=1
fi

# Docker helpers keep host uid so generated reports are not root-owned.
docker_semgrep() {
  docker run --rm --security-opt label=disable --user "$(id -u):$(id -g)" -e HOME=/tmp \
    -v "$ROOT:/src" -w /src "$SEMGREP_IMAGE" semgrep "$@"
}

docker_gitleaks() {
  docker run --rm --security-opt label=disable --user "$(id -u):$(id -g)" -e HOME=/tmp \
    -v "$ROOT:/src" -w /src "$GITLEAKS_IMAGE" "$@"
}

docker_trivy() {
  docker run --rm --security-opt label=disable --user "$(id -u):$(id -g)" -e HOME=/tmp \
    -v "$ROOT:/src" -v "$CACHE:/cache" -w /src "$TRIVY_IMAGE" --cache-dir /cache "$@"
}

docker_zizmor() {
  docker run --rm --security-opt label=disable --user "$(id -u):$(id -g)" -e HOME=/tmp \
    -v "$ROOT:/src" -w /src "$ZIZMOR_IMAGE" "$@"
}

print_availability() {
  say "Heimdall security tool availability ($(date -u +%Y-%m-%dT%H:%MZ))"
  for tool in semgrep gitleaks trivy zizmor; do
    if have "$tool"; then
      case "$tool" in
        gitleaks) version="$("$tool" version 2>/dev/null | head -1)" ;;
        *) version="$("$tool" --version 2>/dev/null | head -1)" ;;
      esac
      say "  $tool: local ${version:-present}"
    elif [ "$DOCKER_OK" = 1 ]; then
      say "  $tool: MISSING locally; docker fallback enabled"
    else
      say "  $tool: MISSING (no local binary, docker unavailable)"
    fi
  done
}

run_semgrep() {
  local -a cmd
  if have semgrep; then
    cmd=(semgrep)
    say "semgrep: local $(semgrep --version 2>/dev/null | head -1)"
  elif [ "$DOCKER_OK" = 1 ]; then
    cmd=(docker_semgrep)
    say "semgrep: docker $SEMGREP_IMAGE"
  else
    say "SKIP semgrep: not installed and docker unavailable"
    MISSING=$((MISSING + 1))
    return 0
  fi

  "${cmd[@]}" scan \
    --config p/security-audit \
    --config .semgrep/rules.yml \
    --exclude .agents \
    --exclude docs/security/reports \
    --exclude scripts/render-excalidraw.py \
    --severity ERROR \
    --error \
    --sarif \
    --output docs/security/reports/semgrep.sarif \
    --metrics off \
    --disable-version-check \
    2>&1 | tee -a "$SUMMARY"
  local rc=${PIPESTATUS[0]}
  if [ "$rc" -eq 0 ]; then
    say "PASS semgrep: no ERROR-severity findings"
  else
    say "FAIL semgrep: blocking findings (exit $rc)"
    FAILURES=$((FAILURES + 1))
  fi
}

run_gitleaks() {
  local -a cmd
  if have gitleaks; then
    cmd=(gitleaks)
    say "gitleaks: local $(gitleaks version 2>/dev/null | head -1)"
  elif [ "$DOCKER_OK" = 1 ]; then
    cmd=(docker_gitleaks)
    say "gitleaks: docker $GITLEAKS_IMAGE"
  else
    say "SKIP gitleaks: not installed and docker unavailable"
    MISSING=$((MISSING + 1))
    return 0
  fi

  # Full git history; gitleaks exits 1 when a leak is found.
  "${cmd[@]}" git . \
    --config gitleaks.toml \
    --report-format sarif \
    --report-path docs/security/reports/gitleaks.sarif \
    --redact \
    --no-banner \
    --verbose \
    2>&1 | tee -a "$SUMMARY"
  local rc=${PIPESTATUS[0]}
  if [ "$rc" -eq 0 ]; then
    say "PASS gitleaks: no leaks"
  else
    say "FAIL gitleaks: leaked secret detected (exit $rc)"
    FAILURES=$((FAILURES + 1))
  fi
}

run_trivy() {
  local -a cmd
  if have trivy; then
    cmd=(trivy)
    say "trivy: local $(trivy --version 2>/dev/null | head -1)"
  elif [ "$DOCKER_OK" = 1 ]; then
    cmd=(docker_trivy)
    say "trivy: docker $TRIVY_IMAGE"
  else
    say "SKIP trivy: not installed and docker unavailable"
    MISSING=$((MISSING + 1))
    return 0
  fi

  local fs_rc=0 cfg_rc=0
  "${cmd[@]}" fs \
    --config trivy.yaml \
    --scanners vuln,secret \
    --format sarif \
    --output docs/security/reports/trivy-fs.sarif \
    . 2>&1 | tee -a "$SUMMARY"
  fs_rc=${PIPESTATUS[0]}

  "${cmd[@]}" config \
    --config trivy.yaml \
    --format sarif \
    --output docs/security/reports/trivy-config.sarif \
    . 2>&1 | tee -a "$SUMMARY"
  cfg_rc=${PIPESTATUS[0]}

  if [ "$fs_rc" -eq 0 ]; then
    say "PASS trivy fs: no HIGH/CRITICAL vulnerabilities or secrets"
  else
    say "FAIL trivy fs: blocking findings (exit $fs_rc)"
    FAILURES=$((FAILURES + 1))
  fi
  if [ "$cfg_rc" -eq 0 ]; then
    say "PASS trivy config: no failing misconfigurations"
  else
    say "FAIL trivy config: blocking misconfiguration (exit $cfg_rc)"
    FAILURES=$((FAILURES + 1))
  fi
}

run_zizmor() {
  local -a cmd
  if have zizmor; then
    cmd=(zizmor)
    say "zizmor: local $(zizmor --version 2>/dev/null | head -1)"
  elif [ "$DOCKER_OK" = 1 ]; then
    cmd=(docker_zizmor)
    say "zizmor: docker $ZIZMOR_IMAGE"
  else
    say "SKIP zizmor: not installed and docker unavailable"
    MISSING=$((MISSING + 1))
    return 0
  fi

  # SARIF for upload; plain run supplies the exit code (SARIF mode exits 0).
  "${cmd[@]}" --offline --min-severity high --format sarif .github/workflows \
    > docs/security/reports/zizmor.sarif 2>>"$SUMMARY"
  "${cmd[@]}" --offline --min-severity high --format plain .github/workflows \
    2>&1 | tee -a "$SUMMARY"
  local rc=${PIPESTATUS[0]}
  if [ "$rc" -eq 0 ]; then
    say "PASS zizmor: no HIGH-confidence workflow findings"
  else
    say "FAIL zizmor: HIGH-confidence workflow findings (exit $rc)"
    FAILURES=$((FAILURES + 1))
  fi
}

case "$TARGET" in
  --check|check)
    print_availability
    exit 0
    ;;
  all)
    print_availability
    run_semgrep
    run_gitleaks
    run_trivy
    run_zizmor
    ;;
  semgrep|gitleaks|trivy|zizmor)
    "run_$TARGET"
    ;;
  *)
    say "usage: $0 [all|semgrep|gitleaks|trivy|zizmor|--check]"
    exit 2
    ;;
esac

say ""
say "Summary: $FAILURES blocking tool(s), $MISSING unavailable tool(s). Reports: docs/security/reports/"
if [ "$FAILURES" -gt 0 ]; then
  exit 1
fi
exit 0
