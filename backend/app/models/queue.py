"""Queue models ported from experiment-queue SQLite schema."""

from datetime import datetime
from typing import Optional
from sqlalchemy import (
    BigInteger, DateTime, Double, Enum, ForeignKey, Integer,
    JSON, String, Text, func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class QueueItem(Base):
    __tablename__ = "queue_items"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    queue_name: Mapped[str] = mapped_column(String(100), default="default", index=True)
    name: Mapped[Optional[str]] = mapped_column(String(512))
    command: Mapped[str] = mapped_column(Text, nullable=False)
    working_dir: Mapped[Optional[str]] = mapped_column(String(1024))
    status: Mapped[str] = mapped_column(
        Enum("pending", "running", "completed", "failed", "cancelled", "interrupted",
             name="queue_item_status"),
        default="pending",
        index=True,
    )
    priority: Mapped[int] = mapped_column(Integer, default=0)

    # JSON fields
    tags: Mapped[Optional[dict]] = mapped_column(JSON)
    metadata_json: Mapped[Optional[dict]] = mapped_column(JSON)

    # Float ordering (from EQ)
    queue_order: Mapped[float] = mapped_column(Double, default=0.0)

    conda_env: Mapped[Optional[str]] = mapped_column(String(255))
    run_id: Mapped[Optional[str]] = mapped_column(
        String(64), ForeignKey("research_runs.run_id", ondelete="SET NULL"), index=True
    )
    logs_path: Mapped[Optional[str]] = mapped_column(String(1024))
    pid: Mapped[Optional[int]] = mapped_column(Integer)
    created_by: Mapped[str] = mapped_column(String(100), default="system")

    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=func.now(), nullable=False)
