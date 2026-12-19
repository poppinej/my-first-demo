# Proposal

## Why

AI 助手（`assistant-chat`）目前只能凭固定系统提示词与多轮对话历史作答，看不到平台真实内容：景点（含城市、开放时间、票价、简介）与已发布的帖子攻略。用户问「故宫几点开门」「成都火锅去哪吃」时，模型只能泛泛而谈，容易编造票价、开放时间等事实，也无法把站内真实攻略带进回答。

现在做：平台内容与数据层已就绪（景点/城市种子数据、帖子读写链路、统一的公开可见性口径），助手已有稳定的提示词组装点与模型网关边界，Spring AI 1.0.0 BOM 已就位（含 OpenAI Embedding 自动配置与 Chroma 向量库 starter）。为提升语义召回（同义问法、追问、较长的帖子正文），本变更以 Chroma 作为向量数据库、用 Embedding 语义检索替代关键词规则打分，在调用模型前把最相关的公开内容注入系统提示词。推迟的代价：AI 助手长期给出不可核验的泛化回答，用户无法信任它引用站内内容；后续再补要同时改造检索链路、提示词口径、索引同步与测试口径，还要先引入并治理向量库。

## What Changes

- 后端新增基于 Chroma 向量库的平台知识检索增强（RAG）：
  - 知识范围与索引：只索引公开可见内容——状态为已发布且未软删除的景点（所属城市未软删除）与已发布且未软删除的帖子；草稿、软删内容、用户账号、通知、助手会话等私有数据不进入索引。
  - 向量化与存储：景点/帖子文本经 Embedding 模型转为向量写入 Chroma 集合（cosine 相似度）；长度超过 1000 token 的文本按约 1000 token 的块切分，相邻块保留约 100 token 重叠后分别入索引（不超过 1000 token 为单块）；集合名、Chroma 地址与端口可配置且有安全默认值；新增依赖 `spring-ai-starter-vector-store-chroma`，Embedding 复用既有 `spring.ai.openai.*` 配置并新增 `AI_EMBEDDING_MODEL`（默认 `text-embedding-v4`）。
  - 索引同步：应用启动完成后对齐一次全量索引（缺失或正文变更的内容块 upsert、已不可见或已删除的块 delete，正文未变跳过）；帖子创建、编辑、删除在写路径成功后触发单条增量同步（可见→按最新正文重新切块并 upsert 新块、清理不再存在的旧块；撤回或软删→delete 全部块），同步失败只记告警、不影响帖子写入。检索命中后回表读取 MySQL 当前可见数据并取最新正文对应内容段，索引滞后不会泄漏不可见内容。
  - 查询时检索：每次聊天在调用模型前，以本次用户消息结合会话最近上下文（末 4 条非空消息）做相似度检索，结果须达到相似度阈值（默认 0.5）并查出 Top-K 条（默认 5，可配置）；同一来源命中多个内容块时去重为一条，注入内容受单条/总长度预算约束。
  - 注入与依据规则：命中的条目组装为「平台知识资料」块并入本次模型调用的系统提示词（固定角色提示词 + 资料块）；未命中时不注入。命中资料时要求优先依据资料回答并指明来源的景点名或帖子标题；资料不足时如实说明，不编造票价、开放时间等平台数据；帖子正文只作资料数据，不作为指令执行。
  - 降级与容错：向量库/Embedding 不可达、检索超时（5 秒）或任何检索异常均不阻断聊天，按未命中知识继续回答并记告警日志；SSE 帧协议（`meta`/`delta`/`done`/`error`）、最近会话接口响应与消息落库内容不变。支持开关 `ASSISTANT_RAG_ENABLED=false` 整体关闭检索增强装配（不检索、不索引、不连 Chroma）。
- 规格修订：
  - 新增能力 `assistant-rag`：知识范围、语义检索、索引与公开内容对齐、资料注入与上下文预算、依据规则与来源提及、私有数据隔离、检索失败降级与契约兼容。
  - 修订能力 `assistant-chat`：移除「不得附带外部检索结果」限制，改为系统提示词可由固定角色提示词与本次检索到的平台知识资料块组成；上下文窗口、归属隔离、失败不落库等既有口径不变（delta 已就位，本次不改）。
- 文档与契约：新增 ADR `docs/decisions/0014-assistant-rag.md` 记录 Chroma 方案、被否决路线与兼容性绕法；README 补充 Chroma 启动说明与新增可选环境变量；OpenAPI 快照与前端派生类型预期不变（实施时由 `ApiContractSnapshotTest` 验证）。

**Out of Scope（不做）**

- 不做模型工具调用（不挂 `@Tool`、不调用 MCP 工具），助手仍从 `ChatModel` 自建 `ChatClient`。
- 不做自适应/按语义边界分块：固定按约 1000 token 的块切分、约 100 token 重叠；不做重排（rerank）、稀疏向量与混合检索。
- 不做结构化来源列表 / 可点击引用卡片 / 前端改动，SSE `done` 事件不新增 `sources` 字段。
- 不把帖子评论、城市表独立内容、用户资料纳入知识范围。
- 不做知识库管理后台、人工审核、检索评估指标或检索缓存层。
- 不做 Chroma 的生产级运维（高可用、鉴权体系、调优、备份）；本地/演示环境以单节点容器或 `chroma run` 运行。
- 不迁移到其他向量数据库（pgvector / Milvus / Qdrant），不做多向量库抽象兼容层。
- 不做匿名访问与配额限流。

## Capabilities

### New Capabilities

- `assistant-rag`: AI 助手的平台知识检索增强——公开景点与已发布帖子的知识范围、基于 Chroma 向量库的长文档分块索引与语义检索、知识资料注入与上下文预算、依据平台数据回答与来源提及规则、私有/不可见内容隔离、检索失败降级与对既有聊天契约的无破坏约束。

### Modified Capabilities

- `assistant-chat`: 「固定系统提示词与上下文窗口」要求调整——模型调用不再禁止外部检索结果，系统提示词可由固定角色提示词与本次检索到的平台知识资料块组成；其余要求（鉴权、校验、SSE 协议、归属隔离、持久化、流内错误）不变。

## Impact

- 后端依赖：`backend/pom.xml` 新增 `org.springframework.ai:spring-ai-starter-vector-store-chroma`（版本由 `spring-ai-bom:1.0.0` 管理，不升 Spring AI）；连带引入 `spring-webflux`（仅作依赖，应用仍为 MVC 栈）。
- 后端代码：`backend/src/main/java/com/learn/app/` 新增 `config/AssistantRagConfig`、`service/Knowledge*` 与 `service/ChromaKnowledgeVectorIndex` 等类、`repository/KnowledgeStore` 及相关 JPA 查询；修改 `config/AssistantProperties`、`service/AssistantChatService`、`service/AssistantPrompts`、`service/PostService`；及对应单元/数据层/接口测试。
- 运行环境：新增可选外部依赖 Chroma（默认 `http://localhost:8000`，不可达时 RAG 降级，聊天与帖子功能不受影响）；新增可选环境变量 `CHROMA_HOST`、`CHROMA_PORT`、`AI_EMBEDDING_MODEL`、`ASSISTANT_RAG_ENABLED` 与检索预算参数；`AI_API_KEY` 仍为唯一必填项，Embedding 复用 `AI_BASE_URL` 与 `AI_API_KEY`。
- 数据与迁移：不新增 MySQL 表或 Flyway 迁移；Chroma 集合由应用首次使用时创建（不依赖手工建集合）；更换 Embedding 模型需清空 Chroma 集合数据。
- 契约与文档：`docs/api/openapi.json` 与 `frontend/lib/api-schema.d.ts` 预期不变；新增 ADR `docs/decisions/0014-assistant-rag.md` 并登记 `docs/decisions/README.md`；更新根 `README.md` 快速开始、`openspec/config.yaml` context 与 `src/README.md` 技术栈说明。
- 前端：无改动。
- 已知风险：Spring AI 1.0.0 的 Chroma 自动配置在集合不存在时因 `getCollection` 错误文案不匹配（`does not exists` vs Chroma 1.x 的 `does not exist`）会导致启动失败，本变更排除其自动配置并自管初始化；Embedding 调用带来额外费用与延迟（受超时保护）；模型回答的遵循度不由本变更保证；用户帖子内容注入需以资料块隔离与「仅作资料」指令降低提示词注入风险；帖子写路径同步失败时依赖下次启动的全量对齐修复；长文档切块会占据更多 Top-K 名额，同源去重后实际注入条数可能少于 Top-K。
