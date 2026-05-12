"""Queue subsystem adapter for the subsystem registry."""

from fastapi import FastAPI


class QueueSubsystem:
    name: str = "queue"
    version: str = "0.1.0"
    display_name: str = "Experiment Queue"

    def register_routes(self, app: FastAPI) -> None:
        from app.api.v1.queue import router as queue_router
        from app.api.v1.daemon import router as daemon_router

        app.include_router(queue_router)
        app.include_router(daemon_router)

    def health_check(self) -> dict:
        from app.engine.queue_engine import is_engine_running
        return {
            "name": self.name,
            "version": self.version,
            "status": "ok",
            "engine_running": is_engine_running(),
        }

    def get_dashboard_cards(self) -> list[dict]:
        return [
            {"type": "queue_stats", "title": "Queue Status"},
            {"type": "queue_table", "title": "Recent Queue Items"},
        ]
