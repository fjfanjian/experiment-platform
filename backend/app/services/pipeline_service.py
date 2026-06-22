"""Pipeline service — wraps AutoResearchClaw pipeline runner, stores state in MySQL."""

from datetime import datetime, timezone
from typing import Any, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.pipeline import ResearchRun, PipelineStage
from app.api.websocket.events import Event, EventType
from app.api.websocket.manager import event_manager


async def create_run(
    db: AsyncSession,
    run_id: str,
    topic: str,
    config_yaml: Optional[str] = None,
    artifacts_path: Optional[str] = None,
) -> ResearchRun:
    """Create a new pipeline run record."""
    run = ResearchRun(
        run_id=run_id,
        topic=topic,
        status="created",
        config_yaml=config_yaml,
        artifacts_path=artifacts_path,
    )
    db.add(run)
    await db.flush()
    await db.refresh(run)
    return run


async def start_run(db: AsyncSession, run_id: str) -> Optional[ResearchRun]:
    """Mark a run as started."""
    result = await db.execute(
        select(ResearchRun).where(ResearchRun.run_id == run_id)
    )
    run = result.scalar_one_or_none()
    if run is None:
        return None
    run.status = "running"
    run.started_at = datetime.now(timezone.utc)
    await db.flush()
    await db.refresh(run)
    return run


async def update_run_stage(
    db: AsyncSession,
    run_id: str,
    stage_number: int,
    stage_name: str,
    status: str = "completed",
    result_json: Optional[dict] = None,
    error_message: Optional[str] = None,
) -> Optional[PipelineStage]:
    """Record a pipeline stage result."""
    # Upsert: check if stage record exists
    result = await db.execute(
        select(PipelineStage).where(
            PipelineStage.run_id == run_id,
            PipelineStage.stage_number == stage_number,
        )
    )
    stage = result.scalar_one_or_none()

    if stage is None:
        stage = PipelineStage(
            run_id=run_id,
            stage_number=stage_number,
            stage_name=stage_name,
        )
        db.add(stage)

    stage.status = status
    if result_json:
        stage.result_json = result_json
    if error_message:
        stage.error_message = error_message
    if status == "running":
        stage.started_at = datetime.now(timezone.utc)
    elif status in ("completed", "failed", "skipped"):
        stage.completed_at = datetime.now(timezone.utc)

    await db.flush()
    await db.refresh(stage)

    # Update parent run's current_stage
    result = await db.execute(
        select(ResearchRun).where(ResearchRun.run_id == run_id)
    )
    run = result.scalar_one_or_none()
    if run:
        run.current_stage = stage_number
        await db.flush()

    return stage


async def complete_run(
    db: AsyncSession, run_id: str, status: str = "completed"
) -> Optional[ResearchRun]:
    """Mark a run as completed or failed."""
    result = await db.execute(
        select(ResearchRun).where(ResearchRun.run_id == run_id)
    )
    run = result.scalar_one_or_none()
    if run is None:
        return None
    run.status = status
    run.completed_at = datetime.now(timezone.utc)
    run.current_stage = 23
    await db.flush()
    await db.refresh(run)
    return run


async def list_runs(
    db: AsyncSession,
    limit: int = 50,
    offset: int = 0,
    status: str | None = None,
    sort_by: str = "created_at",
    sort_order: str = "desc",
) -> tuple[list[ResearchRun], int]:
    """List historical runs with optional status filter and sorting."""
    from sqlalchemy import func

    # Build base query
    base_query = select(ResearchRun)
    if status:
        base_query = base_query.where(ResearchRun.status == status)

    # Count total
    count_result = await db.execute(
        select(func.count(ResearchRun.id)).select_from(base_query.subquery())
    )
    total = count_result.scalar() or 0

    # Apply sorting
    order_col = getattr(ResearchRun, sort_by, ResearchRun.created_at)
    if sort_order.lower() == "desc":
        order_col = order_col.desc()
    else:
        order_col = order_col.asc()

    result = await db.execute(
        base_query.order_by(order_col).offset(offset).limit(limit)
    )
    runs = list(result.scalars().all())
    return runs, total


async def get_run(db: AsyncSession, run_id: str) -> Optional[ResearchRun]:
    """Get a single run."""
    result = await db.execute(
        select(ResearchRun).where(ResearchRun.run_id == run_id)
    )
    return result.scalar_one_or_none()


async def get_run_stages(db: AsyncSession, run_id: str) -> list[PipelineStage]:
    """Get all stages for a run."""
    result = await db.execute(
        select(PipelineStage)
        .where(PipelineStage.run_id == run_id)
        .order_by(PipelineStage.stage_number.asc())
    )
    return list(result.scalars().all())


async def broadcast_stage_event(
    event_type: EventType,
    run_id: str,
    stage_number: int,
    stage_name: str,
    **extra: Any,
) -> None:
    """Broadcast a pipeline stage event via WebSocket."""
    try:
        await event_manager.broadcast(
            Event(
                type=event_type,
                data={
                    "run_id": run_id,
                    "stage": stage_number,
                    "stage_name": stage_name,
                    **extra,
                },
            )
        )
    except Exception:
        pass
