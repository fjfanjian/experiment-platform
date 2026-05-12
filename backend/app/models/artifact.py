"""Artifact and log entry models."""

from datetime import datetime
from typing import Optional
from sqlalchemy import (
    BigInteger, DateTime, Enum, ForeignKey, Integer,
    String, Text, func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class Artifact(Base):
    __tablename__ = "artifacts"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    run_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("research_runs.run_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    file_path: Mapped[str] = mapped_column(String(1024), nullable=False)
    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    file_size: Mapped[int] = mapped_column(BigInteger, default=0)
    mime_type: Mapped[Optional[str]] = mapped_column(String(100))
    artifact_type: Mapped[str] = mapped_column(
        Enum("paper", "chart", "log", "latex", "bibtex", "checkpoint",
             "result", "config", "code", "other", name="artifact_type"),
        default="other",
        index=True,
    )
    stage_number: Mapped[Optional[int]] = mapped_column(Integer)
    queue_item_id: Mapped[Optional[int]] = mapped_column(
        BigInteger, ForeignKey("queue_items.id", ondelete="SET NULL"), index=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime, default=func.now(), nullable=False)


class LogEntry(Base):
    __tablename__ = "log_entries"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    run_id: Mapped[Optional[str]] = mapped_column(
        String(64), ForeignKey("research_runs.run_id", ondelete="SET NULL"), index=True
    )
    queue_item_id: Mapped[Optional[int]] = mapped_column(
        BigInteger, ForeignKey("queue_items.id", ondelete="SET NULL"), index=True
    )
    log_level: Mapped[str] = mapped_column(
        Enum("DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL", name="log_level"),
        default="INFO",
        index=True,
    )
    message: Mapped[str] = mapped_column(Text, nullable=False)
    source: Mapped[str] = mapped_column(String(100), default="system")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=func.now(), nullable=False, index=True
    )
