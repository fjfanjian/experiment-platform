#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
COMPOSE_FILE="$PROJECT_DIR/docker/docker-compose.yml"

echo "============================================"
echo " 实验平台 — GPU 工作站全栈启动"
echo "============================================"
echo ""

# ── 1. Start Docker services ──────────────────────────────────────
echo "[1/4] Starting Docker services (mysql, backend, frontend)..."
(cd "$PROJECT_DIR" && docker compose -f "$COMPOSE_FILE" up -d)

# Wait for MySQL to be healthy
echo "      Waiting for MySQL health check..."
timeout 60 bash -c '
  until docker compose -f "'"$COMPOSE_FILE"'" ps mysql 2>/dev/null | grep -q "healthy"; do
    sleep 2
  done
' || echo "      Warning: MySQL health check timed out, continuing anyway..."

echo "      Docker services started."
echo ""

# ── 2. Start expq engine daemon ──────────────────────────────────
echo "[2/4] Starting expq engine daemon (native)..."
if command -v expq &>/dev/null; then
    if expq daemon status 2>/dev/null | grep -q "running"; then
        echo "      expq engine is already running."
    else
        expq daemon start
        echo "      expq engine started."
    fi
else
    echo "      ERROR: expq not found. Install it: cd ../experiment-queue && pip install -e ."
    echo "      Skipping expq startup."
fi
echo ""

# ── 3. Start expq web API ────────────────────────────────────────
echo "[3/4] Starting expq web API (native, port 18082)..."
EXP_WEB_PID_FILE="$HOME/.expq/web.pid"

# Check if already running on port 18082
if curl -s http://127.0.0.1:18082/api/v1/status >/dev/null 2>&1; then
    echo "      expq web API is already running on port 18082."
else
    nohup expq web --host 127.0.0.1 --no-open --port 18082 \
        >"$HOME/.expq/web.log" 2>&1 &
    EXP_WEB_PID=$!
    echo $EXP_WEB_PID > "$EXP_WEB_PID_FILE"
    echo "      expq web API started (pid=$EXP_WEB_PID, log: ~/.expq/web.log)."
fi
echo ""

# ── 4. Verify ─────────────────────────────────────────────────────
echo "[4/4] Verifying services..."
echo ""

# Docker containers
echo "  Docker containers:"
(cd "$PROJECT_DIR" && docker compose -f "$COMPOSE_FILE" ps 2>/dev/null)
echo ""

# expq API reachable from Docker?
if docker exec exp-platform-backend curl -s http://host.docker.internal:18082/api/v1/status >/dev/null 2>&1; then
    echo "  expq → backend connectivity: OK"
else
    echo "  expq → backend connectivity: FAIL (check expq web and host.docker.internal)"
fi
echo ""

echo "============================================"
echo " All services started. Access:"
echo "   Frontend:    http://localhost:5173"
echo "   Backend API: http://localhost:18081"
echo "   expq API:    http://localhost:18082"
echo "   expq CLI:    expq status"
echo "============================================"
