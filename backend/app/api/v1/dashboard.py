"""Dashboard API — aggregated overview stats for the frontend."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter

from app.database import async_session_factory

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/stats", summary="Aggregated dashboard statistics")
async def dashboard_stats() -> dict[str, Any]:
    """Return queue + pipeline + resource counts for the overview cards."""
    from collections import Counter

    from sqlalchemy import select, func

    from app.models.queue import QueueItem

    async with async_session_factory() as db:
        # Queue status counts
        queue_counts: dict[str, int] = {"pending": 0, "running": 0, "completed": 0, "failed": 0, "cancelled": 0}

        rows = await db.execute(
            select(QueueItem.status, func.count(QueueItem.id)).group_by(QueueItem.status)
        )
        for status, count in rows:
            queue_counts[status] = count

    return {
        "queue": queue_counts,
    }
