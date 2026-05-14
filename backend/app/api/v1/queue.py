"""Queue API routes — ported from experiment-queue routes.py."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.services import queue_service
from app.services.expq_proxy import (
    expq_enabled,
    expq_request,
    normalize_expq_item,
    normalize_expq_list,
    parse_expq_log_lines,
)
from app.schemas.queue import (
    QueueItemCreate, QueueItemUpdate, QueueItemResponse,
    QueueListResponse, QueueCounts, QueueStatusResponse,
    CancelRequest, RetryRequest, ReorderRequest,
    LogResponse,
)

router = APIRouter(prefix="/queue", tags=["queue"])


@router.get("", response_model=QueueListResponse)
async def list_queue(
    status: str = None,
    tag: str = None,
    queue_name: str = None,
    sort_by: str = None,
    sort_order: str = "desc",
    limit: int = 50,
    offset: int = 0,
    db: AsyncSession = Depends(get_db),
):
    if expq_enabled():
        # Fetch a large batch from upstream and sort/paginate locally
        # because the standalone expq service does not support sort params.
        params = {
            key: value
            for key, value in {
                "status": status,
                "tag": tag,
                "limit": 10000,
            }.items()
            if value is not None
        }
        data = await expq_request("GET", "/api/v1/queue", params=params)
        normalized = normalize_expq_list(data)
        items = normalized["items"]

        VALID_SORT = {
            "id": lambda x: x.get("id", 0),
            "created_at": lambda x: x.get("created_at") or "",
            "priority": lambda x: x.get("priority", 0),
            "status": lambda x: x.get("status", ""),
            "queue_order": lambda x: float(x.get("queue_order", 0)),
        }
        if sort_by in VALID_SORT:
            reverse = sort_order == "desc"
            items = sorted(items, key=VALID_SORT[sort_by], reverse=reverse)

        total = len(items)
        items = items[offset : offset + limit]

        return QueueListResponse(
            items=[QueueItemResponse.model_validate(i) for i in items],
            total=total,
        )

    items, total = await queue_service.list_items(
        db, status=status, tags=tag, queue_name=queue_name,
        sort_by=sort_by, sort_order=sort_order,
        limit=limit, offset=offset,
    )
    return QueueListResponse(
        items=[QueueItemResponse.model_validate(i) for i in items],
        total=total,
    )


@router.get("/counts", response_model=QueueCounts)
async def queue_counts(
    queue_name: str = "default",
    db: AsyncSession = Depends(get_db),
):
    if expq_enabled():
        data = await expq_request("GET", "/api/v1/queue", params={"limit": 1000})
        normalized = normalize_expq_list(data)
        statuses = ["pending", "running", "completed", "failed", "cancelled", "interrupted"]
        counts = {s: 0 for s in statuses}
        for item in normalized["items"]:
            s = item.get("status", "")
            if s in counts:
                counts[s] += 1
        return QueueCounts(**counts)

    counts = await queue_service.count_by_status(db, queue_name=queue_name)
    return QueueCounts(**counts)


@router.post("", response_model=dict)
async def add_queue_item(
    data: QueueItemCreate,
    db: AsyncSession = Depends(get_db),
):
    if expq_enabled():
        body = data.model_dump()
        # expq expects tags as a comma-separated "key=value" string, not a dict
        if isinstance(body.get("tags"), dict):
            body["tags"] = ",".join(f"{k}={v}" for k, v in body["tags"].items())
        upstream = await expq_request("POST", "/api/v1/queue", json_body=body)
        return {"item": normalize_expq_item(upstream.get("item"))}

    item = await queue_service.add_item(
        db,
        command=data.command,
        name=data.name,
        working_dir=data.working_dir,
        priority=data.priority,
        tags=data.tags,
        metadata=data.metadata,
        queue_name=data.queue_name,
        conda_env=data.conda_env,
    )
    return {"item": QueueItemResponse.model_validate(item).model_dump()}


@router.get("/{item_id}")
async def get_queue_item(item_id: int, db: AsyncSession = Depends(get_db)):
    if expq_enabled():
        upstream = await expq_request("GET", f"/api/v1/queue/{item_id}")
        return {"item": normalize_expq_item(upstream.get("item"))}

    item = await queue_service.get_item(db, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Queue item not found")
    return {"item": QueueItemResponse.model_validate(item).model_dump()}


@router.delete("/{item_id}")
async def delete_queue_item(item_id: int, db: AsyncSession = Depends(get_db)):
    if expq_enabled():
        return await expq_request("DELETE", f"/api/v1/queue/{item_id}")

    item = await queue_service.get_item(db, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Queue item not found")
    if item.status == "running":
        raise HTTPException(status_code=400, detail="Cannot remove running experiment")
    await queue_service.delete_item(db, item_id)
    return {"ok": True}


@router.post("/{item_id}/cancel")
async def cancel_queue_item(
    item_id: int,
    data: CancelRequest = CancelRequest(),
    db: AsyncSession = Depends(get_db),
):
    if expq_enabled():
        return await expq_request(
            "POST",
            f"/api/v1/queue/{item_id}/cancel",
            params={"force": data.force},
        )

    item = await queue_service.get_item(db, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Queue item not found")

    if item.status == "pending":
        await queue_service.update_item(db, item_id, status="cancelled")
    elif item.status == "running" and data.force:
        from app.engine.tmux_manager import kill_session
        if item.metadata_json and item.metadata_json.get("tmux_session"):
            kill_session(item.metadata_json["tmux_session"])
        await queue_service.update_item(db, item_id, status="cancelled")
    else:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot cancel item with status={item.status}"
        )
    return {"ok": True}


@router.post("/{item_id}/retry")
async def retry_queue_item(
    item_id: int,
    data: RetryRequest = RetryRequest(),
    db: AsyncSession = Depends(get_db),
):
    if expq_enabled():
        upstream = await expq_request(
            "POST",
            f"/api/v1/queue/{item_id}/retry",
            params={"at_top": data.at_top},
        )
        return {"item": normalize_expq_item(upstream.get("item"))}

    item = await queue_service.get_item(db, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Queue item not found")

    if item.status not in ("failed", "cancelled", "interrupted", "completed"):
        raise HTTPException(
            status_code=400,
            detail=f"Cannot retry item with status={item.status}"
        )

    new_item = await queue_service.add_item(
        db,
        command=item.command,
        name=f"{(item.name or item.command)[:50]} (retry)",
        working_dir=item.working_dir or ".",
        priority=item.priority,
        tags=item.tags,
        metadata=item.metadata_json,
        conda_env=item.conda_env or "",
    )
    if data.at_top:
        await queue_service.reorder_item(db, new_item.id, 1)

    return {"item": QueueItemResponse.model_validate(new_item).model_dump()}


@router.put("/{item_id}/reorder")
async def reorder_queue_item(
    item_id: int,
    data: ReorderRequest,
    db: AsyncSession = Depends(get_db),
):
    if expq_enabled():
        upstream = await expq_request(
            "PUT",
            f"/api/v1/queue/{item_id}/reorder",
            json_body=data.model_dump(),
        )
        return {"item": normalize_expq_item(upstream.get("item"))}

    item = await queue_service.reorder_item(db, item_id, data.position)
    if item is None:
        raise HTTPException(status_code=404, detail="Queue item not found")
    return {"item": QueueItemResponse.model_validate(item).model_dump()}


@router.get("/{item_id}/log")
async def get_queue_log(
    item_id: int,
    tail: int = 200,
    db: AsyncSession = Depends(get_db),
):
    """Get log output for a queue item."""
    if expq_enabled():
        log_text = await expq_request(
            "GET",
            f"/api/v1/queue/{item_id}/log",
            params={"tail": tail},
            expect_json=False,
        )
        return LogResponse(lines=parse_expq_log_lines(log_text))

    item = await queue_service.get_item(db, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Queue item not found")

    if not item.logs_path:
        return LogResponse(lines=["No log available"])

    from app.config import settings
    log_path = settings.logs_path / item.logs_path
    if not log_path.exists():
        return LogResponse(lines=["Log file not found"])

    with open(log_path) as f:
        lines = f.readlines()
        log_lines = [l.rstrip("\n") for l in lines[-tail:]]

    return LogResponse(lines=log_lines)
