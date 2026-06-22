# Changelog

## [Unreleased]

### Added

- 初始化项目结构，包含 FastAPI 后端、React 前端、Docker 部署配置
- 实验队列管理系统：CLI + 守护进程 + MySQL 持久化
- 自主学术研究管线：23 阶段全流程论文生成
- REST API：队列管理、管线控制、运行追踪、系统配置
- WebSocket 实时事件推送
- SQLAlchemy 异步 ORM 模型（10 张表）
- 子系统注册机制与可插拔适配器架构
- tmux 会话管理与队列引擎守护进程
- 分层容器化部署架构（expq 宿主机 + Docker Compose 管理其余服务）
- 一键启动/停止/重建脚本（start-all / stop-all / rebuild）
- nginx 反向代理（API + WebSocket）
- 队列排序参数（sort_by / sort_order）与 /counts 状态统计接口
- GITHUB_TOKEN 配置持前化（.env 写入 + 前后端联动）
- 队列页面重构：分页、排序、状态筛选、类型化 API
- 项目 README（部署架构 / 快速启动 / 日常操作）
- 管线页面重构：状态筛选、排序、统计卡片、运行中 Hero、阶段时间线与详情弹窗
- 运行列表接口支持状态筛选与排序，并返回 total_stages 字段
- Docker 后端镜像安装 Playwright Chromium
- README / CLAUDE.md 补充研究管线产物查看与复制说明

### Changed

- Docker Compose 调整 AutoResearchClaw 挂载路径与相关环境变量（EXP_ARC_URL、EXP_RESEARCHCLAW_CONFIG_PATH）
- .gitignore 排除 artifacts/、本地 SQLite 数据库与测试报告等生成文件

### Fixed

- tmux 包装脚本退出码丢失（改用变量捕获后显式 exit）
- 包装脚本残留（改为执行后自删除）
