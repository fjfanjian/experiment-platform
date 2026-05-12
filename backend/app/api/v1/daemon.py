"""Daemon control API routes."""

import os
import signal

from fastapi import APIRouter

from app.config import settings
from app.engine.queue_engine import is_engine_running
from app.services.expq_proxy import expq_enabled, expq_request

router = APIRouter(prefix="/daemon", tags=["daemon"])


@router.get("/status")
async def daemon_status():
    if expq_enabled():
        upstream = await expq_request("GET", "/api/v1/status")
        return {"running": bool(upstream.get("engine_running")), "pid": None}

    pid = None
    pid_path = settings.data_path / "engine.pid"
    if pid_path.exists():
        try:
            pid = int(pid_path.read_text().strip())
        except (ValueError, OSError):
            pass
    return {"running": is_engine_running(), "pid": pid}


@router.post("/start")
async def daemon_start():
    if expq_enabled():
        return await expq_request("POST", "/api/v1/daemon/start")

    if is_engine_running():
        return {"ok": True, "message": "already running"}

    pid = os.fork()
    if pid == 0:
        import asyncio
        from app.engine.queue_engine import run_engine

        os.setsid()
        import sys as _sys
        devnull = os.open(os.devnull, os.O_RDWR)
        os.dup2(devnull, _sys.stdin.fileno())
        os.dup2(devnull, _sys.stdout.fileno())
        os.dup2(devnull, _sys.stderr.fileno())
        os.close(devnull)

        asyncio.run(run_engine())
        _sys.exit(0)

    return {"ok": True, "pid": pid}


@router.post("/stop")
async def daemon_stop():
    if expq_enabled():
        return await expq_request("POST", "/api/v1/daemon/stop")

    if not is_engine_running():
        return {"ok": True, "message": "not running"}

    pid_path = settings.data_path / "engine.pid"
    pid = int(pid_path.read_text().strip())
    os.kill(pid, signal.SIGTERM)
    return {"ok": True}
