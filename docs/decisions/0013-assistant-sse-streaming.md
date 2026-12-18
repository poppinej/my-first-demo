# ADR-0013：AI 助手对话的模型接入、SSE 流式协议与上下文持久化

- 状态：已采纳（accepted）
- 日期：2026-12-18
- 决策者：项目维护者 + AI 编码代理

## 背景

WanderChina 首页已有 AI 助手悬浮入口与 `/assistant` 占位对话页（`homepage-ai-entry`），需要升级为真实的多轮流式对话。相关约束：

- 后端为 Spring Boot 3.4.4 MVC 单体（分层包结构，ADR-0009）。既有约定 `/api/**` 成功响应恒为 `ApiResponse{code,message,data}` 统一 JSON 信封，错误统一由 `GlobalExceptionHandler` 输出（`api-convention`）。
- 仓库已通过 `spring-ai-bom:1.0.0` 使用 Spring AI 的 MCP Server，容器中存在 `ToolCallbackProvider`（`localInfoTools`）；尚未引入任何 Chat Model starter，也没有 SSE 使用先例。
- 需求已确定：Spring AI 兼容 OpenAI 的 ChatClient 接入、MySQL 持久化会话与多轮上下文、固定系统提示词（不挂工具、不做 RAG）、需要登录；默认接入阿里云百炼千问 OpenAI 兼容模式（`qwen-plus`）。
- 前端遵守浏览器不直连后端与同源代理约定（ADR-0005 / ADR-0006）；既有 `forwardBackendRequest` 用 `upstream.text()` 整体缓冲并套 5 秒超时，无法承载 SSE。
- 现有 `MarkdownContent` 已具备原始 HTML 转义与链接协议限制（ADR-0010），可安全复用于助手消息渲染。

## 决策

我们决定：**以 Spring AI 1.0.0 `ChatModel` 自建 `ChatClient` 接入千问 OpenAI 兼容模式，`POST /api/assistant/chat` 以 `SseEmitter` 提供受控例外的 SSE 流，MySQL 两表持久化会话并按消息条数裁剪上下文窗口，前端经同源代理透传 SSE 并手写解析。**

具体做法：

- **模型接入与工具隔离**：`AssistantProperties`（`app.assistant.*`）在构造器 fail-fast：`AI_API_KEY` 缺失或空白时应用拒绝启动且不回显原值；`spring.ai.openai.base-url` 默认 `https://dashscope.aliyuncs.com/compatible-mode`（不带尾部 `/v1`，Spring AI 默认拼接 `/v1/chat/completions`），默认模型 `qwen-plus`，均可用环境变量覆盖。`AssistantModelGateway.stream(List<AssistantPromptMessage>)` 抽象模型调用；`SpringAiAssistantModelGateway` 构造注入 `ChatModel` 后以 `ChatClient.builder(chatModel).build()` 自建客户端，**不注入全局 `ChatClient.Builder`**，避免自动挂载 MCP 工具回调。`AssistantPrompts.SYSTEM_PROMPT` 作为每次调用消息列表首项，其后为窗口消息正序。
- **SSE 端点与受控例外**：`POST /api/assistant/chat` 不声明 `produces`，返回 `ResponseEntity<SseEmitter>` 并显式设置 `Content-Type: text/event-stream` 与 `Cache-Control: no-cache`，流超时固定 120_000 ms。建流前（鉴权、`@Valid`、trim 后 500 字符、十进制 `conversationId`、会话归属）抛 `BusinessException` 仍走统一 JSON 错误信封（400/401/404/415/423）。建流后每帧为默认事件名 + 单行 JSON `data:`（`AssistantStreamEvent`，`@JsonInclude(NON_NULL)`），顺序为 `meta` → 非空 `delta` → 落库助手消息后 `done`；失败或空输出以 `error` 帧终止（`code=50300`、受控中文文案）。该流式响应是 `api-convention` 中「`/api/**` 成功响应恒为 `{code,message,data}`」的唯一受控例外，已写入 `assistant-chat` 与 `api-convention` 规格。
- **持久化与上下文窗口**：Flyway V9 新增 `assistant_conversations` 与 `assistant_messages`（雪花 `BIGINT` 主键、无物理外键、`role` CHECK 仅 `user`/`assistant`、`TEXT` 正文、`deleted_at` 软删除、时间列由数据库默认值与 `ON UPDATE` 写入、`last_message_at` 由注入的 `Clock` 写入）。每轮 `prepareTurn` 在单事务内建会话、保存用户消息、更新活跃时间、读最近 N 条正序组装 `SYSTEM + 窗口`（N 默认 20、可配置）。`GET /api/assistant/conversations/latest` 返回最近活跃会话及最近 50 条正序消息（消息项键恰为 `id/role/content/createdAt` 且标识字符串化），无会话时 `data` 为 `null`。
- **失败不落库与取消语义**：模型抛错或累计输出空白时只发 `error` 帧，不落库助手消息，已落库用户消息保留；`emitter.onCompletion/onError/onTimeout` 与发送异常共用取消路径，置 `AtomicBoolean` 终止标记并 `Disposable.dispose()`，取消或超时不落库未完成的助手消息。订阅使用 `Schedulers.boundedElastic()`，使发送与落库离开 Reactor 网络线程。
- **前端同源流式代理与解析**：`forwardBackendStream` 透传 `cookie`/`content-type`/`x-forwarded-proto` 与 `request.signal`（不套 5 秒超时）；上游 2xx 且 `content-type` 为 `text/event-stream` 时直接返回 `upstream.body`（不调用 `text()` 缓冲），并设置 `content-type: text/event-stream; charset=utf-8`、`cache-control: no-cache, no-transform`、`x-accel-buffering: no`；其余响应原样透传状态与正文；上游不可达返回 502/50200。`app/api/assistant/chat/route.ts` 只导出 POST 转发与显式 405。`lib/assistant.ts` 手写 SSE 解析（`TextDecoder` 流式解码处理多字节跨块、统一 `\r\n`、多 `data:` 行合并、忽略注释与未知类型，流结束未收到 `done`/`error` 视为异常中断），不引入 `eventsource-parser` 等新依赖。对话页首屏由服务端组件读取最近会话，读取失败降级为页面提示且仍可发送。
- **反向代理注意项**：SSE 链路需要关闭反向代理的响应缓冲。同源路由已下发 `Cache-Control: no-cache, no-transform` 与 `X-Accel-Buffering: no`；部署 nginx 等反向代理时须对 `/api/assistant/chat` 关闭 `proxy_buffering`（或沿用上述响应头语义），否则增量回复会退化为一次性输出。

## 备选方案与取舍

| 方案 | 优点 | 代价 | 为什么未采纳 |
| --- | --- | --- | --- |
| `@PostMapping(produces = text/event-stream)` | 声明式、无需手写响应头 | MVC 会把可产出媒体类型写入请求属性，建流前 400/401/404/415 的 JSON 错误信封会变成 406 | 破坏统一错误信封，改用 `ResponseEntity<SseEmitter>` 显式设置头 |
| 注入全局 `ChatClient.Builder` | 少写几行代码 | 自动挂载容器中的 MCP `ToolCallbackProvider`，违反「不得附带任何工具定义」 | 从 `ChatModel` 自建 `ChatClient`，不读取全局工具回调 |
| 返回 `Flux<ServerSentEvent>` 或引入 WebFlux 重写端点 | 响应式原生流式 | 与项目 MVC 单栈及全局异常处理约定不一致，改动面大；取消/落库/终止帧去重仍需手写 | 使用 MVC `SseEmitter` 显式控制生命周期 |
| 等待完整回复后包装成单个 SSE 帧 | 实现最简单 | 失去流式体验，违反「增量展示」规格 | 否决，必须真实流式输出 |
| 自研 HTTP 直连 OpenAI 协议 / 引入 Spring AI Alibaba DashScope starter | 不依赖通用适配 / 直接支持千问专有参数 | 重复实现流式解析与消息映射 / 引入第二套模型适配与版本耦合 | 默认路线用通用 OpenAI 兼容 starter 已够用；需要千问专有参数时再评估 |
| Redis 或内存保存上下文 | 读取快、不占数据库 | 与「MySQL 持久化、重启可恢复」决策冲突；内存多实例不可共享 | 使用 MySQL 两表持久化 |
| 每用户单会话（`user_id` 唯一约束） | 查询简单 | 无法支持「新对话」创建新会话成为最近会话 | 允许每用户多会话，按最近活跃取一条 |
| 浏览器用 `EventSource` | 原生自动重连 | 只支持 GET，无法发送 JSON 请求体与自定义头 | 使用 `fetch` + `ReadableStream` + 手写解析 |
| 复用 `forwardBackendRequest` 转发聊天请求 | 零新增代理代码 | `text()` 整体缓冲 + 5 秒超时会截断/伪装流式失败 | 新增不缓冲、透传 `request.signal` 的 `forwardBackendStream` |
| 安装 `eventsource-parser` | 解析器经过验证 | 增加一个请求路径依赖，本场景协议子集很小 | 手写并单测覆盖边界，不新增依赖 |
| 流式期间纯文本、`done` 后切 Markdown | 避免不完整 Markdown 渲染 | 切换闪烁且需双套渲染逻辑 | 现有 `MarkdownContent` 已安全转义原始 HTML，全程统一渲染 Markdown |

## 后果

**正面**

- 首个流式端点在既有统一 JSON 信封体系中以最小受控例外落地：鉴权、校验、归属与媒体类型错误形态不变；契约快照与前端派生类型完整覆盖新形状。
- 模型供应商可通过 `AI_BASE_URL`/`AI_MODEL` 切换 OpenAI 兼容服务；测试使用 `AssistantModelGateway` 替身，不访问外网与真实模型。
- 会话与消息重启可恢复；上下文窗口只裁剪送入模型的消息，不删除库中历史，后续可迭代摘要或分页。
- 前端不新增依赖，浏览器不直连后端，流式失败与历史加载失败均有可读降级。

**负面 / 需要承担的代价**

- SSE 打破 `/api/**` 恒为 JSON 信封的单一形态；HTTP 200 建流之后的错误只能通过流内 `error` 事件表达，前端、网关与反代都需理解这条例外。
- 上下文按消息条数截断，不做 Token 精确计数或摘要；超长对话可能超出模型上下文或截断历史。
- 同一会话并发发送（多标签页）时 `last_message_at` 后写覆盖先写、消息可能交错，不做全局串行化。
- 失败轮次保留的孤立用户消息会进入后续窗口；连续同角色消息可能被部分 OpenAI 兼容端点拒绝，用户可用「新对话」恢复。
- 模型输出不设应用层长度上限、无内容审核，仅依赖 120 秒流超时。
- `AI_API_KEY` 为启动必填项，部署前必须注入；接入真实千问 Key 前需实测流式 `content` 输出（部分思考模式模型可能只返回 `reasoning_content`）。

**触发重新评估的条件**

- 需要多实例间在途流协调、断点续传（`Last-Event-ID`）、停止生成、工具调用或 RAG。
- 接入模型不支持 OpenAI 兼容流式协议，或需要千问专有参数（如 `enable_thinking`）、多模态能力。
- 条数窗口导致回答质量或成本明显不可接受，需要 Token 级计数、上下文摘要或会话分页管理。
- 反向代理/网关无法关闭响应缓冲，必须改用 WebSocket 或分片轮询等传输方式。

## 关联

- 规格：`openspec/specs/assistant-chat/spec.md`（归档后）、`openspec/specs/homepage-ai-entry/spec.md`、`openspec/specs/api-convention/spec.md`
- 变更：`openspec/changes/add-assistant-chat/`（design D1–D9）
- 设计：`docs/specs/homepage/ai-assistant-entry.md`
- 前序决策：ADR-0004（数据库设计规范）、ADR-0005 / ADR-0006（认证页面与同源转发）、ADR-0008（OpenAPI 形状快照）、ADR-0009（分层包结构）、ADR-0010（Markdown 渲染安全）
- 实现：`backend/src/main/java/com/learn/app/` 下 `controller/AssistantController`、`service/AssistantChatService`、`service/SpringAiAssistantModelGateway`、`config/AssistantProperties`；`frontend/app/api/assistant/chat/route.ts`、`frontend/lib/assistant.ts`、`frontend/components/assistant/assistant-client.tsx`
- 规则：`.qoder/rules/api-conventions.md`、`.qoder/rules/backend-conventions.md`、`.qoder/rules/frontend-conventions.md`、`.qoder/rules/database-conventions.md`
