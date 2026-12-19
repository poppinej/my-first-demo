# src — 目录说明

本目录不存放代码。实现分别位于：

- `backend/`：git submodule（`https://github.com/poppinej/my-first-demo-back.git`），JDK 17 + Spring Boot 3.4.4 + Maven，包根 `com.learn.app`，默认端口 `8081`；AI 助手知识检索增强（RAG）使用 Chroma 向量库（默认 `http://localhost:8000`，可选，不可达时自动降级）+ Spring AI 1.0.0 + OpenAI 兼容 Embedding（默认 `text-embedding-v4`，复用 `AI_BASE_URL` / `AI_API_KEY`），可用 `ASSISTANT_RAG_ENABLED=false` 整体关闭（ADR-0014）
- `frontend/`：git submodule（`https://github.com/poppinej/my-first-demo-front.git`），Next.js（App Router）+ React + TypeScript（strict）+ Tailwind CSS，开发端口 `5173`，服务端组件直连后端（`BACKEND_URL`，默认 `http://localhost:8081`）

约定：

- 首次克隆顶层仓库后先执行 `git submodule update --init`；两个目录是独立仓库，代码改动在子仓库内提交并推送，再回顶层更新指针。
- 先有 `openspec/changes/<id>/` 中的规格与任务，再在 `backend/` 或 `frontend/` 写代码。
- 测试与实现相邻存放：后端在 `backend/src/test/java`，前端为同目录 `*.test.ts` / `*.test.tsx`；每个任务遵循 RED → GREEN → REFACTOR，提交信息说明「为什么」。
- 后端 HTTP 入口统一放在 `com.learn.app.controller`，配置类放 `config`，统一响应与异常处理放 `common`。
- 新增依赖前先在 `docs/decisions/` 说明理由（必要时写 ADR）。

技术栈变更后需同步的四处：

1. `openspec/config.yaml` → `context`（技术栈与约定）
2. `.harness/config.json` → `gates`（format / lint / typecheck / test 命令）
3. 根 `README.md` → 快速开始与端口说明
4. `src/README.md` → 同步清单（与本段保持一致）
