# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

统一实验平台（Unified Experiment Platform），整合两个独立项目：
- **experiment-queue**: 实验队列管理系统（CLI + 守护进程 + MySQL 持久化）
- **AutoResearchClaw**: 自主学术研究管线（23 阶段全流程论文生成）

两者共用同一 MySQL 数据库和 FastAPI 后端，通过 WebSocket 实时推送事件。

## Architecture

```
├── backend/          # Python FastAPI 后端
│   ├── app/
│   │   ├── api/v1/          # REST 路由 (queue, pipeline, runs, daemon, config)
│   │   ├── api/websocket/   # WebSocket 事件系统
│   │   ├── engine/          # 队列引擎守护进程 + tmux 管理
│   │   ├── models/          # SQLAlchemy ORM (10 个表)
│   │   ├── schemas/         # Pydantic 请求/响应模型
│   │   ├── services/        # 业务逻辑层 (queue_service, pipeline_service)
│   │   ├── subsystems/      # 可插拔子系统注册 (queue adapter, researchclaw placeholder)
│   │   ├── config.py        # Pydantic Settings (环境变量前缀 EXP_)
│   │   └── database.py      # 异步 SQLAlchemy 引擎
│   └── alembic/             # 数据库迁移
├── frontend/         # React + TypeScript + Vite + Tailwind CSS
│   └── src/
│       ├── api/             # HTTP 客户端 + WebSocket 客户端
│       ├── components/      # 布局组件 (Layout, Sidebar, TopBar)
│       └── pages/           # 页面 (Dashboard, Queue, Pipeline, Runs, Resources, Logs, Settings)
├── cli/              # Click CLI 入口 (exp 命令)
├── tui/              # Textual TUI (待实现)
├── docker/           # Docker Compose + Dockerfiles + MySQL init
└── scripts/          # 辅助脚本 (待实现)
```

### 数据模型 (10 张表)

| 模块 | 表 | 用途 |
|------|-----|------|
| 队列 | `queue_items` | 实验队列项，状态机: pending→running→completed/failed/cancelled/interrupted |
| 管线 | `research_runs` | 学术研究运行记录，23 阶段管线 |
| 管线 | `pipeline_stages` | 单个管线阶段结果 |
| 统合 | `experiment_results` | 队列+管线的统一实验视图 |
| 资源 | `compute_resources` | GPU/CPU/SSH/Colab/Docker 资源 |
| 资源 | `tmux_sessions` | tmux 会话跟踪 |
| 资源 | `sandboxes` | 运行沙箱 (local/docker/ssh/colab/agentic) |
| 工件 | `artifacts` | 研究成果文件索引 |
| 日志 | `log_entries` | 统一日志表 |
| 系统 | `platform_config / audit_log / subsystem_registry` | 平台配置/审计/子系统注册 |

### REST API 端点

- `GET /api/v1/health` - 健康检查
- Queue CRUD: `GET/POST /api/v1/queue`, `GET/DELETE /api/v1/queue/{id}`, cancel/retry/reorder/log
- Daemon 控制: `GET/POST/STOP /api/v1/daemon/status|start|stop`
- Pipeline: `POST /api/v1/pipeline/start|stop`, `GET /api/v1/pipeline/status|stages`
- Runs: `GET /api/v1/runs`, `GET /api/v1/runs/{run_id}` (含 stages/artifacts/logs/metrics/hitl)
- Config: `GET/PUT /api/v1/config`

### 关键设计决策

- **异步全栈**: FastAPI async + SQLAlchemy async (aiomysql) + asyncio
- **引擎守护进程**: fork 子进程运行队列引擎，PID 文件管理生命周期，tmux 管理实验进程
- **WebSocket 实时推送**: 单例 ConnectionManager 管理连接，事件类型包括 pipeline_* / queue_* / system_* 三类
- **子系统架构**: 通过 SubsystemRegistry 支持可插拔模块，但目前仅 Queue 实现了 adapter
- **管线 HITL**: 文件系统 `hitl/session.json` + `hitl/waiting.json` 实现人工介入
- **队列排序**: float midpoint 插入策略，避免重排时更新大量行

## Common Commands

```bash
# 后端开发
cd backend && pip install -e ".[dev]" && uvicorn app.main:app --reload --port 18081

# 前端开发
cd frontend && npm install && npm run dev

# Docker 全栈启动
docker compose -f docker/docker-compose.yml up -d

# 数据库迁移
cd backend && alembic upgrade head
# 生成新迁移: alembic revision --autogenerate -m "description"

# CLI 入口
pip install -e . && exp --help

# 运行测试
cd backend && python -m pytest
```

## 查看研究管线产物

AutoResearchClaw 的研究运行产物存储在 Docker 卷中，需要通过容器访问：

```bash
# 列出所有运行
docker exec exp-platform-backend ls /root/.experiment-platform/artifacts/

# 查看特定运行的阶段产出
docker exec exp-platform-backend ls /root/.experiment-platform/artifacts/<run_id>/

# 读取关键工件
docker exec exp-platform-backend cat /root/.experiment-platform/artifacts/<run_id>/stage-01/goal.md       # 研究目标
docker exec exp-platform-backend cat /root/.experiment-platform/artifacts/<run_id>/stage-03/queries.json    # 搜索查询
docker exec exp-platform-backend cat /root/.experiment-platform/artifacts/<run_id>/stage-04/search_meta.json  # 检索元数据
docker exec exp-platform-backend cat /root/.experiment-platform/artifacts/<run_id>/stage-07/synthesis.md     # 综合
docker exec exp-platform-backend cat /root/.experiment-platform/artifacts/<run_id>/stage-08/hypotheses.md    # 假设
docker exec exp-platform-backend cat /root/.experiment-platform/artifacts/<run_id>/pipeline.log             # 完整日志

# 查看候选论文（阶段 4 产出）
docker exec exp-platform-backend head -5 /root/.experiment-platform/artifacts/<run_id>/stage-04/candidates.jsonl

# 复制产物到宿主机
docker cp exp-platform-backend:/root/.experiment-platform/artifacts/<run_id> /tmp/<run_id>

# 直接写入宿主机文件（绕过 docker cp）
docker exec exp-platform-backend cat /root/.experiment-platform/artifacts/<run_id>/pipeline.log > /tmp/pipeline.log
```

**产物路径说明**：
- 容器内: `/root/.experiment-platform/artifacts/<run_id>/`
- Docker 卷: `docker_exp_data`（通过 `docker/docker-compose.yml` 挂载到 backend 容器）
- 数据库记录: `research_runs` 表中 `artifacts_path` 字段指向此路径
- `pipelines_stages` 表中目前无阶段记录（阶段结果仅落盘到文件系统）