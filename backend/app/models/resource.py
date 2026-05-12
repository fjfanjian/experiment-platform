"""Resource models: compute, tmux sessions, sandboxes."""

from datetime import datetime
from typing import Optional
from sqlalchemy import (
    BigInteger, DateTime, Double, Enum, ForeignKey, Integer,
    JSON, String, Text, func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class ComputeResource(Base):
    __tablename__ = "compute_resources"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    resource_type: Mapped[str] = mapped_column(
        Enum("gpu", "cpu", "remote_ssh", "colab", "docker", name="resource_type"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    hostname: Mapped[Optional[str]] = mapped_column(String(255))
    gpu_model: Mapped[Optional[str]] = mapped_column(String(100))
    gpu_count: Mapped[int] = mapped_column(Integer, default=0)
    gpu_memory_mb: Mapped[int] = mapped_column(Integer, default=0)
    cpu_cores: Mapped[int] = mapped_column(Integer, default=0)
    ram_gb: Mapped[float] = mapped_column(Double, default=0.0)
    status: Mapped[str] = mapped_column(
        Enum("available", "in_use", "offline", "reserved", name="compute_resource_status"),
        default="available",
        index=True,
    )
    metadata_json: Mapped[Optional[dict]] = mapped_column(JSON)
    last_heartbeat: Mapped[Optional[datetime]] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=func.now(), nullable=False)
    updated_at: Mapped[Optional[datetime]] = mapped_column(DateTime, onupdate=func.now())


class TmuxSession(Base):
    __tablename__ = "tmux_sessions"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    session_name: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    queue_item_id: Mapped[Optional[int]] = mapped_column(
        BigInteger, ForeignKey("queue_items.id", ondelete="SET NULL"), index=True
    )
    run_id: Mapped[Optional[str]] = mapped_column(
        String(64), ForeignKey("research_runs.run_id", ondelete="SET NULL"), index=True
    )
    status: Mapped[str] = mapped_column(
        Enum("active", "dead", "unknown", name="tmux_session_status"),
        default="active",
        index=True,
    )
    pid: Mapped[Optional[int]] = mapped_column(Integer)
    metadata_json: Mapped[Optional[dict]] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=func.now(), nullable=False)
    last_seen_at: Mapped[Optional[datetime]] = mapped_column(DateTime)


class Sandbox(Base):
    __tablename__ = "sandboxes"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    run_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("research_runs.run_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    stage_number: Mapped[int] = mapped_column(Integer, nullable=False)
    sandbox_type: Mapped[str] = mapped_column(
        Enum("local", "docker", "ssh", "colab", "agentic", name="sandbox_type"),
        nullable=False,
    )
    status: Mapped[str] = mapped_column(
        Enum("created", "running", "completed", "failed", "destroyed",
             name="sandbox_status"),
        default="created",
        index=True,
    )
    image_name: Mapped[Optional[str]] = mapped_column(String(255))
    container_id: Mapped[Optional[str]] = mapped_column(String(128))
    host_ssh: Mapped[Optional[str]] = mapped_column(String(255))
    resource_limits_json: Mapped[Optional[dict]] = mapped_column(JSON)
    exit_code: Mapped[Optional[int]] = mapped_column(Integer)
    error_message: Mapped[Optional[str]] = mapped_column(Text)

    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=func.now(), nullable=False)
