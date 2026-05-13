#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
COMPOSE_FILE="$PROJECT_DIR/docker/docker-compose.yml"
EXP_WEB_PID_FILE="$HOME/.expq/web.pid"

echo "============================================"
echo " 实验平台 — 停止所有服务"
echo "============================================"
echo ""

# ── 1. Stop expq engine daemon ────────────────────────────────────
echo "[1/3] Stopping expq engine daemon..."
if command -v expq &>/dev/null; then
    if expq daemon status 2>/dev/null | grep -q "running"; then
        expq daemon stop
        echo "      expq engine stopped."
    else
        echo "      expq engine is not running."
    fi
else
    echo "      expq not found, skipping."
fi
echo ""

# ── 2. Stop expq web API ──────────────────────────────────────────
echo "[2/3] Stopping expq web API..."
if [ -f "$EXP_WEB_PID_FILE" ]; then
    WEB_PID=$(cat "$EXP_WEB_PID_FILE")
    if kill -0 "$WEB_PID" 2>/dev/null; then
        kill "$WEB_PID"
        echo "      expq web API stopped (pid=$WEB_PID)."
    else
        echo "      expq web API process not found (stale pid file)."
    fi
    rm -f "$EXP_WEB_PID_FILE"
else
    # Fallback: kill by port
    WEB_PID=$(lsof -ti :18082 2>/dev/null || true)
    if [ -n "$WEB_PID" ]; then
        kill "$WEB_PID" 2>/dev/null || true
        echo "      Killed process on port 18082 (pid=$WEB_PID)."
    else
        echo "      expq web API not running on port 18082."
    fi
fi
echo ""

# ── 3. Stop Docker services ───────────────────────────────────────
echo "[3/3] Stopping Docker services..."
(cd "$PROJECT_DIR" && docker compose -f "$COMPOSE_FILE" down)
echo "      Docker services stopped."
echo ""

echo "============================================"
echo " All services stopped."
echo "============================================"
