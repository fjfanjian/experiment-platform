"""Unified experiment view model."""

from datetime import datetime
from typing import Optional
from sqlalchemy import BigInteger, DateTime, Enum, JSON, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class ExperimentResult(Base):
    """Unified experiment view combining queue items and pipeline stages."""

    __tablename__ = "experiment_results"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    source_type: Mapped[str] = mapped_column(
        Enum("queue", "pipeline", name="experiment_source_type"),
        nullable=False,
        index=True,
    )
    source_id: Mapped[str] = mapped_column(String(128), nullable=False)
    name: Mapped[str] = mapped_column(String(512), nullable=False)
    status: Mapped[str] = mapped_column(
        Enum("pending", "running", "completed", "failed", "cancelled",
             name="experiment_status"),
        default="pending",
        index=True,
    )

    metrics_json: Mapped[Optional[dict]] = mapped_column(JSON)
    tags: Mapped[Optional[dict]] = mapped_column(JSON)

    logs_path: Mapped[Optional[str]] = mapped_column(String(1024))
    artifacts_path: Mapped[Optional[str]] = mapped_column(String(1024))

    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=func.now(), nullable=False)
