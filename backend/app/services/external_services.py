"""External service registry — pluggable connectors for independent services.

Adding a new service:
1. Define a subclass of ``ExternalService``.
2. Instantiate it and call ``registry.register(instance)``.
3. It will automatically appear in ``GET /api/v1/services``.
"""

from __future__ import annotations

import logging
import time
from abc import ABC, abstractmethod
from typing import Any

import httpx

logger = logging.getLogger(__name__)

# Default HTTP timeout (seconds) for health checks and summary calls
_TIMEOUT = 5.0


class ExternalService(ABC):
    """Abstract base class for an integrated external service."""

    # ── Subclasses must set these ─────────────────────────────────────────────
    name: str          # machine-readable identifier, e.g. "experiment-queue"
    display_name: str  # human label shown in UI
    description: str   # one-line description
    service_type: str  # e.g. "queue", "pipeline", "monitor", ...

    # URL is usually read from config at construction time
    url: str

    # API path that returns {"status": "ok", ...} (or similar)
    health_path: str = "/api/health"

    # ── Optional overrides ────────────────────────────────────────────────────

    async def get_health(self) -> dict[str, Any]:
        """Return health dict with at least {"reachable": bool, "status": str}."""
        try:
            async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
                r = await client.get(self.url.rstrip("/") + self.health_path)
                r.raise_for_status()
                data = r.json()
                data.setdefault("reachable", True)
                return data
        except Exception as exc:
            logger.debug("Health check failed for %s: %s", self.name, exc)
            return {"reachable": False, "status": "unreachable", "error": str(exc)}

    async def get_summary(self) -> dict[str, Any]:
        """Return a richer summary dict for the frontend card.

        Default implementation just calls get_health(). Services can override
        this to include queue depths, active runs, etc.
        """
        return await self.get_health()

    def to_dict(self) -> dict[str, Any]:
        """Static metadata (no network call)."""
        return {
            "name": self.name,
            "display_name": self.display_name,
            "description": self.description,
            "service_type": self.service_type,
            "url": self.url,
        }


# ── Registry ─────────────────────────────────────────────────────────────────


class ServiceRegistry:
    """Singleton registry holding all registered external services."""

    def __init__(self) -> None:
        self._services: dict[str, ExternalService] = {}
        self._cache: dict[str, tuple[float, dict]] = {}   # name → (ts, data)
        self._cache_ttl: float = 10.0  # seconds

    def register(self, svc: ExternalService) -> None:
        self._services[svc.name] = svc
        logger.info("Registered external service: %s @ %s", svc.name, svc.url)

    def unregister(self, name: str) -> None:
        self._services.pop(name, None)

    def list_services(self) -> list[ExternalService]:
        return list(self._services.values())

    def get(self, name: str) -> ExternalService | None:
        return self._services.get(name)

    async def health_all(self) -> list[dict[str, Any]]:
        """Return health of every registered service (with caching)."""
        results = []
        now = time.monotonic()
        for svc in self._services.values():
            ts, cached = self._cache.get(svc.name, (0.0, {}))
            if now - ts < self._cache_ttl and cached:
                results.append({**svc.to_dict(), **cached})
            else:
                data = await svc.get_health()
                self._cache[svc.name] = (now, data)
                results.append({**svc.to_dict(), **data})
        return results

    async def summary(self, name: str) -> dict[str, Any] | None:
        """Return richer summary for a single service (bypass cache)."""
        svc = self._services.get(name)
        if svc is None:
            return None
        data = await svc.get_summary()
        return {**svc.to_dict(), **data}


# Module-level singleton
registry = ServiceRegistry()


# ── Concrete service descriptors ──────────────────────────────────────────────


class ExperimentQueueService(ExternalService):
    """Connector for the standalone experiment-queue (expq) service."""

    name = "experiment-queue"
    display_name = "Experiment Queue"
    description = "独立实验队列管理服务（expq），通过 tmux 顺序执行深度学习任务"
    service_type = "queue"
    health_path = "/api/v1/status"

    def __init__(self, url: str) -> None:
        self.url = url

    async def get_health(self) -> dict[str, Any]:
        try:
            async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
                r = await client.get(self.url.rstrip("/") + self.health_path)
                r.raise_for_status()
                data = r.json()
                return {
                    "reachable": True,
                    "status": "ok",
                    "engine_running": data.get("engine_running", False),
                    "counts": data.get("counts", {}),
                    "running_item": data.get("running"),
                }
        except Exception as exc:
            logger.debug("expq health check failed: %s", exc)
            return {"reachable": False, "status": "unreachable", "error": str(exc)}

    async def get_summary(self) -> dict[str, Any]:
        health = await self.get_health()
        if not health.get("reachable"):
            return health
        # Additionally fetch queue list (first 10)
        try:
            async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
                r = await client.get(
                    self.url.rstrip("/") + "/api/v1/queue",
                    params={"limit": "10"},
                )
                r.raise_for_status()
                queue_data = r.json()
                health["recent_items"] = queue_data.get("items", [])
        except Exception:
            health["recent_items"] = []
        return health


class AutoResearchClawService(ExternalService):
    """Connector for the AutoResearchClaw web server."""

    name = "auto-research-claw"
    display_name = "AutoResearchClaw"
    description = "23 阶段自主学术研究管线，从主题到完整论文的全流程自动化"
    service_type = "pipeline"
    health_path = "/api/health"

    def __init__(self, url: str) -> None:
        self.url = url

    async def get_health(self) -> dict[str, Any]:
        try:
            async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
                r = await client.get(self.url.rstrip("/") + self.health_path)
                r.raise_for_status()
                data = r.json()
                return {
                    "reachable": True,
                    "status": data.get("status", "ok"),
                    "version": data.get("version"),
                    "active_connections": data.get("active_connections", 0),
                }
        except Exception as exc:
            logger.debug("ARC health check failed: %s", exc)
            return {"reachable": False, "status": "unreachable", "error": str(exc)}

    async def get_summary(self) -> dict[str, Any]:
        health = await self.get_health()
        if not health.get("reachable"):
            return health
        # Fetch pipeline/project overview
        try:
            async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
                r = await client.get(self.url.rstrip("/") + "/api/pipeline/status")
                r.raise_for_status()
                health["pipeline"] = r.json()
        except Exception:
            health["pipeline"] = None
        try:
            async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
                r = await client.get(self.url.rstrip("/") + "/api/projects")
                r.raise_for_status()
                health["projects"] = r.json()
        except Exception:
            health["projects"] = None
        return health


def setup_services(settings) -> None:
    """Called at application startup to register services from config."""
    if settings.expq_url:
        registry.register(ExperimentQueueService(url=settings.expq_url))
    if settings.arc_url:
        registry.register(AutoResearchClawService(url=settings.arc_url))
