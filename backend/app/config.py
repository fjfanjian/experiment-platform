"""Application configuration via Pydantic Settings (env vars with defaults)."""

from pathlib import Path
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """Platform settings loaded from environment variables."""

    # Application
    app_name: str = "Experiment Platform"
    app_version: str = "0.1.0"
    debug: bool = False

    # Database (MySQL)
    db_host: str = "127.0.0.1"
    db_port: int = 3307
    db_user: str = "exp_platform"
    db_password: str = "exp_platform"
    db_name: str = "experiment_platform"
    db_pool_size: int = 10
    db_max_overflow: int = 20

    # Server
    server_host: str = "127.0.0.1"
    server_port: int = 18081
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Data directories
    data_dir: str = "~/.experiment-platform"
    logs_dir: str = "~/.experiment-platform/logs"
    artifacts_dir: str = "~/.experiment-platform/artifacts"

    # Engine
    poll_interval_seconds: int = 3
    max_log_lines_web: int = 5000

    # Auth (deferred - not implemented yet)
    auth_token: str = ""

    # External services (set empty string via env to disable)
    expq_url: str = "http://localhost:18082"  # experiment-queue web server
    arc_url: str = "http://localhost:18080"   # AutoResearchClaw web server

    # GitHub personal access token for AutoResearchClaw code search
    # This is stored as EXP_GITHUB_TOKEN in .env but also synced to GITHUB_TOKEN env var
    github_token: str = ""

    # AutoResearchClaw config path
    researchclaw_config_path: str = "/home/fj/AutoResearchClaw/config.yaml"

    @property
    def database_url(self) -> str:
        return (
            f"mysql+aiomysql://{self.db_user}:{self.db_password}"
            f"@{self.db_host}:{self.db_port}/{self.db_name}"
        )

    @property
    def database_url_sync(self) -> str:
        """Sync URL for Alembic migrations."""
        return (
            f"mysql+pymysql://{self.db_user}:{self.db_password}"
            f"@{self.db_host}:{self.db_port}/{self.db_name}"
        )

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def data_path(self) -> Path:
        return Path(self.data_dir).expanduser().resolve()

    @property
    def logs_path(self) -> Path:
        return Path(self.logs_dir).expanduser().resolve()

    @property
    def artifacts_path(self) -> Path:
        return Path(self.artifacts_dir).expanduser().resolve()

    model_config = {"env_prefix": "EXP_", "env_file": ".env", "extra": "ignore"}


settings = Settings()
