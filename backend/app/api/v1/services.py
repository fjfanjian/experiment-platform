"""Services API — exposes registered external services to the frontend."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException

from app.services.external_services import registry

router = APIRouter(prefix="/services", tags=["services"])


@router.get("", summary="List all registered external services with health status")
async def list_services() -> dict[str, Any]:
    """Return metadata + live health for every registered service."""
    services = await registry.health_all()
    return {"services": services, "total": len(services)}


@router.get("/{name}", summary="Get detailed summary for one service")
async def get_service(name: str) -> dict[str, Any]:
    """Return richer summary (may include queue items, active runs, etc.)."""
    data = await registry.summary(name)
    if data is None:
        raise HTTPException(status_code=404, detail=f"Service '{name}' not registered")
    return data


@router.get("/{name}/proxy/{path:path}", summary="Transparent proxy to service endpoint")
async def proxy_service(name: str, path: str) -> Any:
    """Proxy a GET request to an external service endpoint.

    Only GET proxying is supported to keep the surface minimal.
    The caller must ensure the target path is safe.
    """
    import httpx

    svc = registry.get(name)
    if svc is None:
        raise HTTPException(status_code=404, detail=f"Service '{name}' not registered")

    target = f"{svc.url.rstrip('/')}/{path.lstrip('/')}"
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.get(target)
            r.raise_for_status()
            return r.json()
    except httpx.HTTPStatusError as exc:
        raise HTTPException(status_code=exc.response.status_code, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Upstream error: {exc}") from exc
