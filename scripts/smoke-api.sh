#!/usr/bin/env bash
# Heimdall API smoke — no browser. Requires `bash scripts/stack.sh up`.
#   bash scripts/smoke-api.sh [--cdc]
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

COOKIE="$(mktemp)"
PASS=0
FAIL=0
WITH_CDC=0
[[ "${1:-}" == "--cdc" ]] && WITH_CDC=1
trap 'rm -f "$COOKIE"' EXIT

ok()   { PASS=$((PASS+1)); printf '  ✔ %s\n' "$1"; }
bad()  { FAIL=$((FAIL+1)); printf '  ✘ %s\n' "$1"; }
check(){ if eval "$2" >/dev/null 2>&1; then ok "$1"; else bad "$1"; fi; }

echo "Heimdall API smoke"
check "bff-web health" "curl -sf http://localhost:4001/healthz"
check "bff-mobile health" "curl -sf http://localhost:4002/healthz"
check "web shell responds" "curl -sf http://localhost:3000/"
check "shell title is Heimdall" "curl -sf http://localhost:3000/ | grep -q '<title>Heimdall</title>'"
check "PWA manifest" "curl -sf http://localhost:3000/manifest.webmanifest | grep -q '\"name\": \"Heimdall\"'"
check "service worker" "curl -sf http://localhost:3000/sw.js | grep -q 'heimdall-shell'"

LOGIN="$(curl -sS -c "$COOKIE" -X POST http://localhost:3000/graphql \
  -H 'content-type: application/json' \
  -d '{"query":"mutation { login(email:\"guest@demo.resort\", password:\"demo1234\") { email role } }"}' 2>/dev/null)"
if grep -q 'guest@demo.resort' <<<"$LOGIN"; then ok "GraphQL login (cookie)"; else bad "GraphQL login (cookie)"; fi

WALLET="$(curl -sS -b "$COOKIE" -X POST http://localhost:3000/graphql \
  -H 'content-type: application/json' \
  -d '{"query":"{ wallet { points tier } }"}' 2>/dev/null)"
if grep -q '"points":12400' <<<"$WALLET" && grep -q '"tier":"GOLD"' <<<"$WALLET"; then
  ok "wallet 12,400 / GOLD"
else
  bad "wallet 12,400 / GOLD"
fi

PROPS="$(curl -sS -b "$COOKIE" -X POST http://localhost:3000/graphql \
  -H 'content-type: application/json' \
  -d '{"query":"{ properties { slug occupancyPct } }"}' 2>/dev/null)"
check "properties seeded (marina-bay 32%)" "grep -q 'marina-bay' <<<\"\$PROPS\" && grep -q '\"occupancyPct\":32' <<<\"\$PROPS\""

MOBILE="$(curl -sS -X POST http://localhost:4002/api/v1/auth/login \
  -H 'content-type: application/json' \
  -d '{"email":"guest@demo.resort","password":"demo1234"}' 2>/dev/null)"
check "mobile bearer login" "grep -q '\"token\"' <<<\"\$MOBILE\""

SSE="$(set +o pipefail; curl -sN -m 2 http://localhost:4010/events 2>/dev/null | head -c 200 || true)"
if grep -q 'retry:' <<<"$SSE"; then ok "SSE stream opens"; else bad "SSE stream opens"; fi

if [[ "$WITH_CDC" == "1" ]]; then
  if pnpm cdc:smoke >/tmp/heimdall-cdc-smoke.log 2>&1; then
    ok "CDC 3-hop smoke"
  else
    bad "CDC 3-hop smoke (see /tmp/heimdall-cdc-smoke.log)"
  fi
fi

echo
echo "  $PASS passed, $FAIL failed"
[[ "$FAIL" -eq 0 ]]
