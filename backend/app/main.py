"""FastAPI application factory."""

import asyncio
import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.exceptions import HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.config import settings
from app.api.v1.router import router as v1_router

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup and shutdown lifecycle."""
    # Startup
    data_path = settings.data_path
    data_path.mkdir(parents=True, exist_ok=True)
    settings.logs_path.mkdir(parents=True, exist_ok=True)
    settings.artifacts_path.mkdir(parents=True, exist_ok=True)

    # Sync github_token to GITHUB_TOKEN env var for AutoResearchClaw
    if settings.github_token:
        os.environ["GITHUB_TOKEN"] = settings.github_token
        logger.info("GITHUB_TOKEN synced from config (%d chars)", len(settings.github_token))

    # Register external services from config
    from app.services.external_services import setup_services
    setup_services(settings)

    # Start WebSocket heartbeat
    from app.api.websocket.manager import event_manager
    heartbeat_task = asyncio.create_task(event_manager.heartbeat_loop(interval=15.0))

    yield

    # Shutdown
    heartbeat_task.cancel()
    from app.database import engine
    await engine.dispose()


def create_app() -> FastAPI:
    """Create and configure the FastAPI application."""
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        lifespan=lifespan,
    )

    # CORS
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Mount API router
    app.include_router(v1_router)

    # ── WebSocket endpoints ───────────────────────────────────

    from app.api.websocket.manager import event_manager
    from app.api.websocket.route import router as ws_router

    @app.websocket("/ws/events")
    async def events_ws(websocket: WebSocket):
        import uuid
        client_id = f"evt-{uuid.uuid4().hex[:8]}"
        await event_manager.connect(websocket, client_id)
        try:
            while True:
                await websocket.receive_text()
        except WebSocketDisconnect:
            event_manager.disconnect(client_id)

    @app.websocket("/ws/queue/logs/{item_id}")
    async def queue_logs_ws(websocket: WebSocket, item_id: int):
        await websocket.accept()
        from app.database import async_session_factory
        from app.services.queue_service import get_item

        async with async_session_factory() as db:
            item = await get_item(db, item_id)

        if not item or not item.logs_path:
            await websocket.send_text("No log available")
            await websocket.close()
            return

        log_path = settings.logs_path / item.logs_path
        if not log_path.exists():
            await websocket.send_text("Log file not found")
            await websocket.close()
            return

        last_pos = 0
        try:
            while True:
                if log_path.exists():
                    with open(log_path) as f:
                        f.seek(last_pos)
                        new_lines = f.readlines()
                        if new_lines:
                            for line in new_lines:
                                await websocket.send_text(line.rstrip("\n"))
                            last_pos = f.tell()
                await asyncio.sleep(1)
        except WebSocketDisconnect:
            pass

    # ── Static files (built React app - SPA) ──────────────────

    static_dir = Path(__file__).parent.parent.parent / "frontend" / "dist"
    if static_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(static_dir / "assets")), name="assets")

        @app.exception_handler(404)
        async def spa_fallback(_request: Request, _exc: HTTPException) -> JSONResponse | FileResponse:
            path = _request.url.path
            # API / WebSocket 404 → 返回 JSON，不拦截
            if path.startswith("/api/") or path.startswith("/ws/"):
                return JSONResponse({"detail": "Not Found"}, status_code=404)
            return FileResponse(static_dir / "index.html")

    return app


# Application instance for uvicorn
app = create_app()
