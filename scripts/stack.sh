#!/usr/bin/env bash
# Heimdall local stack — start/stop every service with logs and PID files.
#
#   bash scripts/stack.sh up        # docker + db + cdc + 7 app processes
#   bash scripts/stack.sh down      # stop app processes (keeps containers/volumes)
#   bash scripts/stack.sh down --all
#   bash scripts/stack.sh status
#   NO_RESET=1 bash scripts/stack.sh up   # keep existing data
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

RUN_DIR="$ROOT/.run"
LOG_DIR="$RUN_DIR/logs"
PID_DIR="$RUN_DIR/pids"
mkdir -p "$LOG_DIR" "$PID_DIR"

APPS=(workers bff-web bff-mobile web-shell mfe-loyalty mfe-shows mfe-limits)
declare -A URLS=(
  [workers]="http://127.0.0.1:4010/"
  [bff-web]="http://127.0.0.1:4001/healthz"
  [bff-mobile]="http://127.0.0.1:4002/healthz"
  [web-shell]="http://127.0.0.1:3000/"
  [mfe-loyalty]="http://127.0.0.1:3001/"
  [mfe-shows]="http://127.0.0.1:3002/"
  [mfe-limits]="http://127.0.0.1:3003/"
)
declare -A CMDS=(
  [workers]="pnpm --filter @resort/workers start"
  [bff-web]="pnpm --filter @resort/bff-web start"
  [bff-mobile]="pnpm --filter @resort/bff-mobile start"
  [web-shell]="pnpm --filter @resort/web-shell dev"
  [mfe-loyalty]="pnpm --filter @resort/mfe-loyalty dev"
  [mfe-shows]="pnpm --filter @resort/mfe-shows dev"
  [mfe-limits]="pnpm --filter @resort/mfe-limits dev"
)

say() { printf '  %s\n' "$*"; }

# Optional CLI/env selectors:
#   OBSERVE=1 / --observe   also start otel-lgtm and point the apps at :4318
#   NO_RESET=1 / --no-reset keep the existing database
#   ONLY=bff-web,workers / --only=bff-web,workers start only those app processes
OBSERVE="${OBSERVE:-0}"
NO_RESET="${NO_RESET:-0}"
ONLY="${ONLY:-}"
CMD="${1:-}"
shift || true
for arg in "$@"; do
  case "$arg" in
    --observe) OBSERVE=1 ;;
    --no-reset) NO_RESET=1 ;;
    --only=*) ONLY="${arg#--only=}" ;;
    *) echo "unknown option: $arg" >&2; exit 2 ;;
  esac
done

# Auto-detect the observe profile. If the otel-lgtm collector is already running
# (e.g. it was started by `pnpm observe:up` earlier), keep the apps exporting OTLP
# even when the caller forgot `OBSERVE=1`/`--observe`. This is what makes a bare
# `pnpm stack:restart` after `pnpm observe:up` keep the dashboards populated.
# Only relevant to commands that start apps; status/logs/down don't need it.
if [[ "$CMD" == "up" || "$CMD" == "restart" ]] && [[ "$OBSERVE" != "1" ]] \
  && docker ps --filter "name=^/resort-otel-lgtm$" --format '{{.Names}}' 2>/dev/null | grep -qx resort-otel-lgtm; then
  OBSERVE=1
  say "observe profile auto-detected (resort-otel-lgtm already running)"
fi

want_app() {
  [[ -z "$ONLY" ]] || [[ ",$ONLY," == *",$1,"* ]]
}

port_in_use() { curl -sf --max-time 1 "$1" >/dev/null 2>&1; }

wait_http() {
  local name="$1" url="$2" timeout="${3:-60}"
  for _ in $(seq 1 "$timeout"); do
    if curl -sf --max-time 1 "$url" >/dev/null 2>&1; then
      say "✔ $name ready"
      return 0
    fi
    sleep 1
  done
  echo "✘ $name did not become ready ($url). Last log lines:" >&2
  tail -20 "$LOG_DIR/$name.log" >&2 || true
  return 1
}

start_app() {
  local name="$1"
  if [[ -f "$PID_DIR/$name.pid" ]] && kill -0 "$(cat "$PID_DIR/$name.pid")" 2>/dev/null; then
    say "• $name already running"
    return 0
  fi
  if port_in_use "${URLS[$name]}"; then
    echo "✘ port for $name is already in use by a process this script did not start." >&2
    echo "  Stop it first (see RUNBOOK.md → Troubleshooting)." >&2
    return 1
  fi
  setsid bash -c "cd '$ROOT' && exec ${CMDS[$name]}" >"$LOG_DIR/$name.log" 2>&1 &
  echo $! >"$PID_DIR/$name.pid"
  say "• started $name (pid $!)"
}

stop_app() {
  local name="$1"
  local pidfile="$PID_DIR/$name.pid"
  [[ -f "$pidfile" ]] || return 0
  local pid
  pid="$(cat "$pidfile")"
  if kill -0 "$pid" 2>/dev/null; then
    kill -- "-$pid" 2>/dev/null || kill "$pid" 2>/dev/null || true
    for _ in $(seq 1 20); do
      kill -0 "$pid" 2>/dev/null || break
      sleep 0.25
    done
    if kill -0 "$pid" 2>/dev/null; then
      kill -9 -- "-$pid" 2>/dev/null || kill -9 "$pid" 2>/dev/null || true
    fi
    say "• stopped $name"
  fi
  rm -f "$pidfile"
}

wait_ports_free() {
  for _ in $(seq 1 30); do
    local busy=0
    for name in "${APPS[@]}"; do
      if port_in_use "${URLS[$name]}"; then busy=1; fi
    done
    [[ "$busy" -eq 0 ]] && return 0
    sleep 0.5
  done
  echo "✘ app ports are still busy after stopping the stack." >&2
  echo "  Identify the listener with: ss -ltnp | grep -E ':(3000|3001|3002|3003|4001|4002|4010)'" >&2
  return 1
}

stop_all() {
  for name in "${APPS[@]}"; do stop_app "$name"; done
}

up() {
  echo "Heimdall stack up"
  stop_all
  wait_ports_free

  echo "→ containers"
  if [[ "$OBSERVE" == "1" ]]; then
    docker compose --profile observe up -d --wait
    export OTEL_EXPORTER_OTLP_ENDPOINT="${OTEL_EXPORTER_OTLP_ENDPOINT:-http://localhost:4318}"
    say "observe profile on → Grafana http://localhost:3005"
  else
    docker compose up -d --wait
  fi

  if [[ "$NO_RESET" != "1" ]]; then
    echo "→ database (reset + seed)"
    pnpm db:reset
    pnpm db:seed
  fi

  echo "→ Debezium connector"
  pnpm cdc:register

  echo "→ workers + BFFs"
  for name in workers bff-web bff-mobile; do
    want_app "$name" && start_app "$name"
  done
  for name in workers bff-web bff-mobile; do
    want_app "$name" && wait_http "$name" "${URLS[$name]}" 30
  done

  echo "→ web shell + remotes"
  for name in web-shell mfe-loyalty mfe-shows mfe-limits; do
    want_app "$name" && start_app "$name"
  done
  for name in web-shell mfe-loyalty mfe-shows mfe-limits; do
    want_app "$name" && wait_http "$name" "${URLS[$name]}" 60
  done

  cat <<BANNER

  Heimdall is up
  ────────────────────────────────────────────────
  App        http://localhost:3000
  GraphQL    http://localhost:4001/graphql
  REST docs  http://localhost:4002/docs
  SSE        http://localhost:4010/events
  Redpanda   http://localhost:8080
  Logs       .run/logs/<name>.log  ·  pnpm stack:logs
  Stop       pnpm stack:down
  Keep data  NO_RESET=1 pnpm stack:up
  Observe    OBSERVE=1 pnpm stack:up  (Grafana :3005)
  Subset     ONLY=bff-web,workers pnpm stack:up
BANNER
}

down() {
  stop_all
  if [[ "${1:-}" == "--all" ]]; then
    docker compose --profile observe down
    say "containers stopped (volumes kept)"
  fi
}

logs() {
  local name="${1:-}"
  if [[ -n "$name" ]]; then
    tail -n 100 -f "$LOG_DIR/$name.log"
  else
    tail -n 30 -f "$LOG_DIR"/*.log
  fi
}

status() {
  echo "app processes:"
  for name in "${APPS[@]}"; do
    local pidfile="$PID_DIR/$name.pid"
    if [[ -f "$pidfile" ]] && kill -0 "$(cat "$pidfile")" 2>/dev/null; then
      printf '  ✔ %-12s pid %s\n' "$name" "$(cat "$pidfile")"
    else
      printf '  ✘ %-12s stopped\n' "$name"
    fi
  done
  echo "containers:"
  docker compose --profile observe ps --format '  {{.Service}}  {{.State}}  {{.Health}}' 2>/dev/null || true
}

case "$CMD" in
  up) up ;;
  down) down "${1:-}" ;;
  restart) down; up ;;
  status) status ;;
  logs) logs "${1:-}" ;;
  *)
    echo "usage: $0 {up [--observe] [--no-reset] [--only=name,...]|down [--all]|restart|status|logs [name]}" >&2
    exit 2
    ;;
esac
