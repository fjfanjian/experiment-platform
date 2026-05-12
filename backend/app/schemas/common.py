"""Shared Pydantic schemas for pagination, errors, etc."""

from datetime import datetime
from typing import Any, Generic, TypeVar
from pydantic import BaseModel, Field

T = TypeVar("T")


class ErrorResponse(BaseModel):
    message: str
    detail: str | None = None


class PaginationParams(BaseModel):
    limit: int = Field(default=50, ge=1, le=500)
    offset: int = Field(default=0, ge=0)


class PaginatedResponse(BaseModel, Generic[T]):
    items: list[T]
    total: int
    limit: int
    offset: int


class HealthResponse(BaseModel):
    status: str
    db: str
    version: str


class AuditEvent(BaseModel):
    id: int
    action: str
    entity_type: str | None
    entity_id: str | None
    user_agent: str
    created_at: datetime

    model_config = {"from_attributes": True}
