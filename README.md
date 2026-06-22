# 统一实验平台

GPU 工作站上的深度学习实验调度与学术研究平台，整合**实验队列管理**（expq）和**自主研究管线**（AutoResearchClaw），通过 Web 前端统一操作与监控。

## 部署架构

采用**分层部署**——expq 在宿主机原生运行（直连 GPU/tmux/conda），其余服务由 Docker Compose 管理：

```
GPU 工作站 (宿主机)
├── 原生进程
│   ├── expq daemon              ← 队列引擎（poll + tmux + GPU 训练调度）
│   └── expq web (:18082)        ← REST API，供 backend 代理调用
│
└── Docker Compose
    ├── mysql (:3307)            ← MySQL 数据库
    ├── backend (:18081)         ← FastAPI，expq 代理模式
    └── frontend (:5173)         ← nginx 静态服务 + API 反向代理
```

**为何 expq 不容器化？** expq 需要直接访问宿主机上的 GPU（CUDA）、conda 环境、tmux 和训练数据——容器化会引入 GPU 穿透、conda 路径不一致、数据集挂载等无谓复杂度。

## 快速启动

```bash
# 1. 安装 expq（仅首次）
cd experiment-queue && pip install -e .

# 2. 一键启动所有服务
cd experiment-platform
./scripts/start-all.sh
```

浏览器访问 `http://localhost:5173`（局域网内其他机器通过 `http://<工作站IP>:5173` 访问）。

## 服务一览

| 服务 | 端口 | 运行方式 | 说明 |
|------|------|----------|------|
| MySQL | 3307 | Docker | 数据持久化 |
| Backend API | 18081 | Docker | FastAPI，通过 `host.docker.internal:18082` 代理到 expq |
| Frontend | 5173 | Docker | nginx 服务 React SPA + API/WebSocket 代理 |
| expq Web API | 18082 | 宿主机 | 实验队列 REST API |
| expq Daemon | — | 宿主机 | 队列引擎，管理 tmux 训练进程 |

## 日常操作

### 提交实验

```bash
# 基础用法
expq add "python train.py --lr 0.001" --name my_exp --dir ~/projects/my_model

# 指定 conda 环境
expq add "bash scripts/train.sh" --name e1 --dir ~/RT-DETR/rtdetrv2_pytorch --env rtdetr

# 批量添加（示例：9 个实验依次入队）
for script in experiments/scripts/train_*.sh; do
    expq add "bash $script" --name "$(basename $script .sh)" \
        --dir ~/RT-DETR/rtdetrv2_pytorch --env rtdetr
done
```

### 查看与管理

```bash
expq status              # 队列概览（engine 状态 + 各状态计数）
expq list                # 队列列表
expq show <id>           # 单个实验详情
expq log <id>            # 查看日志
expq log <id> --follow   # 实时跟踪日志
expq attach <id>         # 进入 tmux 终端（交互式查看训练输出）
expq cancel <id>         # 取消实验
expq retry <id>          # 重新提交已完成的实验
```

前端 `http://localhost:5173/queue` 提供图形化队列管理、日志实时查看、WebSocket 推送。

### 停止服务

```bash
./scripts/stop-all.sh    # 停止所有服务（Docker + expq）
```

## 更新与维护

| 场景 | 操作 |
|------|------|
| 更新后端代码 | `./scripts/rebuild.sh` |
| 更新前端代码 | `./scripts/rebuild.sh --all` |
| 更新 expq 代码 | `cd experiment-queue && pip install -e . && expq daemon restart` |
| 完全重建（清缓存） | `./scripts/rebuild.sh --full` |
| 重启 expq web | `kill $(cat ~/.expq/web.pid) && nohup expq web &` |

## 环境变量

后端配置通过 `EXP_` 前缀环境变量注入。在 `docker/docker-compose.yml` 的 `backend.environment` 中设置。常用变量：

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `EXP_DB_HOST` | `mysql` | 容器内 MySQL 主机名 |
| `EXP_DB_PORT` | `3306` | 容器内 MySQL 端口 |
| `EXP_DB_USER` / `EXP_DB_PASSWORD` | `exp_platform` | 数据库凭证 |
| `EXP_EXPQ_URL` | `http://host.docker.internal:18082` | 指向宿主机 expq |
| `EXP_CORS_ORIGINS` | `http://localhost:5173,...` | CORS 白名单 |

API 密钥（`MINIMAX_API_KEY`、`TAVILY_API_KEY` 等）从宿主环境变量传入，或写入 `backend/.env`。

## 故障排查

```bash
# Docker 服务状态
docker compose -f docker/docker-compose.yml ps

# 后端日志
docker logs exp-platform-backend --tail 50

# 前端 nginx 日志（含 API 代理错误）
docker logs exp-platform-frontend --tail 20

# expq 引擎状态
expq daemon status

# 验证 expq → backend 连通性
curl http://127.0.0.1:18081/api/v1/queue

# 从 backend 容器内验证到 expq 的连通性
docker exec exp-platform-backend \
  python3 -c "import httpx; r=httpx.get('http://host.docker.internal:18082/api/v1/status',timeout=10); print(r.json())"
```

**常见问题**：

- **前端 502**：nginx 缓存了旧的后端 IP。执行 `docker restart exp-platform-frontend` 刷新 DNS。
- **后台队列为空但 expq 有数据**：检查旧 Docker expq 容器是否占用 18082 端口（`ss -tlnp | grep 18082`），若有则 `docker stop expq && docker rm expq`。
- **expq engine 未运行**：`expq daemon start` 启动引擎。

## 非容器化开发

开发时无需 Docker Compose，可直接在宿主机运行各组件：

```bash
# 终端 1：MySQL（只需 Docker 跑这一个）
docker compose -f docker/docker-compose.yml up -d mysql

# 终端 2：expq
expq daemon start
expq web --host 127.0.0.1 &

# 终端 3：后端
cd backend && pip install -e ".[dev]" && uvicorn app.main:app --reload --port 18081

# 终端 4：前端
cd frontend && npm install && npm run dev
```

## 研究管线产物

AutoResearchClaw 生成的研究工件（论文卡片、假设、综合报告等）存储在 Docker 卷中：

```bash
# 列出所有研究运行
docker exec exp-platform-backend ls /root/.experiment-platform/artifacts/

# 查看特定运行的各阶段输出
docker exec exp-platform-backend ls /root/.experiment-platform/artifacts/<run_id>/
# 输出示例: stage-01(目标) stage-02(问题树) stage-03(搜索策略) stage-04(文献检索)
#           stage-05(筛选) stage-06(知识卡片) stage-07(综合) stage-08(假设) ...

# 读取关键文件
docker exec exp-platform-backend cat /root/.experiment-platform/artifacts/<run_id>/pipeline.log
docker exec exp-platform-backend cat /root/.experiment-platform/artifacts/<run_id>/stage-07/synthesis.md
docker exec exp-platform-backend cat /root/.experiment-platform/artifacts/<run_id>/stage-08/hypotheses.md

# 复制全部文件到宿主机
docker cp exp-platform-backend:/root/.experiment-platform/artifacts/<run_id> /tmp/<run_id>
```

产物路径：容器内 `/root/.experiment-platform/artifacts/<run_id>/`，对应 Docker 卷 `docker_exp_data`。

## 项目结构

```
experiment-platform/
├── backend/          # Python FastAPI 后端
│   └── app/
│       ├── api/v1/          # REST 路由 (queue, pipeline, runs, daemon, config)
│       ├── api/websocket/   # WebSocket 事件推送
│       ├── engine/          # 队列引擎 + tmux 管理
│       ├── models/          # SQLAlchemy ORM
│       ├── schemas/         # Pydantic 模型
│       └── services/        # 业务逻辑 + expq 代理
├── frontend/         # React + TypeScript + Vite + Tailwind
│   └── src/pages/           # Dashboard, Queue, Pipeline, Settings 等
├── docker/           # Docker Compose + Dockerfiles + nginx 配置
├── scripts/          # 运维脚本 (start-all / stop-all / rebuild)
├── cli/              # Click CLI 入口 (exp 命令)
└── experiment-queue/ # expq 独立项目（实验队列引擎）
```
