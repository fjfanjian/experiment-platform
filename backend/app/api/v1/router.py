"""API v1 aggregate router - mounts all v1 sub-routers."""

from fastapi import APIRouter

router = APIRouter(prefix="/api/v1")

# Phase 1: Queue subsystem routes
from app.api.v1.queue import router as queue_router
from app.api.v1.daemon import router as daemon_router

router.include_router(queue_router)
router.include_router(daemon_router)

# Phase 2: Pipeline + Runs + Config
from app.api.v1.pipeline import router as pipeline_router
from app.api.v1.runs import router as runs_router
from app.api.v1.config import router as config_router

router.include_router(pipeline_router)
router.include_router(runs_router)
router.include_router(config_router)

# Services (external service registry)
from app.api.v1.services import router as services_router

router.include_router(services_router)


@router.get("/doctor", tags=["pipeline"])
async def doctor():
    from app.api.v1.pipeline import doctor_check

    return await doctor_check()

# Dashboard
from app.api.v1.dashboard import router as dashboard_router

router.include_router(dashboard_router)

# Phase 3 will add: experiment, resource


@router.get("/health", tags=["system"])
async def health():
    """Health check endpoint."""
    from app.config import settings

    try:
        from sqlalchemy import text
        from app.database import engine

        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        db_status = "connected"
    except Exception:
        db_status = "disconnected"

    return {
        "status": "ok" if db_status == "connected" else "degraded",
        "db": db_status,
        "version": settings.app_version,
    }
