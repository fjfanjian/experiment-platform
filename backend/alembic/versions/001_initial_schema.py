"""Initial database schema - all platform tables.

Revision ID: 001
Revises: None
Create Date: 2026-05-09
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Queue Items
    op.create_table(
        "queue_items",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("queue_name", sa.String(100), nullable=False, server_default="default"),
        sa.Column("command", sa.Text(), nullable=False),
        sa.Column("working_dir", sa.String(1024), nullable=True),
        sa.Column(
            "status",
            sa.Enum("pending", "running", "completed", "failed", "cancelled", "interrupted",
                    name="queue_item_status"),
            nullable=False,
            server_default="pending",
        ),
        sa.Column("priority", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("tags", sa.JSON(), nullable=True),
        sa.Column("metadata_json", sa.JSON(), nullable=True),
        sa.Column("queue_order", sa.Double(), nullable=False, server_default="0"),
        sa.Column("conda_env", sa.String(255), nullable=True),
        sa.Column("run_id", sa.String(64), nullable=True),
        sa.Column("logs_path", sa.String(1024), nullable=True),
        sa.Column("pid", sa.Integer(), nullable=True),
        sa.Column("created_by", sa.String(100), nullable=False, server_default="system"),
        sa.Column("started_at", sa.DateTime(), nullable=True),
        sa.Column("completed_at", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("idx_queue_status", "queue_items", ["status"])
    op.create_index("idx_queue_run_id", "queue_items", ["run_id"])

    # Research Runs
    op.create_table(
        "research_runs",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("run_id", sa.String(64), nullable=False),
        sa.Column("topic", sa.Text(), nullable=False),
        sa.Column(
            "status",
            sa.Enum("created", "running", "paused", "completed", "failed", "cancelled",
                    name="run_status"),
            nullable=False,
            server_default="created",
        ),
        sa.Column("current_stage", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("total_stages", sa.Integer(), nullable=False, server_default="23"),
        sa.Column("checkpoint_json", sa.JSON(), nullable=True),
        sa.Column("config_yaml", sa.Text(), nullable=True),
        sa.Column("artifacts_path", sa.String(1024), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("started_at", sa.DateTime(), nullable=True),
        sa.Column("completed_at", sa.DateTime(), nullable=True),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("run_id"),
    )
    op.create_index("idx_run_status", "research_runs", ["status"])
    op.create_index("idx_run_id", "research_runs", ["run_id"])

    # Pipeline Stages
    op.create_table(
        "pipeline_stages",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("run_id", sa.String(64), nullable=False),
        sa.Column("stage_number", sa.Integer(), nullable=False),
        sa.Column("stage_name", sa.String(100), nullable=False),
        sa.Column(
            "status",
            sa.Enum("pending", "running", "completed", "failed", "skipped", name="stage_status"),
            nullable=False,
            server_default="pending",
        ),
        sa.Column("result_json", sa.JSON(), nullable=True),
        sa.Column("log_path", sa.String(1024), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("started_at", sa.DateTime(), nullable=True),
        sa.Column("completed_at", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["run_id"], ["research_runs.run_id"], ondelete="CASCADE"),
    )
    op.create_index("idx_stage_run", "pipeline_stages", ["run_id", "stage_number"])
    op.create_index("idx_stage_status", "pipeline_stages", ["status"])

    # Experiment Results (unified)
    op.create_table(
        "experiment_results",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column(
            "source_type",
            sa.Enum("queue", "pipeline", name="experiment_source_type"),
            nullable=False,
        ),
        sa.Column("source_id", sa.String(128), nullable=False),
        sa.Column("name", sa.String(512), nullable=False),
        sa.Column(
            "status",
            sa.Enum("pending", "running", "completed", "failed", "cancelled",
                    name="experiment_status"),
            nullable=False,
            server_default="pending",
        ),
        sa.Column("metrics_json", sa.JSON(), nullable=True),
        sa.Column("tags", sa.JSON(), nullable=True),
        sa.Column("logs_path", sa.String(1024), nullable=True),
        sa.Column("artifacts_path", sa.String(1024), nullable=True),
        sa.Column("started_at", sa.DateTime(), nullable=True),
        sa.Column("completed_at", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("idx_experiment_source", "experiment_results", ["source_type", "source_id"])
    op.create_index("idx_experiment_status", "experiment_results", ["status"])

    # Compute Resources
    op.create_table(
        "compute_resources",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column(
            "resource_type",
            sa.Enum("gpu", "cpu", "remote_ssh", "colab", "docker", name="resource_type"),
            nullable=False,
        ),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("hostname", sa.String(255), nullable=True),
        sa.Column("gpu_model", sa.String(100), nullable=True),
        sa.Column("gpu_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("gpu_memory_mb", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("cpu_cores", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("ram_gb", sa.Double(), nullable=False, server_default="0"),
        sa.Column(
            "status",
            sa.Enum("available", "in_use", "offline", "reserved", name="compute_resource_status"),
            nullable=False,
            server_default="available",
        ),
        sa.Column("metadata_json", sa.JSON(), nullable=True),
        sa.Column("last_heartbeat", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=True, onupdate=sa.func.now()),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("idx_resource_type", "compute_resources", ["resource_type"])
    op.create_index("idx_resource_status", "compute_resources", ["status"])

    # Tmux Sessions
    op.create_table(
        "tmux_sessions",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("session_name", sa.String(100), nullable=False),
        sa.Column("queue_item_id", sa.BigInteger(), nullable=True),
        sa.Column("run_id", sa.String(64), nullable=True),
        sa.Column(
            "status",
            sa.Enum("active", "dead", "unknown", name="tmux_session_status"),
            nullable=False,
            server_default="active",
        ),
        sa.Column("pid", sa.Integer(), nullable=True),
        sa.Column("metadata_json", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("last_seen_at", sa.DateTime(), nullable=True),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("session_name"),
        sa.ForeignKeyConstraint(["queue_item_id"], ["queue_items.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["run_id"], ["research_runs.run_id"], ondelete="SET NULL"),
    )
    op.create_index("idx_tmux_status", "tmux_sessions", ["status"])

    # Sandboxes
    op.create_table(
        "sandboxes",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("run_id", sa.String(64), nullable=False),
        sa.Column("stage_number", sa.Integer(), nullable=False),
        sa.Column(
            "sandbox_type",
            sa.Enum("local", "docker", "ssh", "colab", "agentic", name="sandbox_type"),
            nullable=False,
        ),
        sa.Column(
            "status",
            sa.Enum("created", "running", "completed", "failed", "destroyed",
                    name="sandbox_status"),
            nullable=False,
            server_default="created",
        ),
        sa.Column("image_name", sa.String(255), nullable=True),
        sa.Column("container_id", sa.String(128), nullable=True),
        sa.Column("host_ssh", sa.String(255), nullable=True),
        sa.Column("resource_limits_json", sa.JSON(), nullable=True),
        sa.Column("exit_code", sa.Integer(), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("started_at", sa.DateTime(), nullable=True),
        sa.Column("completed_at", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["run_id"], ["research_runs.run_id"], ondelete="CASCADE"),
    )
    op.create_index("idx_sandbox_run", "sandboxes", ["run_id", "stage_number"])
    op.create_index("idx_sandbox_status", "sandboxes", ["status"])

    # Artifacts
    op.create_table(
        "artifacts",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("run_id", sa.String(64), nullable=False),
        sa.Column("file_path", sa.String(1024), nullable=False),
        sa.Column("file_name", sa.String(255), nullable=False),
        sa.Column("file_size", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("mime_type", sa.String(100), nullable=True),
        sa.Column(
            "artifact_type",
            sa.Enum("paper", "chart", "log", "latex", "bibtex", "checkpoint",
                    "result", "config", "code", "other", name="artifact_type"),
            nullable=False,
            server_default="other",
        ),
        sa.Column("stage_number", sa.Integer(), nullable=True),
        sa.Column("queue_item_id", sa.BigInteger(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["run_id"], ["research_runs.run_id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["queue_item_id"], ["queue_items.id"], ondelete="SET NULL"),
    )
    op.create_index("idx_artifact_run", "artifacts", ["run_id", "artifact_type"])
    op.create_index("idx_artifact_type", "artifacts", ["artifact_type"])
    op.create_index("idx_artifact_queue", "artifacts", ["queue_item_id"])

    # Log Entries
    op.create_table(
        "log_entries",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("run_id", sa.String(64), nullable=True),
        sa.Column("queue_item_id", sa.BigInteger(), nullable=True),
        sa.Column(
            "log_level",
            sa.Enum("DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL", name="log_level"),
            nullable=False,
            server_default="INFO",
        ),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("source", sa.String(100), nullable=False, server_default="system"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["run_id"], ["research_runs.run_id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["queue_item_id"], ["queue_items.id"], ondelete="SET NULL"),
    )
    op.create_index("idx_log_run", "log_entries", ["run_id", "created_at"])
    op.create_index("idx_log_queue", "log_entries", ["queue_item_id", "created_at"])
    op.create_index("idx_log_level", "log_entries", ["log_level", "created_at"])

    # Platform Config
    op.create_table(
        "platform_config",
        sa.Column("config_key", sa.String(255), nullable=False),
        sa.Column("config_value", sa.Text(), nullable=False),
        sa.Column(
            "config_type",
            sa.Enum("string", "int", "float", "bool", "json", name="config_type"),
            nullable=False,
            server_default="string",
        ),
        sa.Column("description", sa.String(512), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=True, onupdate=sa.func.now()),
        sa.PrimaryKeyConstraint("config_key"),
    )

    # Audit Log
    op.create_table(
        "audit_log",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("action", sa.String(100), nullable=False),
        sa.Column("entity_type", sa.String(50), nullable=True),
        sa.Column("entity_id", sa.String(128), nullable=True),
        sa.Column("details_json", sa.JSON(), nullable=True),
        sa.Column("user_agent", sa.String(100), nullable=False, server_default="system"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("idx_audit_action", "audit_log", ["action", "created_at"])
    op.create_index("idx_audit_entity", "audit_log", ["entity_type", "entity_id"])

    # Subsystem Registry
    op.create_table(
        "subsystem_registry",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("subsystem_name", sa.String(100), nullable=False),
        sa.Column("display_name", sa.String(255), nullable=False),
        sa.Column("version", sa.String(20), nullable=False),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default="1"),
        sa.Column("config_json", sa.JSON(), nullable=True),
        sa.Column(
            "health_status",
            sa.Enum("ok", "degraded", "down", name="health_status"),
            nullable=False,
            server_default="ok",
        ),
        sa.Column("last_heartbeat", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=True, onupdate=sa.func.now()),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("subsystem_name"),
    )


def downgrade() -> None:
    op.drop_table("subsystem_registry")
    op.drop_table("audit_log")
    op.drop_table("platform_config")
    op.drop_table("log_entries")
    op.drop_table("artifacts")
    op.drop_table("sandboxes")
    op.drop_table("tmux_sessions")
    op.drop_table("compute_resources")
    op.drop_table("experiment_results")
    op.drop_table("pipeline_stages")
    op.drop_table("research_runs")
    op.drop_table("queue_items")

    # Drop enums
    op.execute("DROP TYPE IF EXISTS health_status")
    op.execute("DROP TYPE IF EXISTS config_type")
    op.execute("DROP TYPE IF EXISTS log_level")
    op.execute("DROP TYPE IF EXISTS artifact_type")
    op.execute("DROP TYPE IF EXISTS sandbox_status")
    op.execute("DROP TYPE IF EXISTS sandbox_type")
    op.execute("DROP TYPE IF EXISTS tmux_session_status")
    op.execute("DROP TYPE IF EXISTS compute_resource_status")
    op.execute("DROP TYPE IF EXISTS resource_type")
    op.execute("DROP TYPE IF EXISTS experiment_status")
    op.execute("DROP TYPE IF EXISTS experiment_source_type")
    op.execute("DROP TYPE IF EXISTS stage_status")
    op.execute("DROP TYPE IF EXISTS run_status")
    op.execute("DROP TYPE IF EXISTS queue_item_status")
