"""Adapters for forwarding queue and daemon operations to the standalone expq service."""

from __future__ import annotations

import html
import json
import re
from typing import Any

import httpx
from fastapi import HTTPException

from app.config import settings

_TIMEOUT = 10.0


def expq_enabled() -> bool:
    return bool(settings.expq_url.strip())


async def expq_request(
    method: str,
    path: str,
    *,
    params: dict[str, Any] | None = None,
    json_body: dict[str, Any] | None = None,
    expect_json: bool = True,
) -> Any:
    if not expq_enabled():
        raise HTTPException(status_code=503, detail="Experiment Queue service is not configured")

    target = settings.expq_url.rstrip("/") + path

    try:
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            response = await client.request(method, target, params=params, json=json_body)
            response.raise_for_status()
    except httpx.HTTPStatusError as exc:
        detail = exc.response.text.strip() or f"expq upstream returned HTTP {exc.response.status_code}"
        raise HTTPException(status_code=exc.response.status_code, detail=detail) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"expq upstream error: {exc}") from exc

    if expect_json:
        return response.json()
    return response.text


def normalize_expq_item(item: dict[str, Any] | None) -> dict[str, Any] | None:
    if item is None:
        return None

    tags = item.get("tags")
    if isinstance(tags, str):
        tags = {} if not tags else {"raw": tags}
    elif tags is None:
        tags = {}

    metadata = item.get("metadata_json")
    if isinstance(metadata, str):
        try:
            metadata = json.loads(metadata) if metadata else {}
        except json.JSONDecodeError:
            metadata = {"raw": metadata}
    elif metadata is None:
        metadata = {}

    return {
        "id": item["id"],
        "queue_name": item.get("queue_name") or "default",
        "name": item.get("name"),
        "command": item.get("command", ""),
        "working_dir": item.get("working_dir"),
        "status": item.get("status", "unknown"),
        "priority": item.get("priority", 0),
        "tags": tags,
        "metadata_json": metadata,
        "queue_order": float(item.get("queue_order", 0.0)),
        "conda_env": item.get("conda_env") or "",
        "run_id": item.get("run_id"),
        "logs_path": item.get("log_file") or item.get("logs_path"),
        "pid": item.get("pid"),
        "created_by": item.get("created_by") or "expq",
        "started_at": item.get("started_at"),
        "completed_at": item.get("finished_at") or item.get("completed_at"),
        "created_at": item.get("created_at"),
    }


def normalize_expq_items(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [normalized for item in items if (normalized := normalize_expq_item(item)) is not None]


def normalize_expq_list(data: dict[str, Any]) -> dict[str, Any]:
    items = normalize_expq_items(data.get("items", []))
    return {"items": items, "total": len(items)}


def parse_expq_log_lines(text: str) -> list[str]:
    stripped = re.sub(r"</?pre[^>]*>", "", text, flags=re.IGNORECASE).strip()
    if not stripped:
        return []
    return html.unescape(stripped).splitlines()