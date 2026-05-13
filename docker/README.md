# 实验平台 — 部署指南

## 架构

GPU 工作站上采用**分层部署**：expq 在宿主机原生运行（直连 GPU/tmux/conda），其余服务由 Docker Compose 管理。

```
GPU 工作站 (宿主机)
├── 原生进程
│   ├── expq daemon              ← 队列引擎（poll + tmux + 训练调度）
│   └── expq web (18082)         ← REST API，供 backend 代理调用
│
└── Docker Compose
    ├── mysql (3307)              ← 数据库
    ├── backend (18081)           ← FastAPI（expq 代理模式）
    └── frontend (5173)           ← nginx 静态服务
```

## 快速启动

```bash
# 首次：安装 expq（一次性）
cd ../experiment-queue && pip install -e .

# 日常：一键启动
./scripts/start-all.sh

# 停止
./scripts/stop-all.sh
```

访问 `http://localhost:5173`。

## 服务一览

| 服务 | 端口 | 运行方式 | 说明 |
|------|------|----------|------|
| MySQL | 3307 | Docker | 数据库 |
| Backend API | 18081 | Docker | FastAPI，通过 `host.docker.internal:18082` 代理到 expq |
| Frontend | 5173 | Docker | nginx 服务 React SPA |
| expq API | 18082 | **宿主机** | 实验队列 REST API |
| expq daemon | — | **宿主机** | 队列引擎，管理 tmux 训练进程 |

## 日常操作

```bash
# 提交实验
expq add "python train.py --lr 0.001" --name my_exp --dir ~/projects/my_model

# 查看队列
expq list
expq status

# 查看日志
expq log <id> --follow

# 更新后端代码后重建
./scripts/rebuild.sh

# 更新前端代码后重建
./scripts/rebuild.sh --all

# 更新 expq 代码后
cd ../experiment-queue && pip install -e .
expq daemon restart
```

## 环境变量

后端配置通过 `EXP_` 前缀环境变量注入，在 `docker/docker-compose.yml` 的 `backend.environment` 中设置。关键变量：

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `EXP_DB_HOST` | `mysql` | 容器内 MySQL 主机名 |
| `EXP_DB_PORT` | `3306` | 容器内 MySQL 端口 |
| `EXP_EXPQ_URL` | `http://host.docker.internal:18082` | 指向宿主机 expq |
| `EXP_CORS_ORIGINS` | `http://localhost:5173,...` | CORS 白名单 |

API 密钥（如 `MINIMAX_API_KEY`、`TAVILY_API_KEY`）从宿主环境变量传入，或写入 `backend/.env`。

## 故障排查

```bash
# 检查 Docker 服务状态
docker compose -f docker/docker-compose.yml ps

# 查看后端日志
docker compose -f docker/docker-compose.yml logs -f backend

# 验证 expq → backend 连通性（从容器内）
docker exec exp-platform-backend curl -s http://host.docker.internal:18082/api/v1/status

# 手动启动 expq
expq daemon start
expq web --host 127.0.0.1 &
```
