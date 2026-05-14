"""Pydantic schemas for queue API requests and responses."""

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class QueueItemCreate(BaseModel):
    name: str = ""
    command: str
    working_dir: str = "."
    priority: int = 0
    tags: dict[str, str] = Field(default_factory=dict)
    metadata: dict = Field(default_factory=dict)
    queue_name: str = "default"
    conda_env: str = ""


class QueueItemUpdate(BaseModel):
    name: Optional[str] = None
    command: Optional[str] = None
    working_dir: Optional[str] = None
    priority: Optional[int] = None
    tags: Optional[dict[str, str]] = None
    metadata_json: Optional[dict] = None
    conda_env: Optional[str] = None


class QueueItemResponse(BaseModel):
    id: int
    queue_name: str
    name: Optional[str] = None
    command: str
    working_dir: Optional[str]
    status: str
    priority: int
    tags: Optional[dict]
    metadata_json: Optional[dict]
    queue_order: float
    conda_env: Optional[str]
    run_id: Optional[str]
    logs_path: Optional[str]
    pid: Optional[int]
    created_by: str
    started_at: Optional[datetime]
    completed_at: Optional[datetime]
    created_at: datetime

    model_config = {"from_attributes": True}


class QueueListResponse(BaseModel):
    items: list[QueueItemResponse]
    total: int


class QueueCounts(BaseModel):
    pending: int = 0
    running: int = 0
    completed: int = 0
    failed: int = 0
    cancelled: int = 0
    interrupted: int = 0


class QueueStatusResponse(BaseModel):
    engine_running: bool
    counts: QueueCounts
    running: Optional[QueueItemResponse] = None


class CancelRequest(BaseModel):
    force: bool = False


class RetryRequest(BaseModel):
    at_top: bool = False


class ReorderRequest(BaseModel):
    position: int


class DaemonStatusResponse(BaseModel):
    running: bool
    pid: Optional[int] = None


class LogResponse(BaseModel):
    lines: list[str]
