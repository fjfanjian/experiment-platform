"""Queue service layer — ported from experiment-queue db.py, using SQLAlchemy + MySQL."""

from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import select, func, delete, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.queue import QueueItem


async def add_item(
    db: AsyncSession,
    command: str,
    name: str = "",
    working_dir: str = ".",
    priority: int = 0,
    tags: Optional[dict] = None,
    metadata: Optional[dict] = None,
    queue_name: str = "default",
    conda_env: str = "",
) -> QueueItem:
    """Add an experiment to the queue. Returns the created item."""
    # Get max queue_order for the queue_name
    result = await db.execute(
        select(func.max(QueueItem.queue_order)).where(
            QueueItem.queue_name == queue_name
        )
    )
    max_order = result.scalar() or 0.0
    queue_order = max_order + 1.0

    item = QueueItem(
        command=command,
        name=name or None,
        queue_name=queue_name,
        working_dir=working_dir,
        priority=priority,
        tags=tags,
        metadata_json=metadata,
        conda_env=conda_env,
        queue_order=queue_order,
        created_by="web",
    )
    db.add(item)
    await db.flush()
    await db.refresh(item)
    return item


async def list_items(
    db: AsyncSession,
    status: Optional[str] = None,
    tags: Optional[str] = None,
    queue_name: Optional[str] = None,
    sort_by: Optional[str] = None,
    sort_order: str = "desc",
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[QueueItem], int]:
    """List queue items with optional filters and sorting."""
    query = select(QueueItem)
    count_query = select(func.count(QueueItem.id))

    if status:
        query = query.where(QueueItem.status == status)
        count_query = count_query.where(QueueItem.status == status)
    if queue_name:
        query = query.where(QueueItem.queue_name == queue_name)
        count_query = count_query.where(QueueItem.queue_name == queue_name)
    if tags:
        # JSON tags search
        query = query.where(QueueItem.tags.contains(tags))
        count_query = count_query.where(QueueItem.tags.contains(tags))

    total_result = await db.execute(count_query)
    total = total_result.scalar() or 0

    VALID_SORT = {
        "id": QueueItem.id,
        "created_at": QueueItem.created_at,
        "priority": QueueItem.priority,
        "status": QueueItem.status,
        "queue_order": QueueItem.queue_order,
    }
    if sort_by in VALID_SORT:
        col = VALID_SORT[sort_by]
        query = query.order_by(col.desc() if sort_order == "desc" else col.asc())
    else:
        query = query.order_by(QueueItem.queue_order.asc())

    query = query.offset(offset).limit(limit)

    result = await db.execute(query)
    items = list(result.scalars().all())
    return items, total


async def get_item(db: AsyncSession, item_id: int) -> Optional[QueueItem]:
    """Get a single queue item by ID."""
    result = await db.execute(select(QueueItem).where(QueueItem.id == item_id))
    return result.scalar_one_or_none()


async def update_item(db: AsyncSession, item_id: int, **kwargs) -> Optional[QueueItem]:
    """Update fields on a queue item. Returns the updated item."""
    item = await get_item(db, item_id)
    if item is None:
        return None

    for key, value in kwargs.items():
        if hasattr(item, key):
            setattr(item, key, value)

    await db.flush()
    await db.refresh(item)
    return item


async def delete_item(db: AsyncSession, item_id: int) -> bool:
    """Delete a queue item. Returns True if deleted."""
    item = await get_item(db, item_id)
    if item is None:
        return False
    await db.delete(item)
    await db.flush()
    return True


async def reorder_item(db: AsyncSession, item_id: int, new_position: int) -> Optional[QueueItem]:
    """Move an item to a new position (1-based) using float midpoint insertion."""
    item = await get_item(db, item_id)
    if item is None:
        return None

    # Get all items ordered in the same queue
    result = await db.execute(
        select(QueueItem)
        .where(QueueItem.queue_name == item.queue_name)
        .order_by(QueueItem.queue_order.asc())
    )
    ordered = list(result.scalars().all())

    if not ordered:
        return item

    if new_position < 1:
        new_position = 1
    if new_position > len(ordered):
        new_position = len(ordered)

    if new_position == 1:
        new_order = ordered[0].queue_order - 1.0
    elif new_position >= len(ordered):
        new_order = ordered[-1].queue_order + 1.0
    else:
        before = ordered[new_position - 1].queue_order
        after = ordered[new_position].queue_order
        new_order = (before + after) / 2.0

    item.queue_order = new_order
    await db.flush()
    await db.refresh(item)
    return item


async def get_next_pending(
    db: AsyncSession, queue_name: str = "default"
) -> Optional[QueueItem]:
    """Get the next pending item to run (highest priority, then oldest)."""
    result = await db.execute(
        select(QueueItem)
        .where(QueueItem.status == "pending", QueueItem.queue_name == queue_name)
        .order_by(QueueItem.priority.desc(), QueueItem.queue_order.asc())
        .limit(1)
    )
    return result.scalar_one_or_none()


async def get_running_item(
    db: AsyncSession, queue_name: str = "default"
) -> Optional[QueueItem]:
    """Get the currently running item, if any."""
    result = await db.execute(
        select(QueueItem)
        .where(QueueItem.status == "running", QueueItem.queue_name == queue_name)
        .limit(1)
    )
    return result.scalar_one_or_none()


async def count_by_status(
    db: AsyncSession, queue_name: str = "default"
) -> dict[str, int]:
    """Count items by status for a given queue."""
    result = await db.execute(
        select(QueueItem.status, func.count(QueueItem.id))
        .where(QueueItem.queue_name == queue_name)
        .group_by(QueueItem.status)
    )
    rows = result.all()

    statuses = ["pending", "running", "completed", "failed", "cancelled", "interrupted"]
    counts = {s: 0 for s in statuses}
    for status, count in rows:
        if status in counts:
            counts[status] = count
    return counts


async def clear_completed(db: AsyncSession, queue_name: str = "default") -> int:
    """Delete all terminal-state items. Returns count."""
    result = await db.execute(
        delete(QueueItem).where(
            QueueItem.queue_name == queue_name,
            QueueItem.status.in_(["completed", "failed", "cancelled", "interrupted"]),
        )
    )
    await db.flush()
    return result.rowcount


async def clear_all(db: AsyncSession, queue_name: str = "default") -> int:
    """Delete all items. Returns count."""
    result = await db.execute(
        delete(QueueItem).where(QueueItem.queue_name == queue_name)
    )
    await db.flush()
    return result.rowcount
