#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
COMPOSE_FILE="$PROJECT_DIR/docker/docker-compose.yml"
COMPOSE_CMD="docker compose -f $COMPOSE_FILE"

# ── Target selection ──────────────────────────────────────────────
# Default: rebuild backend only.  expq runs natively on the GPU host
# (not in a container), so it is NOT rebuilt via Docker.
TARGETS="backend"

print_usage() {
    echo "Usage: $0 [--all] [--full] [--help]"
    echo ""
    echo "  (no flag)   Rebuild backend container and restart it"
    echo "  --all       Also rebuild the frontend container"
    echo "  --full      Full teardown + rebuild of ALL Docker services (including mysql init)"
    echo "  --help      Show this message"
    echo ""
    echo "  Note: expq (experiment queue) runs natively on the GPU host."
    echo "        To update it: cd ../experiment-queue && pip install -e ."
}

while [[ $# -gt 0 ]]; do
    case "$1" in
        --all)   TARGETS="backend frontend" ;;
        --full)  FULL=true ;;
        --help)  print_usage; exit 0 ;;
        *)       echo "Unknown option: $1"; print_usage; exit 1 ;;
    esac
    shift
done

echo "==> Rebuilding: $TARGETS"

if [[ "${FULL:-false}" == "true" ]]; then
    echo "==> Full rebuild: stopping all containers first..."
    (cd "$PROJECT_DIR" && $COMPOSE_CMD down)
    echo "==> Rebuilding all services..."
    (cd "$PROJECT_DIR" && $COMPOSE_CMD build --no-cache)
    echo "==> Starting all services..."
    (cd "$PROJECT_DIR" && $COMPOSE_CMD up -d)
else
    echo "==> Building images for: $TARGETS"
    (cd "$PROJECT_DIR" && $COMPOSE_CMD build $TARGETS)

    echo "==> Restarting containers: $TARGETS"
    (cd "$PROJECT_DIR" && $COMPOSE_CMD up -d --force-recreate $TARGETS)

    # If mysql or frontend stopped accidentally, bring them back
    echo "==> Ensuring all other services are up..."
    (cd "$PROJECT_DIR" && $COMPOSE_CMD up -d)
fi

echo ""
echo "==> Done. Container status:"
(cd "$PROJECT_DIR" && docker compose -f "$COMPOSE_FILE" ps)

echo ""
echo "==> Service endpoints:"
echo "    Backend API:  http://localhost:18081"
echo "    Frontend:     http://localhost:5173"
echo "    expq (native): http://localhost:18082  (run 'expq daemon start' + 'expq web &' on host)"
