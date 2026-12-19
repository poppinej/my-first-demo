# docs/decisions — 架构决策记录（ADR）

记录「不可逆或代价高的选择」及其理由。编号递增，不修改已采纳的历史 ADR；改变主意时新增一份并标注取代关系。

## 索引

| 编号 | 标题 | 状态 | 日期 |
| --- | --- | --- | --- |
| [0001](./0001-adopt-harness-openspec-superpowers.md) | 采用 Harness + OpenSpec + Superpowers 三层架构 | 已采纳 | 2026-11-24 |
| [0002](./0002-adopt-aiworkspace-submodules.md) | 升级为 AIWorkSpace：前端与后端拆为 git submodule | 已采纳 | 2026-11-25 |
| [0003](./0003-swap-frontend-to-nextjs.md) | 前端从 Vite + Vue 3 切换为 Next.js（服务端渲染） | 已采纳 | 2026-11-28 |
| [0004](./0004-database-conventions.md) | 数据库设计规范：雪花主键与不建物理外键 | 已采纳 | 2026-11-28 |
| [0005](./0005-auth-pages-mock-first.md) | 认证页面以同源 mock 端点先行 | 已采纳 | 2026-12-04 |
| [0006](./0006-auth-backend-sameorigin-inmemory.md) | 认证后端同域单源转发、内存存储与状态对齐的错误码 | 已采纳 | 2026-12-06 |
| [0007](./0007-dev-seed-account-local-verification.md) | dev profile 专属种子账号用于本地登录验证 | 已采纳 | 2026-12-06 |
| [0008](./0008-openapi-shape-contract-not-behavior.md) | OpenAPI 契约只描述形状，行为仍由 OpenSpec 裁决 | 已采纳 | 2026-12-07 |
| [0009](./0009-layer-first-packages.md) | 后端包结构采用分层（layer-first），`auth/` 冻结 | 暂定 | 2026-12-07 |
| [0010](./0010-markdown-editor-and-render-safety.md) | 帖子页的 Markdown 编辑器选型与渲染安全边界 | 已采纳 | 2026-12-08 |
| [0011](./0011-post-interaction-storage.md) | 帖子互动的存储形态：可撤销关系、互动快照与实时计数 | 已采纳 | 2026-12-09 |
| [0012](./0012-attractions-ranking-cache.md) | 首页景点排行榜的读缓存位置、粒度与降级 | 已采纳 | 2026-12-10 |
| [0013](./0013-assistant-sse-streaming.md) | AI 助手对话的模型接入、SSE 流式协议与上下文持久化 | 已采纳 | 2026-12-18 |
| [0014](./0014-assistant-rag.md) | AI 助手的平台知识检索增强：Chroma 向量库 + Embedding 语义检索 | 已采纳 | 2026-12-19 |

## 何时写 ADR

- 引入或替换关键依赖、框架、存储、通信方式
- 改变目录结构、模块边界、部署形态
- 做出会限制未来选择的技术取舍
- 放弃某个方案，且理由是领域相关的（而非显而易见的）

模板：`.harness/templates/adr.md`。
