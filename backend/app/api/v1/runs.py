"""Runs API routes — list, get, stages, metrics, artifacts, logs, HITL."""

import base64
import json
import logging
import mimetypes
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.services import pipeline_service
from app.config import settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/runs", tags=["runs"])

TEXT_EXTENSIONS = {
    ".md", ".txt", ".json", ".yaml", ".yml", ".py", ".tex", ".bib",
    ".log", ".csv", ".sh", ".js", ".ts", ".tsx", ".jsx", ".css",
    ".html", ".xml", ".ini", ".cfg", ".dockerfile", ".gitignore",
}


def _safe_run_dir(run_id: str) -> Path:
    artifacts_root = settings.artifacts_path.resolve()
    run_dir = (artifacts_root / run_id).resolve()
    if not str(run_dir).startswith(str(artifacts_root)):
        raise HTTPException(status_code=400, detail="Invalid run_id")
    if not run_dir.exists():
        raise HTTPException(status_code=404, detail=f"Run not found: {run_id}")
    return run_dir


def _build_tree(root: Path, rel_prefix: str = "") -> dict[str, Any]:
    name = root.name
    rel_path = f"{rel_prefix}/{name}" if rel_prefix else name
    if root.is_dir():
        children: list[dict[str, Any]] = []
        try:
            for child in sorted(root.iterdir()):
                children.append(_build_tree(child, rel_path))
        except OSError:
            pass
        return {"name": name, "path": rel_path, "type": "directory", "children": children}
    else:
        stat = root.stat()
        return {"name": name, "path": rel_path, "type": "file", "size": stat.st_size, "mtime": stat.st_mtime}


# ── Run list/get (DB-backed) ──────────────────────────────────

@router.get("")
async def list_runs(
    limit: int = 50,
    offset: int = 0,
    status: str | None = None,
    sort_by: str = "created_at",
    sort_order: str = "desc",
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    runs, total = await pipeline_service.list_runs(
        db, limit=limit, offset=offset, status=status, sort_by=sort_by, sort_order=sort_order
    )
    return {
        "runs": [
            {
                "run_id": r.run_id, "topic": r.topic, "status": r.status,
                "current_stage": r.current_stage, "total_stages": r.total_stages,
                "created_at": r.created_at.isoformat() if r.created_at else None,
                "started_at": r.started_at.isoformat() if r.started_at else None,
                "completed_at": r.completed_at.isoformat() if r.completed_at else None,
            }
            for r in runs
        ],
        "total": total,
    }


@router.get("/{run_id}")
async def get_run(run_id: str, db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    run = await pipeline_service.get_run(db, run_id)
    if run is None:
        raise HTTPException(status_code=404, detail=f"Run not found: {run_id}")
    stages = await pipeline_service.get_run_stages(db, run_id)
    return {
        "run_id": run.run_id, "topic": run.topic, "status": run.status,
        "current_stage": run.current_stage, "total_stages": run.total_stages,
        "artifacts_path": run.artifacts_path,
        "created_at": run.created_at.isoformat() if run.created_at else None,
        "started_at": run.started_at.isoformat() if run.started_at else None,
        "completed_at": run.completed_at.isoformat() if run.completed_at else None,
        "stages": [
            {
                "stage_number": s.stage_number, "stage_name": s.stage_name,
                "status": s.status, "error_message": s.error_message,
                "started_at": s.started_at.isoformat() if s.started_at else None,
                "completed_at": s.completed_at.isoformat() if s.completed_at else None,
            }
            for s in stages
        ],
    }


# ── Artifacts ──────────────────────────────────────────────────

@router.get("/{run_id}/artifacts")
async def list_artifacts(run_id: str) -> dict[str, Any]:
    run_dir = _safe_run_dir(run_id)
    children: list[dict[str, Any]] = []
    try:
        for child in sorted(run_dir.iterdir()):
            children.append(_build_tree(child))
    except OSError:
        pass
    return {"run_id": run_id, "tree": {"name": run_id, "path": "", "type": "directory", "children": children}}


@router.get("/{run_id}/artifacts/{path:path}")
async def get_artifact(run_id: str, path: str) -> dict[str, Any]:
    run_dir = _safe_run_dir(run_id)
    safe_path = Path(path).name if ".." in path else path
    file_path = (run_dir / safe_path).resolve()
    if not str(file_path).startswith(str(run_dir.resolve())):
        raise HTTPException(status_code=400, detail="Invalid path")
    if not file_path.exists() or not file_path.is_file():
        raise HTTPException(status_code=404, detail="File not found")

    mime_type, _ = mimetypes.guess_type(str(file_path))
    mime_type = mime_type or "application/octet-stream"

    if mime_type.startswith("text/") or file_path.suffix.lower() in TEXT_EXTENSIONS:
        try:
            content = file_path.read_text(encoding="utf-8", errors="replace")
            return {"path": path, "mime_type": mime_type, "content": content}
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"Read error: {exc}")
    else:
        try:
            data = file_path.read_bytes()
            return {"path": path, "mime_type": mime_type, "content": base64.b64encode(data).decode("ascii"), "encoding": "base64"}
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"Read error: {exc}")


# ── Logs ───────────────────────────────────────────────────────

@router.get("/{run_id}/logs")
async def get_logs(run_id: str, tail: int = Query(200, ge=1, le=2000)) -> dict[str, Any]:
    run_dir = _safe_run_dir(run_id)
    log_path = run_dir / "pipeline.log"
    if not log_path.exists():
        return {"run_id": run_id, "lines": [], "total_lines": 0}
    try:
        text = log_path.read_text(encoding="utf-8", errors="replace")
        all_lines = text.splitlines()
        lines = all_lines[-tail:] if len(all_lines) > tail else all_lines
        return {"run_id": run_id, "lines": lines, "total_lines": len(all_lines), "tail": tail}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Read error: {exc}")


# ── HITL ───────────────────────────────────────────────────────

@router.get("/{run_id}/hitl")
async def get_hitl_status(run_id: str) -> dict[str, Any]:
    run_dir = _safe_run_dir(run_id)
    hitl_dir = run_dir / "hitl"
    session_data = None
    waiting_data = None

    session_path = hitl_dir / "session.json"
    if session_path.exists():
        try:
            session_data = json.loads(session_path.read_text())
        except Exception:
            pass
    waiting_path = hitl_dir / "waiting.json"
    if waiting_path.exists():
        try:
            waiting_data = json.loads(waiting_path.read_text())
        except Exception:
            pass

    return {"run_id": run_id, "session": session_data, "waiting": waiting_data}


# ── Metrics ────────────────────────────────────────────────────

@router.get("/{run_id}/metrics")
async def get_run_metrics(run_id: str) -> dict[str, Any]:
    run_dir = _safe_run_dir(run_id)
    metrics: dict[str, Any] = {}
    results_file = run_dir / "results.json"
    if results_file.exists():
        try:
            metrics = json.loads(results_file.read_text())
        except Exception:
            pass
    return {"run_id": run_id, "metrics": metrics}
