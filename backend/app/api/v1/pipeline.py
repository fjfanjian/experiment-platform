"""Pipeline API routes — adapted from AutoResearchClaw server/routes/pipeline.py."""

import asyncio
import dataclasses
import hashlib
import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.services import pipeline_service
from app.config import settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/pipeline", tags=["pipeline"])

# Track active runs (single-tenant MVP)
_active_run: dict[str, Any] | None = None
_run_task: asyncio.Task[Any] | None = None
_monitor_task: asyncio.Task[Any] | None = None


async def _monitor_pipeline_progress(run_dir: Path) -> None:
    """Poll heartbeat.json and update _active_run with stage progress."""
    global _active_run
    last_stage = 0
    # Wait a moment for the pipeline to start writing files
    await asyncio.sleep(3)
    while True:
        await asyncio.sleep(5)
        if not _active_run or _active_run.get("status") != "running":
            break
        try:
            hb_path = run_dir / "heartbeat.json"
            if not hb_path.exists():
                continue
            data = json.loads(hb_path.read_text(encoding="utf-8"))
            stage_num: int = data.get("last_stage", 0) or 0
            if stage_num <= 0 or stage_num == last_stage:
                continue
            last_stage = stage_num
            next_stage = min(stage_num + 1, 23)

            _active_run["current_stage"] = next_stage
            _active_run["current_stage_name"] = data.get("last_stage_name", "")

            await pipeline_service.broadcast_stage_event(
                pipeline_service.EventType.STAGE_COMPLETE,
                run_id=_active_run["run_id"],
                stage_number=stage_num,
                stage_name=data.get("last_stage_name", ""),
            )
        except Exception:
            continue


def _deep_update(base: dict[str, Any], overrides: dict[str, Any]) -> dict[str, Any]:
    for key, value in overrides.items():
        if isinstance(value, dict) and isinstance(base.get(key), dict):
            base[key] = _deep_update(dict(base[key]), value)
        else:
            base[key] = value
    return base


class PipelineStartRequest(BaseModel):
    topic: str | None = None
    auto_approve: bool = True


class PipelineStartResponse(BaseModel):
    run_id: str
    status: str
    output_dir: str


class PipelineResumeRequest(BaseModel):
    auto_approve: bool = True
    config_overrides: dict[str, Any] | None = None


@router.post("/start", response_model=PipelineStartResponse)
async def start_pipeline(
    req: PipelineStartRequest,
    db: AsyncSession = Depends(get_db),
):
    global _active_run, _run_task, _monitor_task

    if _active_run and _active_run.get("status") == "running":
        raise HTTPException(status_code=409, detail="A pipeline is already running")

    try:
        from researchclaw.config import RCConfig
        config = RCConfig.load(settings.researchclaw_config_path)
        topic = req.topic or config.research.topic
    except Exception:
        config = None
        topic = req.topic or "Untitled Research"

    # Replace config's hardcoded topic with the user-provided topic
    if config is not None and topic != config.research.topic:
        config = dataclasses.replace(
            config,
            research=dataclasses.replace(config.research, topic=topic),
        )

    ts = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
    topic_hash = hashlib.sha256(topic.encode()).hexdigest()[:6]
    run_id = f"rc-{ts}-{topic_hash}"

    artifacts_path = settings.artifacts_path / run_id
    artifacts_path.mkdir(parents=True, exist_ok=True)

    # Create run in MySQL
    run = await pipeline_service.create_run(
        db,
        run_id=run_id,
        topic=topic,
        config_yaml=json.dumps(req.model_dump()) if config is None else None,
        artifacts_path=str(artifacts_path),
    )
    await pipeline_service.start_run(db, run_id)
    await db.commit()

    _active_run = {
        "run_id": run_id,
        "status": "running",
        "output_dir": str(artifacts_path),
        "topic": topic,
        "current_stage": 1,
        "current_stage_name": "",
        "total_stages": 23,
    }

    # Broadcast event
    await pipeline_service.broadcast_stage_event(
        pipeline_service.EventType.PIPELINE_STARTED,
        run_id=run_id,
        stage_number=1,
        stage_name="Starting",
    )

    from app.database import async_session_factory

    async def _run_in_background() -> None:
        global _active_run, _monitor_task
        try:
            from researchclaw.adapters import AdapterBundle
            from researchclaw.pipeline.runner import execute_pipeline

            if config is None:
                raise RuntimeError("Config not available")

            loop = asyncio.get_event_loop()
            results = await loop.run_in_executor(
                None,
                lambda: execute_pipeline(
                    run_dir=artifacts_path,
                    run_id=run_id,
                    config=config,
                    adapters=AdapterBundle(),
                    auto_approve_gates=req.auto_approve,
                    skip_noncritical=True,
                ),
            )

            done = sum(1 for r in results if r.status.value == "done")
            failed = sum(1 for r in results if r.status.value == "failed")
            new_status = "completed" if failed == 0 else "failed"

            async with async_session_factory() as db2:
                await pipeline_service.complete_run(db2, run_id, new_status)
                await db2.commit()

            if _active_run:
                _active_run["status"] = new_status
                _active_run["current_stage"] = 23
                _active_run["current_stage_name"] = "Completed"

            if _monitor_task and not _monitor_task.done():
                _monitor_task.cancel()

            await pipeline_service.broadcast_stage_event(
                pipeline_service.EventType.PIPELINE_COMPLETED,
                run_id=run_id,
                stage_number=23,
                stage_name="Completed",
                stages_done=done,
                stages_failed=failed,
            )

        except Exception as exc:
            logger.exception("Pipeline run failed")
            from app.database import async_session_factory
            async with async_session_factory() as db2:
                await pipeline_service.complete_run(db2, run_id, "failed")
                await db2.commit()
            if _active_run:
                _active_run["status"] = "failed"
                _active_run["error"] = str(exc)
            if _monitor_task and not _monitor_task.done():
                _monitor_task.cancel()

    _run_task = asyncio.create_task(_run_in_background())
    _monitor_task = asyncio.create_task(_monitor_pipeline_progress(artifacts_path))

    return PipelineStartResponse(run_id=run_id, status="running", output_dir=str(artifacts_path))


@router.post("/resume/{run_id}", response_model=PipelineStartResponse)
async def resume_pipeline(
    run_id: str,
    req: PipelineResumeRequest,
    db: AsyncSession = Depends(get_db),
):
    global _active_run, _run_task, _monitor_task

    if _active_run and _active_run.get("status") == "running":
        raise HTTPException(status_code=409, detail="A pipeline is already running")

    run = await pipeline_service.get_run(db, run_id)
    if run is None:
        raise HTTPException(status_code=404, detail=f"Run not found: {run_id}")

    run_dir = Path(run.artifacts_path) if run.artifacts_path else settings.artifacts_path / run_id
    if not run_dir.exists():
        raise HTTPException(status_code=404, detail=f"Run artifacts not found: {run_id}")

    from researchclaw.config import RCConfig
    from researchclaw.pipeline.runner import read_checkpoint

    next_stage = read_checkpoint(run_dir)
    if next_stage is None:
        raise HTTPException(status_code=400, detail="No valid checkpoint found for this run")

    try:
        config = RCConfig.load(settings.researchclaw_config_path)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Unable to load pipeline config: {exc}") from exc

    config = dataclasses.replace(
        config,
        research=dataclasses.replace(config.research, topic=run.topic),
    )
    if req.config_overrides:
        config = RCConfig.from_dict(
            _deep_update(config.to_dict(), req.config_overrides),
            check_paths=False,
        )

    run.status = "running"
    run.current_stage = int(next_stage)
    if run.started_at is None:
        run.started_at = datetime.now(timezone.utc)
    await db.flush()
    await db.commit()

    _active_run = {
        "run_id": run_id,
        "status": "running",
        "output_dir": str(run_dir),
        "topic": run.topic,
        "current_stage": int(next_stage),
        "current_stage_name": next_stage.name,
        "total_stages": 23,
    }

    from app.database import async_session_factory

    await pipeline_service.broadcast_stage_event(
        pipeline_service.EventType.PIPELINE_STARTED,
        run_id=run_id,
        stage_number=int(next_stage),
        stage_name=next_stage.name,
    )

    async def _run_in_background() -> None:
        global _active_run, _monitor_task
        try:
            from researchclaw.adapters import AdapterBundle
            from researchclaw.pipeline.runner import execute_pipeline

            loop = asyncio.get_event_loop()
            results = await loop.run_in_executor(
                None,
                lambda: execute_pipeline(
                    run_dir=run_dir,
                    run_id=run_id,
                    config=config,
                    adapters=AdapterBundle(),
                    from_stage=next_stage,
                    auto_approve_gates=req.auto_approve,
                    skip_noncritical=True,
                ),
            )

            done = sum(1 for r in results if r.status.value == "done")
            failed = sum(1 for r in results if r.status.value == "failed")
            new_status = "completed" if failed == 0 else "failed"

            async with async_session_factory() as db2:
                await pipeline_service.complete_run(db2, run_id, new_status)
                await db2.commit()

            if _active_run:
                _active_run["status"] = new_status
                _active_run["current_stage"] = 23
                _active_run["current_stage_name"] = "Completed"
                _active_run["stages_done"] = done
                _active_run["stages_failed"] = failed

            if _monitor_task and not _monitor_task.done():
                _monitor_task.cancel()

            await pipeline_service.broadcast_stage_event(
                pipeline_service.EventType.PIPELINE_COMPLETED,
                run_id=run_id,
                stage_number=23,
                stage_name="Completed",
                stages_done=done,
                stages_failed=failed,
            )
        except Exception as exc:
            logger.exception("Pipeline resume failed")
            async with async_session_factory() as db2:
                await pipeline_service.complete_run(db2, run_id, "failed")
                await db2.commit()
            if _active_run:
                _active_run["status"] = "failed"
                _active_run["error"] = str(exc)
            if _monitor_task and not _monitor_task.done():
                _monitor_task.cancel()

    _run_task = asyncio.create_task(_run_in_background())
    _monitor_task = asyncio.create_task(_monitor_pipeline_progress(run_dir))

    return PipelineStartResponse(run_id=run_id, status="running", output_dir=str(run_dir))


@router.post("/stop")
async def stop_pipeline() -> dict[str, str]:
    global _active_run, _run_task, _monitor_task
    if not _run_task or not _active_run:
        raise HTTPException(status_code=404, detail="No pipeline is running")
    _run_task.cancel()
    if _monitor_task and not _monitor_task.done():
        _monitor_task.cancel()
    _active_run["status"] = "stopped"
    return {"status": "stopped"}


@router.get("/status")
async def pipeline_status() -> dict[str, Any]:
    if not _active_run:
        return {"status": "idle"}
    return dict(_active_run)


@router.get("/doctor")
async def doctor_check() -> dict[str, Any]:
    if not settings.arc_url:
        raise HTTPException(status_code=503, detail="AutoResearchClaw service is not configured")

    import httpx

    target = settings.arc_url.rstrip("/") + "/api/doctor"
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(target)
            response.raise_for_status()
            return response.json()
    except httpx.HTTPStatusError as exc:
        raise HTTPException(status_code=exc.response.status_code, detail=exc.response.text) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"AutoResearchClaw upstream error: {exc}") from exc


@router.get("/stages")
async def pipeline_stages() -> dict[str, Any]:
    """Get the 23-stage pipeline definition."""
    try:
        from researchclaw.pipeline.stages import Stage, PHASE_MAP
        _stage_phase: dict[int, str] = {}
        for phase_key, stage_tuple in PHASE_MAP.items():
            letter = phase_key[0]
            for s in stage_tuple:
                _stage_phase[int(s)] = letter

        stages = []
        for s in Stage:
            stages.append({
                "number": int(s),
                "name": s.name,
                "phase": _stage_phase.get(int(s), ""),
            })
        return {"stages": stages}
    except ImportError:
        return {"stages": []}
