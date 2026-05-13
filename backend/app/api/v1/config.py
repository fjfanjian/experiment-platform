"""Platform configuration API routes."""

import json
import os
from pathlib import Path
from typing import Any

from fastapi import APIRouter
import yaml
import httpx

from app.config import settings

router = APIRouter(prefix="/config", tags=["config"])

# ── helpers ──────────────────────────────────────────────────────


def _platform_config_dict() -> dict[str, Any]:
    from app.config import settings

    return {
        "app_name": settings.app_name,
        "app_version": settings.app_version,
        "debug": settings.debug,
        "db_host": settings.db_host,
        "db_port": settings.db_port,
        "db_user": settings.db_user,
        "db_name": settings.db_name,
        "server_host": settings.server_host,
        "server_port": settings.server_port,
        "cors_origins": settings.cors_origins,
        "data_dir": settings.data_dir,
        "logs_dir": settings.logs_dir,
        "artifacts_dir": settings.artifacts_dir,
        "poll_interval_seconds": settings.poll_interval_seconds,
        "max_log_lines_web": settings.max_log_lines_web,
        "expq_url": settings.expq_url,
        "arc_url": settings.arc_url,
        "github_token": "***" if settings.github_token else "",
    }


def _persist_to_dotenv(key: str, value: str) -> None:
    """Persist a key=value pair to the backend .env file."""
    env_path = Path(__file__).parent.parent.parent / ".env"
    if not env_path.exists():
        env_path.write_text(f"{key}={value}\n")
        return

    lines = env_path.read_text(encoding="utf-8").splitlines(keepends=True)
    key_prefix = f"{key}="
    found = False
    for i, line in enumerate(lines):
        if line.startswith(key_prefix):
            lines[i] = f"{key}={value}\n"
            found = True
            break
    if not found:
        lines.append(f"{key}={value}\n")
    env_path.write_text("".join(lines), encoding="utf-8")


@router.get("")
async def get_config() -> dict[str, Any]:
    from app.config import settings
    return {
        "server_host": settings.server_host,
        "server_port": settings.server_port,
        "poll_interval_seconds": settings.poll_interval_seconds,
        "max_log_lines_web": settings.max_log_lines_web,
        "data_dir": str(settings.data_path),
        "logs_dir": str(settings.logs_path),
        "artifacts_dir": str(settings.artifacts_path),
        "version": settings.app_version,
        "github_token": "***" if settings.github_token else "",
    }


@router.get("/fields")
async def get_config_fields() -> dict[str, Any]:
    """Return a lightweight field manifest for config UIs."""
    if settings.arc_url:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.get(settings.arc_url.rstrip("/") + "/api/config/fields")
                response.raise_for_status()
                return response.json()
        except Exception:
            pass

    return {
        "groups": [
            {"name": "platform", "label": "Platform"},
            {"name": "storage", "label": "Storage"},
            {"name": "services", "label": "External Services"},
        ],
        "fields": [
            {"key": "server_host", "type": "string", "group": "platform"},
            {"key": "server_port", "type": "number", "group": "platform"},
            {"key": "debug", "type": "boolean", "group": "platform"},
            {"key": "data_dir", "type": "string", "group": "storage"},
            {"key": "logs_dir", "type": "string", "group": "storage"},
            {"key": "artifacts_dir", "type": "string", "group": "storage"},
            {"key": "expq_url", "type": "string", "group": "services"},
            {"key": "arc_url", "type": "string", "group": "services"},
            {"key": "github_token", "type": "password", "group": "services",
             "label": "GITHUB_TOKEN", "placeholder": "用于 AutoResearchClaw 代码搜索"},
        ],
    }


@router.get("/full")
async def get_full_config() -> dict[str, Any]:
    """Return the full runtime config snapshot."""
    if settings.arc_url:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.get(settings.arc_url.rstrip("/") + "/api/config/full")
                response.raise_for_status()
                return response.json()
        except Exception:
            pass

    return {
        "config_path": "",
        "config": _platform_config_dict(),
    }


@router.put("")
async def update_config(data: dict[str, Any]) -> dict[str, Any]:
    # Simple config update (in-memory for now)
    updated: dict[str, Any] = {}
    from app.config import settings
    for key, value in data.items():
        if hasattr(settings, key):
            setattr(settings, key, value)
            updated[key] = value
    return {**updated, "message": "Config updated (runtime only, not persisted)"}


@router.post("/save")
async def save_config(data: dict[str, Any]) -> dict[str, Any]:
    """Persist config updates to a local YAML file when available, otherwise apply runtime changes."""
    if settings.arc_url:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.post(
                    settings.arc_url.rstrip("/") + "/api/config/save",
                    json={"updates": data},
                )
                response.raise_for_status()
                return response.json()
        except Exception:
            pass

    updated: dict[str, Any] = {}
    for key, value in data.items():
        if hasattr(settings, key):
            setattr(settings, key, value)
            updated[key] = value

    # Persist github_token to .env and sync to os.environ
    if "github_token" in data and data["github_token"]:
        _persist_to_dotenv("EXP_GITHUB_TOKEN", data["github_token"])
        _persist_to_dotenv("GITHUB_TOKEN", data["github_token"])
        os.environ["GITHUB_TOKEN"] = data["github_token"]

    config_path_str = getattr(settings, "config_path", None)
    if config_path_str:
        from pathlib import Path

        config_path = Path(config_path_str)
        try:
            current = yaml.safe_load(config_path.read_text(encoding="utf-8")) or {}
            if not isinstance(current, dict):
                current = {}
            current.update(updated)
            config_path.write_text(yaml.safe_dump(current, sort_keys=False, allow_unicode=True), encoding="utf-8")
        except Exception:
            pass

    return {"success": True, "message": "Config saved (runtime updated)", "config_path": config_path_str or ""}
