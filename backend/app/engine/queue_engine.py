"""Queue engine daemon — ported from experiment-queue engine.py, using MySQL."""

import os
import signal
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from app.config import settings
from app.database import async_session_factory
from app.services import queue_service
from app.engine import tmux_manager

DEFAULT_POLL_INTERVAL = 3

_running = True


def _handle_shutdown(signum, frame):
    global _running
    _running = False


def is_engine_running() -> bool:
    """Check if the engine daemon is currently running."""
    pid_path = settings.data_path / "engine.pid"
    if not pid_path.exists():
        return False
    try:
        pid = int(pid_path.read_text().strip())
        os.kill(pid, 0)
        return True
    except (ValueError, OSError):
        pid_path.unlink(missing_ok=True)
        return False


def _write_pid() -> None:
    (settings.data_path / "engine.pid").write_text(str(os.getpid()))


def _remove_pid() -> None:
    (settings.data_path / "engine.pid").unlink(missing_ok=True)


async def _recover_orphans() -> None:
    """On startup, recover any experiments left in 'running' state."""
    async with async_session_factory() as db:
        item = await queue_service.get_running_item(db)
        if item is None:
            return

        tmux_session = (item.metadata_json or {}).get("tmux_session", "")
        if tmux_session and tmux_manager.session_exists(tmux_session):
            print(f"[engine] Re-attaching to existing tmux session: {tmux_session}")
        else:
            print(f"[engine] Marking interrupted experiment: {item.id}")
            await queue_service.update_item(
                db, item.id,
                status="interrupted",
                completed_at=datetime.now(timezone.utc),
            )
            await db.commit()


async def _finalize_item(item, db, status: str, exit_code: Optional[int] = None) -> None:
    await queue_service.update_item(
        db, item.id,
        status=status,
        completed_at=datetime.now(timezone.utc),
    )


async def _start_experiment(item, db) -> None:
    session_name = f"expq_{item.id}"[:50]
    session_name = session_name.replace(" ", "_").replace("/", "_")

    log_file = settings.logs_path / f"{item.id}.log"
    exit_code_file = settings.logs_path / f"{item.id}.exit"

    try:
        tmux_manager.launch_experiment(
            session_name=session_name,
            command=item.command,
            log_file=log_file,
            exit_code_file=exit_code_file,
            working_dir=item.working_dir or ".",
            conda_env=item.conda_env or "",
        )
    except Exception as e:
        print(f"[engine] Failed to launch experiment {item.id}: {e}")
        await queue_service.update_item(
            db, item.id,
            status="failed",
            completed_at=datetime.now(timezone.utc),
        )
        await db.commit()
        return

    rel_log = log_file.relative_to(settings.logs_path.parent)
    await queue_service.update_item(
        db, item.id,
        status="running",
        pid=os.getpid(),
        started_at=datetime.now(timezone.utc),
        logs_path=str(rel_log),
        metadata_json={**(item.metadata_json or {}), "tmux_session": session_name},
    )
    await db.commit()
    print(f"[engine] Started experiment {item.id} in tmux session {session_name}")


async def run_engine(poll_interval: int = DEFAULT_POLL_INTERVAL) -> None:
    global _running

    if is_engine_running():
        print("[engine] Error: Engine is already running (PID file exists).")
        sys.exit(1)

    signal.signal(signal.SIGTERM, _handle_shutdown)
    signal.signal(signal.SIGINT, _handle_shutdown)

    print(f"[engine] Starting experiment queue engine (pid={os.getpid()})")

    await _recover_orphans()
    _write_pid()

    try:
        while _running:
            async with async_session_factory() as db:
                try:
                    running_item = await queue_service.get_running_item(db)

                    if running_item is not None:
                        tmux_session = (running_item.metadata_json or {}).get("tmux_session", "")
                        if tmux_session and tmux_manager.session_exists(tmux_session):
                            pass  # Still running
                        else:
                            exit_code_file = settings.logs_path / f"{running_item.id}.exit"
                            exit_code = tmux_manager.read_exit_code(exit_code_file)

                            if exit_code == 0:
                                status = "completed"
                                print(f"[engine] Experiment {running_item.id} completed successfully")
                            else:
                                status = "failed"
                                print(f"[engine] Experiment {running_item.id} failed with exit code {exit_code}")

                            await _finalize_item(running_item, db, status, exit_code)
                            exit_code_file.unlink(missing_ok=True)
                            await db.commit()
                    else:
                        next_item = await queue_service.get_next_pending(db)
                        if next_item is not None:
                            await _start_experiment(next_item, db)

                except Exception as e:
                    print(f"[engine] Error in engine loop: {e}")
                    await db.rollback()

            time.sleep(poll_interval)

    finally:
        _remove_pid()
        print("[engine] Engine stopped.")
