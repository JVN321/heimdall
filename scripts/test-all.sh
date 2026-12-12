#!/usr/bin/env bash
# Heimdall full test run: static gates -> unit -> stack -> API -> UI -> mobile.
#   bash scripts/test-all.sh            # stops the stack afterwards
#   KEEP_STACK=1 bash scripts/test-all.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

echo "== 1/7 typecheck =="
pnpm typecheck
echo "== 2/7 lint =="
pnpm lint
echo "== 3/7 unit tests (all packages) =="
pnpm test
echo "== 4/7 production builds =="
pnpm build
echo "== 5/7 mobile unit tests (www assembly) =="
pnpm --filter @resort/mobile test

echo "== 6/7 stack up =="
bash scripts/stack.sh up
if [[ "${KEEP_STACK:-0}" != "1" ]]; then
  trap 'bash scripts/stack.sh down' EXIT
fi

echo "== 7/7 API + UI smoke =="
bash scripts/smoke-api.sh --cdc
node scripts/e2e-ui.mjs

echo
echo "All Heimdall checks passed."
