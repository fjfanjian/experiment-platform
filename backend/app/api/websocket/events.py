"""WebSocket event type definitions — extended from AutoResearchClaw."""

from dataclasses import dataclass, field, asdict
from enum import Enum
from typing import Any
import json
import time


class EventType(str, Enum):
    # Connection
    CONNECTED = "connected"
    HEARTBEAT = "heartbeat"
    ERROR = "error"

    # Pipeline (from ARC)
    PIPELINE_STARTED = "pipeline_started"
    PIPELINE_COMPLETED = "pipeline_completed"
    STAGE_START = "stage_start"
    STAGE_COMPLETE = "stage_complete"
    STAGE_FAIL = "stage_fail"
    METRIC_UPDATE = "metric_update"
    LOG_LINE = "log_line"
    PAPER_READY = "paper_ready"

    # Queue (new)
    QUEUE_ITEM_ADDED = "queue_item_added"
    QUEUE_ITEM_STARTED = "queue_item_started"
    QUEUE_ITEM_COMPLETED = "queue_item_completed"
    QUEUE_ITEM_FAILED = "queue_item_failed"
    QUEUE_ITEM_CANCELLED = "queue_item_cancelled"
    QUEUE_LOG_LINE = "queue_log_line"
    DAEMON_STATUS_CHANGED = "daemon_status_changed"

    # System
    RUN_DISCOVERED = "run_discovered"
    RUN_STATUS_CHANGED = "run_status_changed"
    RESOURCE_CHANGED = "resource_changed"


@dataclass
class Event:
    type: EventType
    data: dict[str, Any] = field(default_factory=dict)
    timestamp: float = field(default_factory=time.time)

    def to_json(self) -> str:
        return json.dumps({
            "type": self.type.value,
            "data": self.data,
            "timestamp": self.timestamp,
        })

    @classmethod
    def from_json(cls, raw: str) -> "Event":
        obj = json.loads(raw)
        return cls(
            type=EventType(obj["type"]),
            data=obj.get("data", {}),
            timestamp=obj.get("timestamp", time.time()),
        )
