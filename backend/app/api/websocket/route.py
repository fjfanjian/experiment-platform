"""WebSocket endpoints for real-time events."""

import asyncio
import uuid
import logging

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from .manager import event_manager

logger = logging.getLogger(__name__)

router = APIRouter()


@router.websocket("/ws/events")
async def events_ws(websocket: WebSocket) -> None:
    """Real-time event stream for dashboard (pipeline + queue events)."""
    client_id = f"evt-{uuid.uuid4().hex[:8]}"
    await event_manager.connect(websocket, client_id)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        event_manager.disconnect(client_id)


@router.websocket("/ws/queue/logs/{item_id}")
async def queue_logs_ws(websocket: WebSocket, item_id: int) -> None:
    """Live log streaming for a queue item."""
    from pathlib import Path
    from app.database import async_session_factory
    from app.services.queue_service import get_item
    from app.config import settings

    await websocket.accept()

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
