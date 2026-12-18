# Design: add-assistant-chat

## Context

动机与范围见 `proposal.md`；行为契约见本 change 的三份规格增量：

- `specs/assistant-chat/spec.md`（新能力）
- `specs/homepage-ai-entry/spec.md`（对话页行为）
- `specs/api-convention/spec.md`（流式端点的受控例外）

约束本设计的现状事实：

- 后端为 Spring Boot 3.4.4 单体 MVC 应用（`com.learn.app`，layer-first 分包），`spring-ai-bom:1.0.0` 已导入并用于 MCP Server（存在 `ToolCallbackProvider` bean `localInfoTools`），但尚未引入任何 Chat Model starter，也无 SSE 使用先例。
- 数据层走 JPA + Flyway（`ddl-auto=validate`），`BaseEntity` 提供五列；主键由 `SnowflakeIdGenerator` 在 repository 层写入，时间列由数据库默认值写入并由 `@Generated` 回填；业务时间通过注入的 `Clock` 由 service 传入。现有迁移到 `V7`；未实施的 `add-direct-messages` 预留了 `V8`。
- 统一响应体 `ApiResponse{code,message,data}`、`GlobalExceptionHandler`、`ErrorCode`（段位码）是全站约定；`ApiContractSnapshotTest` 通过 `/v3/api-docs` 对比 `docs/api/openapi.json` 快照，前端类型由 `npm --prefix frontend run api:types` 生成。
- 浏览器不直连后端：前端 `lib/backend-proxy.ts` 的 `forwardBackendRequest` 用 `upstream.text()` 整体缓冲并套 5 秒超时，不能用于 SSE；`/assistant` 页已在服务端做登录门禁（`getCurrentUser`），现有 `AssistantClient` 为纯本地占位。
- 前端已有 `MarkdownContent`（`escapeRawHtml` + `safeUrlTransform`，基于 `@uiw/react-markdown-preview/nohighlight`）可安全复用；无 SSE 解析库依赖。

## Goals / Non-Goals

**Goals:**

- 后端提供登录用户可用的流式聊天端点与会话恢复端点，满足 `assistant-chat` 全部规格场景。
- 上下文窗口、会话归属隔离、失败不落库、取消语义在服务层显式可测。
- 前端 `/assistant` 变为真正的流式聊天窗口，保留既有输入交互、响应式与可访问性，历史加载失败不白屏。
- 契约快照、前端派生类型、单元/接口测试、E2E 与 ADR 同步更新。

**Non-Goals:**

- 不做多实例间的在途流协调、断点续传（`Last-Event-ID`）或重连恢复。
- 不做多会话列表/切换/删除、停止生成、重新生成、编辑消息、附件、语音、建议问题。
- 不做模型输出审核、上下文摘要压缩、Token 精确计数（窗口以消息条数计）。
- 不挂任何模型工具（不调用 MCP 工具），不做 RAG。
- 不做发送频率限制与匿名访问。

## Decisions

### D1 模型接入：Spring AI 1.0.0 OpenAI 兼容（默认接入通义千问），自建 `ChatClient` 避免自动挂载 MCP 工具

- **依赖**：`backend/pom.xml` 新增 `org.springframework.ai:spring-ai-starter-model-openai`，版本由既有 `spring-ai-bom:1.0.0` 管理（与 Boot 3.4.4 配套）。首次拉取需联网。
- **配置**（`application.yml`）：
  - `spring.ai.openai.base-url: ${AI_BASE_URL:https://dashscope.aliyuncs.com/compatible-mode}`
  - `spring.ai.openai.api-key: ${app.assistant.api-key}`
  - `spring.ai.openai.chat.options.model: ${AI_MODEL:qwen-plus}`
  - `app.assistant.api-key: ${AI_API_KEY:}`
  - `app.assistant.context-window-size: ${ASSISTANT_CONTEXT_WINDOW_SIZE:20}`
  - **千问（阿里云百炼）OpenAI 兼容模式**：默认 `base-url` 为 `https://dashscope.aliyuncs.com/compatible-mode`，默认模型 `qwen-plus`（可换 `qwen-max` / `qwen-turbo`）。Spring AI 1.0.0 的 `OpenAiApi` 默认 `completions-path` 为 `/v1/chat/completions` 并直接拼在 `base-url` 后，因此 `AI_BASE_URL` **不得带尾部 `/v1`**；若使用自带 `/v1` 的地址，需同时覆写 `spring.ai.openai.chat.completions-path=/chat/completions`（默认不配，统一约定 `AI_BASE_URL` 不含 `/v1`）。使用百炼业务空间专属域名时同样去掉尾部 `/v1`（如 `https://{WorkspaceId}.cn-beijing.maas.aliyuncs.com/compatible-mode`，主机部分以百炼控制台为准）。
- **`AssistantProperties`**（`config/`，`@ConfigurationProperties(prefix = "app.assistant")` record）：`AssistantConfig` 用 `@EnableConfigurationProperties(AssistantProperties.class)` 注册（与 `AuthConfig` 同风格）。构造器 fail-fast：`apiKey` 为 `null` 或空白抛 `IllegalArgumentException("AI 模型访问密钥缺失，应用拒绝启动")`（不回显原始值，不走 Bean Validation，理由与 `AuthProperties` 相同）；`contextWindowSize < 1` 抛 `IllegalArgumentException` 拒绝启动。测试配置 `backend/src/test/resources/config/application.yml` 追加 `app.assistant.api-key: test-key`（占位值，供 Spring AI 自动配置装配 `ChatModel`，测试不访问外网）。
- **网关抽象**（`service/`）：
  - `AssistantPromptMessage(Role role, String content)`，`Role` ∈ `SYSTEM/USER/ASSISTANT`。
  - `AssistantModelGateway { Flux<String> stream(List<AssistantPromptMessage> messages); }`。
  - `SpringAiAssistantModelGateway` 实现：构造注入 Spring AI 自动配置的 `ChatModel`，内部用 `ChatClient.builder(chatModel).build()` 自建客户端（**不注入容器里的 `ChatClient.Builder` bean**）；把 `List<AssistantPromptMessage>` 映射为 Spring AI 的 `SystemMessage`/`UserMessage`/`AssistantMessage` 后调用 `chatClient.prompt(new Prompt(messages)).stream().content()`。
  - **关键理由**：本应用存在 MCP 的 `ToolCallbackProvider`（`localInfoTools`），Spring AI 自动配置的 `ChatClient.Builder` 会把容器中的工具回调默认挂到每次调用上，直接注入会让模型带上工具，违反规格「MUST NOT 附带任何工具定义」。从 `ChatModel` 自建 `ChatClient` 不读取全局工具回调，行为确定且可审查。
- **提示词与调用形态**：`AssistantPrompts.SYSTEM_PROMPT` 固定常量（中文，定义 WanderChina 旅行助手角色与边界：只做旅行与站点相关建议、不编造实时票价/库存、不执行站外操作）。Gateway 收到的消息列表首项必须是 `SYSTEM`，其后为窗口消息正序——system 作为普通消息列表首项统一由 `AssistantChatService` 组装，gateway 只做逐条角色映射，测试替身可直接断言完整输入。
- **否决方案**：
  - 直接注入 `ChatClient.Builder`：会被全局 `ToolCallbackProvider` 自动挂工具；用 `defaultToolCallbacks` 清空依赖框架内部覆盖语义，不如从 `ChatModel` 自建确定。
  - 自研 HTTP 直连 OpenAI 协议：重复实现流式解析与消息映射，且失去 Spring AI 的模型适配。
  - 通过 MCP 端点让前端对话：MCP 面向工具调用，不提供多轮对话与流式 UI 语义。
  - 改用 Spring AI Alibaba DashScope 原生 starter：会引入第二套模型适配与版本耦合；本 change 只需通用多轮对话与流式输出，千问的 OpenAI 兼容模式已满足，若将来需要千问专有参数（如 `enable_thinking`）或多模态再评估。

### D2 SSE 端点形态与生命周期

- **端点**：`POST /api/assistant/chat`，`@PostMapping(value = "/chat", consumes = MediaType.APPLICATION_JSON_VALUE)`，不声明 `produces`。请求体 `AssistantChatRequest(String conversationId, @NotBlank String content)`。
  - **不在映射上声明 `produces = text/event-stream`**：一旦声明，MVC 会把可产出的媒体类型写入请求属性，`@ExceptionHandler` 返回 JSON 错误信封时内容协商只允许 SSE，建流前的 400/401/404/415 会变成 406。改为方法返回 `ResponseEntity<SseEmitter>`，在 `HttpHeaders` 显式设置 `Content-Type: text/event-stream` 与 `Cache-Control: no-cache`。
  - 控制器只做「绑定 + `@Valid` + `viewers.writerId(accessToken)` + 委派」；返回 `ResponseEntity` 是「服务层不返回 ResponseEntity、HTTP 细节留在 controller」的落点。
- **建流前的同步准备**（请求线程、事务内、抛 `BusinessException` 走统一 JSON 错误信封）：
  1. `content` 去首尾空白后为空 → 由 `@NotBlank` 得到 400/40000，`data.fields` 含 `content`；
  2. `content` 去首尾空白后长度 > 500 → service 抛 `BusinessException(ErrorCode.INVALID_PARAM, FieldViolationPayload)`，`field=content`（Bean Validation 的 `@Size` 只能对原串计数，无法表达「trim 后」口径，故放 service）；
  3. `conversationId` 提供时必须是十进制字符串（纯数字且可解析为 `long`，负号/非数字/溢出均 400/40000，`field=conversationId`）；省略或 `null` 表示新建会话；
  4. 提供 `conversationId` 时按 `(id, user_id, deleted_at IS NULL)` 查归属，不存在或他人一律 404/40400，不泄漏内容；
  5. 新建会话（若需要）→ 保存用户消息（正文为 trim 后的 `content`）→ 更新会话 `last_message_at = clock.instant()` → 读取最近 N 条未删除消息（时间正序，含本次用户消息）→ 组装 `List<AssistantPromptMessage>`（`SYSTEM` + 窗口）。
  6. 以上在 `AssistantChatService.prepareTurn` 一个同步事务内完成（`@Transactional`），返回 `PreparedTurn(conversationId, promptMessages)`。校验或归属失败时不写任何数据、不调用模型。
- **流的输出**（异步，无事务）：
  - `SseEmitter emitter = new SseEmitter(STREAM_TIMEOUT_MS)`（固定常量 120_000 ms，不新增配置项）。
  - 每个事件用 `SseEmitter.event().data(event, MediaType.APPLICATION_JSON)` 发送：事件名沿用默认（无可观察 `event:` 行），`data` 为单行 JSON；不发送心跳/注释帧。
  - 顺序：`meta`（首帧，含字符串 `conversationId`）→ 逐个非空 `delta`（增量文本 `content`）→ 正常完成时先落库助手消息，再发 `done`（字符串 `conversationId` + 助手 `messageId`）并 `emitter.complete()`。
  - 事件对象 `AssistantStreamEvent`（`dto/` record）：`type`、`conversationId`、`content`、`messageId`、`code`（Integer）、`message`；`@JsonInclude(Include.NON_NULL)` 只输出相关字段。`type` 取值 `meta/delta/done/error`。
  - 模型调用：`gateway.stream(prompt).publishOn(Schedulers.boundedElastic()).subscribe(onNext, onError, onComplete)`；`publishOn` 让 SSE 发送与落库回调离开 Reactor 网络线程。累计文本用 `StringBuilder`（不设长度上限，见风险）。
  - 失败与空输出：任一 `onError` 或流结束但累计文本 `isBlank()` → 发 `error` 帧（`code=50300`、`message=ErrorCode.ASSISTANT_UNAVAILABLE.message()`），不落库助手消息，已落库用户消息保留；日志只记录受控摘要，不记录 cookie/密钥/请求头。
  - 取消与终止：用 `AtomicBoolean terminated` 与 `AtomicReference<Disposable>` 保证终止帧最多发一次；`emitter.onCompletion` / `onError` / `onTimeout` 调用 `dispose()` 并置终止标记；取消或超时后不再 `send`、不落库助手消息。`emitter.send` 抛 `IOException`/`IllegalStateException` 视为客户端断开，走同一取消路径。
  - 客户端在流开始前断开：`SseEmitter` 初始化失败/发送异常同样取消模型订阅；此时用户消息已按规格保留。
- **错误码**：`ErrorCode` 新增 `ASSISTANT_UNAVAILABLE(50300, "AI 助手暂时不可用，请稍后再试", HttpStatus.SERVICE_UNAVAILABLE)`（503 段位，与 `api-convention` 的流式口径一致）。
- **否决方案**：
  - `@PostMapping(produces = text/event-stream)`：建流前 JSON 错误信封会被内容协商成 406（见上）。
  - 直接返回 `Flux<ServerSentEvent<...>>`：Spring MVC 对响应式返回值的错误与提交时序控制不如显式 `SseEmitter` 直观；取消/落库/终止帧去重仍需手写，收益低。
  - 用 WebFlux 重写该端点：与项目 MVC 单栈及 `@RestControllerAdvice` 约定不一致，改动面过大。
  - 同步阻塞返回完整回复再包装 SSE：退化为非流式，违反规格。

### D3 数据模型与 Flyway 迁移（V9）

- **迁移文件**：`backend/src/main/resources/db/migration/V9__create_assistant_conversations_and_messages.sql`。
  - 编号避开未实施的 `add-direct-messages` 计划的 `V8`；两 change 表名互不冲突（对方为 `conversations`/`messages`，本 change 为 `assistant_*`）。
  - 遵循 `database-convention`：雪花 `BIGINT` 主键、无物理外键、非空引用列带索引、枚举 `VARCHAR + CHECK`、软删除 `deleted_at`、长文本 `TEXT` 无默认值无索引、单表索引 ≤ 5（含主键）、索引注释写明服务的查询、`DATETIME(3)` 时间列由数据库默认值与 `ON UPDATE` 写入、`version` 乐观锁列。

```sql
CREATE TABLE assistant_conversations
(
    id              BIGINT      NOT NULL COMMENT '雪花主键，应用生成',
    user_id         BIGINT      NOT NULL COMMENT '归属用户 users.id，无物理外键',
    last_message_at DATETIME(3) NOT NULL COMMENT '最近一条消息写入时刻，由 service 用注入的 Clock 写入',
    created_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    deleted_at      DATETIME(3) NULL COMMENT '软删除时间，业务读取过滤 deleted_at IS NULL',
    version         INT         NOT NULL DEFAULT 0 COMMENT '乐观锁版本，由 JPA 维护',
    PRIMARY KEY (id),
    -- 服务查询：按用户取最近活跃未删除会话
    -- WHERE user_id = ? AND deleted_at IS NULL ORDER BY last_message_at DESC, id DESC LIMIT 1
    KEY idx_assistant_conversations_user_latest (user_id, last_message_at, id)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci COMMENT 'AI 助手会话';

CREATE TABLE assistant_messages
(
    id              BIGINT      NOT NULL COMMENT '雪花主键，应用生成',
    conversation_id BIGINT      NOT NULL COMMENT '所属会话 assistant_conversations.id，无物理外键',
    role            VARCHAR(16) NOT NULL COMMENT 'user / assistant',
    content         TEXT        NOT NULL COMMENT '消息正文：用户输入 1-500 字；助手回复长度由模型决定',
    created_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    deleted_at      DATETIME(3) NULL COMMENT '软删除时间，业务读取过滤 deleted_at IS NULL',
    version         INT         NOT NULL DEFAULT 0 COMMENT '乐观锁版本，由 JPA 维护',
    PRIMARY KEY (id),
    -- 服务查询：按会话取最近 N 条（窗口裁剪）与最近 50 条（最近会话恢复），倒序查后反转
    -- WHERE conversation_id = ? AND deleted_at IS NULL ORDER BY created_at DESC, id DESC LIMIT ?
    KEY idx_assistant_messages_conversation_created (conversation_id, created_at, id),
    CONSTRAINT ck_assistant_messages_role CHECK (role IN ('user', 'assistant'))
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci COMMENT 'AI 助手消息';
```

- **实体**（`entity/`，均 `extends BaseEntity`，不重复声明公共列）：
  - `AssistantConversationEntity`：`Long userId`、`Instant lastMessageAt`。
  - `AssistantMessageEntity`：`Long conversationId`、`AssistantMessageRole role`（`@Convert` 存可读值 `user`/`assistant`，配 `AssistantMessageRoleConverter` 沿用 `NotificationTypeConverter` 风格）、`String content`（`@Column(nullable = false, columnDefinition = "TEXT")`，与 `PostEntity` 的 `columnDefinition` 用法同风格）。
- **仓库层**（`repository/`，沿用 `NotificationStore` / `JpaNotificationStore` + 两个 JpaRepository 的模式）：
  - `AssistantStore` 接口 + `JpaAssistantStore` 实现 + `AssistantConversationJpaRepository`、`AssistantMessageJpaRepository`。
  - 行为：`insertConversation`（雪花 ID、`version=0`、`saveAndFlush` 后回填 `createdAt`/`updatedAt`/`version`，与 `JpaNotificationStore.insert` 一致）；`findOwnedConversation(id, userId)`（带 `deletedAt IS NULL`）；`findLatestConversation(userId)`（按 `lastMessageAt DESC, id DESC` 取 1）；`touchConversation(id, userId, Instant)`（`@Modifying UPDATE` 更新 `last_message_at`，不触发实体乐观锁；同一会话并发发送时后写覆盖先写，接受为已知限制）；`insertMessage`（同回填模式）；`findRecentMessages(conversationId, limit)`（倒序 `LIMIT` 后在内存反转为时间正序；同毫秒按 `id DESC` 取出→反转后稳定）。
  - 组合事务：`saveAssistantReply(conversationId, userId, AssistantMessageEntity reply, Instant now)` 在一个 `@Transactional` 内插入助手消息并 `touchConversation`。准备阶段（新会话 + 用户消息 + touch + 读窗口）由 service 的 `@Transactional prepareTurn` 覆盖多个 store 调用（store 的 `@Transactional` 默认 `REQUIRED` 加入同一事务）。
- **时间来源**：`last_message_at` 与用户/助手消息的可见顺序依赖数据库 `created_at`（`DATETIME(3)`）；service 只给 `last_message_at` 传入 `clock.instant()`，保证测试可注入 `MutableClock`（与 `NotificationService` 同口径）。不写 `Instant.now()`。
- **否决方案**：
  - Redis / 内存存上下文：与「MySQL 持久化、重启可恢复」决策冲突；内存存多实例不可共享。
  - 复用未来 `add-direct-messages` 的 `conversations/messages` 表：跨 change 耦合且语义（私信）不同；独立 `assistant_*` 表无冲突。
  - 每用户单会话（`user_id` 唯一）：无法支持「新对话」（规格要求新会话成为最近会话）。

### D4 最近会话接口与上下文窗口

- **`GET /api/assistant/conversations/latest`**：
  - `@CookieValue` + `viewers.writerId(accessToken)`（40100/40300/42300 由既有认证链产生）。
  - service：查 `findLatestConversation(userId)`；无会话返回 `null`；有则 `findRecentMessages(id, 50)` 映射为 `AssistantConversationResponse(id: String, messages: List<AssistantMessageResponse>)`。
  - `AssistantMessageResponse(String id, String role, String content, String createdAt)`：键集合恰为四项，`id` 与 `createdAt` 为字符串，`createdAt` 用 ISO-8601 字符串（与既有 `CommentResponse`/`NotificationResponse` 的 `String createdAt` 口径一致，service 用 `Instant.toString()` 或现有格式化工具）。
  - Controller 返回 `ApiResponse.ok(data)`；`data` 为 `null` 时保留 JSON `data:null`。
  - 软删除过滤：会话与消息查询均带 `deleted_at IS NULL`。
- **上下文窗口**：
  - `AssistantChatService` 在保存当前用户消息后，调用 `findRecentMessages(conversationId, contextWindowSize)`（默认 20，配置来自 `AssistantProperties`）；映射为 `AssistantPromptMessage`（正序，role 分别为 `USER`/`ASSISTANT`）；在开头插入 `AssistantPromptMessage(SYSTEM, AssistantPrompts.SYSTEM_PROMPT)`。
  - 更早消息保留在库，不进本次模型调用。不合并连续同角色消息（见风险）。
  - 窗口按消息条数计、不精确计 Token（Out of Scope）。

### D5 契约与 OpenAPI 快照

- `dto/` 新增 record：`AssistantChatRequest`、`AssistantConversationResponse`、`AssistantMessageResponse`、`AssistantStreamEvent`。
- `AssistantController` 用 OpenAPI 注解补齐 springdoc 无法从 `SseEmitter` 推断的形状：
  - `POST /api/assistant/chat`：`@Operation`；`@ApiResponse(responseCode = "200", content = @Content(mediaType = MediaType.TEXT_EVENT_STREAM_VALUE, schema = @Schema(implementation = AssistantStreamEvent.class)))`；并标注 400/401/404/415 的既有统一错误信封（若与现有 controller 注解风格不一致，以保证快照合理为准）。
  - `GET /api/assistant/conversations/latest`：常规 `ApiResponse<AssistantConversationResponse>` 返回类型即可被 springdoc 扫描。
  - 确保 `AssistantStreamEvent` 与 `AssistantConversationResponse` 等进入 `components.schemas`，供前端 `Schema<K>` 派生。
- 生成与校验：
  - `node .harness/scripts/sync-api-contract.mjs` 重写 `docs/api/openapi.json`；
  - `npm --prefix frontend run api:types` 重新生成 `frontend/lib/api-schema.d.ts`；
  - `ApiContractSnapshotTest` 以默认模式比对快照。

### D6 前端服务端取数与同源流式代理

- **流式转发**：`frontend/lib/backend-proxy.ts` 新增 `forwardBackendStream(request, path, options)`：
  - 请求侧与 `forwardBackendRequest` 相同（转发 `content-type`、`cookie`、`x-forwarded-proto`；非 bodyless 时 `await request.text()`）；
  - `fetch(`${BACKEND_URL}${path}`, { method, headers, body, cache: 'no-store', signal: request.signal })`：**不套 5 秒 `AbortSignal.timeout`**，请求中止由 `request.signal` 透传（浏览器断开 → Next 路由取消 → 上游取消）；
  - 上游 `2xx` 且 `content-type` 以 `text/event-stream` 开头：直接返回 `new Response(upstream.body, { status, headers })`，响应头设置 `content-type: text/event-stream; charset=utf-8`、`cache-control: no-cache, no-transform`、`x-accel-buffering: no`，不读 `text()`、不缓冲；
  - 其余响应（400/401/404/415/503 等 JSON 错误信封或非 SSE 2xx）：`await upstream.text()` 后原样返回状态、`content-type`、正文与 `set-cookie`；
  - `fetch` 抛错或上游不可达：复用 `unavailableResponse(...)` → 502/50200 统一 JSON。
  - `forwardBackendRequest` 行为不变。在 `frontend/lib/backend-proxy.test.ts` 追加 `forwardBackendStream` 用例。
- **同源路由**：`frontend/app/api/assistant/chat/route.ts`：`export const dynamic = 'force-dynamic'`；`POST` 调 `forwardBackendStream(request, '/api/assistant/chat')`；`GET`/`PUT`/`PATCH`/`DELETE` 显式导出并复用 `methodNotAllowed()`（Next 默认 405 无响应体，不符合统一信封）。测试 `route.test.ts` 覆盖 POST 转发路径与 405。
- **服务端读取最近会话**：`frontend/lib/assistant.ts`：
  - `getLatestAssistantConversation(accessToken: string): Promise<AssistantConversation | null>` 用 `request<AssistantConversation | null>('/api/assistant/conversations/latest', { headers: { cookie: 'auth_token=' + accessToken } })`；`request` 会解包 `data`（`null` 原样返回）。
  - 类型派生（`lib/api.ts`）：`AssistantMessage = Omit<Payload<'AssistantMessageResponse'>, ...>`（`messages` 数组元素显式声明为完整形状，与 `CommentPage` 先例一致）；`AssistantConversation = Omit<Payload<'AssistantConversationResponse'>, 'messages'> & { messages: AssistantMessage[] }`；`AssistantStreamEvent = Schema<'AssistantStreamEvent'>`（流内事件字段可空性按 schema + 必要显式声明）。
- **页面**：`frontend/app/assistant/page.tsx`：
  - `getCurrentUser()` 非空后，从 `cookies()` 读取 `auth_token`（必有值），`try { conversation = await getLatestAssistantConversation(token) } catch { historyLoadFailed = true; conversation = null }`；不回退为 `redirect`（仅未登录重定向），保证历史读取失败时仍能渲染并发送。
  - 渲染 `<AssistantClient initialConversation={conversation} historyLoadFailed={historyLoadFailed} />`；保留 `AccountBar` 与 `h-dvh` 布局。
  - 新增 `frontend/app/assistant/loading.tsx`：沿用 `app/posts/loading.tsx` 的骨架屏写法（`Skeleton` + 语义令牌），覆盖服务端取数等待。
- **否决方案**：
  - 复用 `forwardBackendRequest`：整体缓冲 + 5 秒超时会截断/伪装失败，SSE 无法工作。
  - 浏览器用 `EventSource`：只支持 GET、无法带 JSON 请求体与自定义头；改用 `fetch` + `ReadableStream` 解析。
  - 浏览器直连后端 URL：违反同源代理与浏览器不直连后端约定（CORS 未开凭证）。

### D7 前端 SSE 解析、聊天状态机与渲染

- **SSE 解析器**（`frontend/lib/assistant.ts`，纯函数便于单测）：
  - `parseAssistantStream(body: ReadableStream<Uint8Array>, onEvent)`（或 async generator）：`TextDecoder('utf-8')` 流式 `decoder.decode(chunk, { stream: true })` 处理多字节跨块；统一 `\r\n`/`\r` 行尾；按空行切分事件块；块内汇总所有以 `data:` 开头的行（去掉一个可选前导空格）并用 `\n` 连接；忽略注释行（`:` 开头）与其他字段；`JSON.parse` 后校验 `type` 属于 `meta/delta/done/error`，未知类型忽略。
  - 若流结束时既未收到 `done` 也未收到 `error`，视为异常中断（抛出/回调错误信号），由状态机展示可读错误提示。
  - 不引入新依赖（不装 `eventsource-parser`）。
- **发送封装**：`sendAssistantChat({ conversationId, content, signal }, onEvent)`：
  - `fetch('/api/assistant/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(conversationId ? { conversationId, content } : { content }), signal })`；
  - 非 2xx：尝试解析统一信封的 `message`，解析失败用通用「请求失败，请稍后再试」，抛 `ApiError`；
  - 2xx 校验 `content-type` 含 `text/event-stream` 后走解析器。
- **`AssistantClient` 重写**（`components/assistant/assistant-client.tsx`，`'use client'`）：
  - Props：`initialConversation: AssistantConversation | null`、`historyLoadFailed?: boolean`；去掉 `placeholderReply` 与 `PLACEHOLDER_REPLY` 导出。
  - 状态：`messages`（初始从 `initialConversation.messages` 映射为 UI 形状 `{ id, role, content }`）、`conversationId`（初始 `initialConversation?.id ?? null`）、`draft`、`isStreaming`、`errorMessage`、`historyLoadFailed`。
  - 发送（trim 非空且非 `isStreaming`）：追加用户消息（trim 后）+ 助手空占位（临时本地 id）；清空输入；`isStreaming=true`；请求携带当前 `conversationId`（新会话时不带字段）。
    - `meta` → 记录 `conversationId`（即使后续出错也保留，下一条续接同一会话）；
    - `delta` → 追加到该条助手消息；
    - `done` → 用 `messageId` 更新消息 id，结束流式；
    - `error` 事件 / 非 2xx / 网络异常 / 流异常中断 → 设置 `errorMessage`（`role="alert"` 区域展示），若助手占位仍为空则移除该占位，若已有部分文本则保留，结束流式并恢复可发送；
    - 结束后用 ref/state 记录最新 `conversationId`，下一次发送携带。
  - 生成期间：发送按钮 `disabled`；Enter 不触发发送；「新对话」按钮 `disabled`。
  - 「新对话」：清空 `messages`、`conversationId=null`、`errorMessage=null`，展示空态；下一条消息不带 `conversationId`。
  - 空态：`messages.length === 0` 且无错误时显示可读提示（如「还没有对话，告诉我你想去哪里旅行吧」）。
  - 历史加载失败：由 `page.tsx` 传入 `historyLoadFailed`，顶部显示 `role="alert"` 可读提示，消息列表为空但输入区可正常发送（发送成功后不清除提示也可，或首次发送时清除；实现选择：保留到用户刷新或点新对话，仅作状态提示）。
  - 渲染：用户气泡 `whitespace-pre-wrap` 纯文本（保留换行）；助手气泡复用 `MarkdownContent`（`@/components/posts/markdown-content`，已内置 `escapeRawHtml` + `safeUrlTransform` 禁用原始 HTML、限制链接协议）放在 `max-w-[80%] rounded-2xl bg-muted px-4 py-2` 容器内，配合 className 约束正文字号；助手占位且内容为空时显示「正在生成…」提示（`text-muted-foreground`）；流式增量期间直接渲染 Markdown。
  - 滚动：`useEffect` 依赖 `messages`（覆盖 delta 内容变化）调 `endRef.current?.scrollIntoView({ block: 'end' })`。
  - 保留既有交互与可访问性：`MAX_INPUT_LENGTH=500`、`MAX_INPUT_HEIGHT=144`、textarea 自适应、Enter 发送 / Shift+Enter 换行 / `isComposing` 防护、`role="log"` + `aria-live="polite"` + `aria-label="对话消息"`、`aria-label="输入消息"`、返回首页 `Link`、`Button` 图标带可见文字、移动端 `h-dvh` 布局；错误与历史失败区域用 `role="alert"`；所有颜色使用令牌、不写 hex/任意值；条件类名用 `cn()`。
  - 卸载清理：`AbortController` 在组件卸载或「新对话」重置时 abort 进行中的请求（生成期间新对话按钮禁用，故仅卸载路径）。
  - 页面脚本文案去掉「本地占位对话，零网络请求」，改为真实助手描述；不引入品牌字面量（需要时从 `lib/brand.ts` 取）。
- **否决方案**：
  - 流式期间显示纯文本、`done` 后切换 Markdown：会闪烁且需双套渲染；现有 `MarkdownContent` 对不完整 Markdown 仍安全（原始 HTML 已转义），统一全程 Markdown 更简单。
  - 用 `EventSource` 或带 `useSyncExternalStore` 的状态库：本页状态单一，`useState` 足够；不引入新依赖。
  - 客户端刷新后从 `/api/.../latest` 拉历史：首屏改由服务端组件取数（与全站 SSR 约定一致，避免首屏空白闪烁），客户端只处理流式交互。

### D8 测试与 E2E 策略

- **后端测试**（TDD，先 RED 后 GREEN）：
  - `AssistantPropertiesTest`：缺失/空白 `apiKey` 构造失败且文案不含原值；`contextWindowSize` 默认 20、`< 1` 拒绝。
  - `AssistantChatServiceTest`（纯单测：Fake `AssistantStore` + Fake `AssistantModelGateway` + `MutableClock` + Reactor `Flux`/`Sinks`）：
    - 空白 / 501 字符（trim 后）/ 非十进制 `conversationId` → `BusinessException(INVALID_PARAM)` + `data.fields`，不写库、不调用网关；
    - 恰好 500 字符 → 正常；
    - 新会话：创建会话、保存 trim 后用户消息、`meta` 首帧、`delta` 拼接等于落库助手消息、`done` 含同一 `conversationId` 与助手 `messageId`、不新增第二个会话；
    - 续接自己会话：`meta.conversationId` 与请求一致、不新增会话；
    - 他人/不存在会话：404/40400，不写消息；
    - 上下文窗口：窗口 20（25+1 条场景）或配置 5：网关收到的列表首项为 `SYSTEM` 且等于 `AssistantPrompts.SYSTEM_PROMPT`，其后为最近 N 条正序 `USER/ASSISTANT`，更早消息仍在 store；
    - 模型抛错 → 发 `meta` 后发 `error(50300, 非空中文，不含异常类名)`，用户消息保留、无助手消息；
    - 模型流正常结束但累计空白 → `error`，不保存空助手消息；
    - 取消（`SseEmitter` 回调/发送异常）→ `dispose` 触发、无 `done`、不落库助手消息；
    - 最近会话：无会话返回 null；首轮后返回 user+assistant 正序；60 条返回最近 50 条且正序。
  - `JpaAssistantStoreTest`（`@SpringBootTest` + `DatabaseReset`，沿用 `JpaNotificationStoreTest` 模式）：雪花 id、`createdAt` 回填、`findLatestConversation` 排序（`last_message_at DESC, id DESC`）、`findRecentMessages` 倒序 limit 后正序、`deleted_at` 过滤、归属隔离查询、`saveAssistantReply` 事务。
  - `AssistantControllerTest`（`@SpringBootTest` + `@AutoConfigureMockMvc` + `@TestConfiguration` 提供 `@Primary` Fake `AssistantModelGateway`，沿用 `HomeRankingCacheIntegrationTest` 的替身方式；测试配置 `application.yml` 注入 `app.assistant.api-key: test-key`）：
    - 401/423（无/坏凭证、锁定账号）、415（`text/plain`）、400（空白、501 字、非法 `conversationId`，`data.fields` 形状与顶层 `message` 非空）、404（他人/不存在会话）均返回统一 JSON 信封且未建立 SSE；
    - 200：`Content-Type: text/event-stream`，`MockMvc` 异步派发读取帧序列，解析 `data:` JSON 断言 `meta` → `delta` → `done` 顺序与 `conversationId/messageId` 为字符串；
    - 模型失败/空输出：流内 `error` 帧（50300）+ 无助手消息落库（经真实 store 或接口验证）；用户消息保留；
    - `GET /latest`：未登录 401；无会话 `{code:0,data:null}`；消息项键集合恰为 4 项。
    - 若 `Accept` 头为 `application/json` 请求聊天端点，建流前错误仍为 JSON 信封（回归 `produces` 陷阱）。
  - `GlobalExceptionHandlerTest` / `ErrorCode`：如已有通用错误码段位断言，补充 `ASSISTANT_UNAVAILABLE` 的 503→50300 映射。
  - `ApiContractSnapshotTest`：更新快照后通过。
- **前端测试**：
  - `lib/assistant.test.ts`：SSE 解析器（多字节 UTF-8 跨 chunk、`\r\n`、多 `data:` 行、注释行、未知事件、无 `done` 的异常中断）；`sendAssistantChat`（POST 方法/头/体、新会话不携带 `conversationId`、有会话时携带、非 2xx 解析信封 `message`、非 SSE content-type 报错、onEvent 顺序）；`getLatestAssistantConversation`。
  - `lib/backend-proxy.test.ts`：追加 `forwardBackendStream` 用例（流式透传不经 `text()` 缓冲——读取 response.body 首块在流关闭前可读；非 SSE 错误 JSON 原样透传状态与正文；上游不可达 502/50200；cookie/content-type 转发；`signal` 传递）。
  - `app/api/assistant/chat/route.test.ts`：POST 转发到正确路径并返回流；GET/PUT/PATCH/DELETE 返回 405 统一信封。
  - `components/assistant/assistant-client.test.tsx`（重写，`fetch` 用 `ReadableStream` 夹具或 mock `lib/assistant` 发送封装）：空态、历史渲染、Markdown/HTML 转义、用户换行、发送乐观追加与清空输入、delta 增量、done 后恢复、第二次发送携带 meta 返回的会话 id、生成期间按钮禁用且 Enter 不发送、空白不发送、新对话清空并下次不带 id、非 2xx 错误 `role="alert"` 且保留消息、流内 error 保留部分文本、流异常中断报错、历史加载失败提示且仍可发送、500 字上限、IME/键盘/自适应高度/role=log。
  - `app/assistant/page.test.tsx`：既有 401/403/423/502 重定向断言更新（`/me` 之后若已登录才调 `/api/assistant/conversations/latest`，需 mock 两次 fetch）；新增：携带 `cookie: auth_token=...` 调 latest；`data:null` 传入空历史；latest 失败（抛错 / 500）不重定向、渲染失败提示标记并仍可发送；确认 `AccountBar` 与 `h-dvh` 布局保留。
- **E2E**（`tests/e2e/ai-assistant.real.spec.ts` 重写与 `tests/e2e/README.md` 说明）：
  - 保留真实后端断言：未登录访问 `/assistant` 重定向登录页、登录后进入对话页、入口与布局（桌面 1400 / 移动 390）、输入上限 500、Enter/Shift+Enter/IME、多行自适应、滚动到最新、`role="log"` 等。
  - 发送与流式渲染：用 `page.route('**/api/assistant/chat', ...)` 返回确定性 SSE（`meta` → 多个 `delta` → `done`；另测 `error` 帧与非 2xx 信封），验证浏览器逐步渲染、生成期间禁用、新对话与错误态。`/api/assistant/conversations/latest` 是 Next 服务端取数，浏览器路由拦截不到；用例在测试内注册/登录一个新账号（无历史会话）或直接断言空态，不伪造服务端取数结果。
  - 在文件头与 `tests/e2e/README.md` 注明：该用例只验证浏览器侧流式渲染契约，不验证真实模型输出；真实模型受账号、成本与不确定性限制，不在 E2E 断言范围内。
  - `e2e` 门禁当前为空数组，不改门禁配置（测试资产变更且不改门禁，符合流程规则）。

### D9 文档与 ADR

- 新增 ADR：`docs/decisions/0013-assistant-sse-streaming.md`（沿用 `.harness/templates/adr.md` 与既有 ADR 的风格），记录：SSE 作为统一 JSON 信封的受控例外、`SseEmitter` 形态与 `produces` 陷阱、上下文窗口策略与持久化表、失败不落库与取消语义、`ChatClient` 自建以隔离全局工具，以及被否决方案（`EventSource`、Redis 上下文、直接注入 `ChatClient.Builder`、`Flux` 返回）。同步更新 `docs/decisions/README.md` 索引新增 0013 行（目录中已有未登记在 README 的 0012，实施时可顺带补一行索引，不改变行为）。
- 归档时更新 `openspec/specs/homepage-ai-entry/spec.md` 的 `Purpose`（现描述「纯前端骨架/占位应答」已不准确）：按 OpenSpec 说明，既有能力的 Purpose 需在主 spec 直接更新，归档合并后同步修改。
- `docs/specs/homepage/ai-assistant-entry.md`（旧设计文档）在实施时加一段指向已归档的 `assistant-chat` 能力说明，避免读者仍按占位设计理解。

## Risks / Trade-offs

- [模型服务不稳定、限流或延迟高] → 建流后错误以受控 `error` 帧呈现（50300）、不落库助手消息、保留用户消息可重试；不做自动重试以免放大失败；单测/Gateway 替身不依赖真实模型，CI 不受外部服务波动影响。
- [千问兼容模式的模型差异与配置口径] → 默认选 `qwen-plus`；部分 qwen3 系默认开启思考，流内可能返回 `reasoning_content`，而 Spring AI 1.0.0 只消费 `content`（当前未暴露 `enable_thinking` 等 `extra-body`），接入真实 Key 前先实测确认 `content` 非空且可流式输出；`AI_BASE_URL` 不带尾部 `/v1`（见 D1）；百炼 API Key 与地域绑定（跨地域 401）、限流（429）等上游错误统一走 `onError` → `error(50300)`，不破坏契约。
- [Spring AI 自动配置把 MCP 工具挂到全局 `ChatClient.Builder`] → `SpringAiAssistantModelGateway` 从 `ChatModel` 自建 `ChatClient`，不走全局 Builder；规格与单测断言网关输入只有 `SYSTEM` + 窗口消息，评审重点核对无 `ToolCallbackProvider` 参与。
- [在 `@PostMapping` 写 `produces=text/event-stream` 会使建流前 JSON 错误变成 406] → 映射不声明 `produces`，改用 `ResponseEntity<SseEmitter>` 显式设置 `Content-Type: text/event-stream`；Controller 测试覆盖 400/401/404/415 返回 JSON 信封。
- [同源代理或反向代理缓冲导致流式退化为一次性输出] → Next 路由直接返回 `upstream.body`、设置 `Cache-Control: no-cache, no-transform` 与 `X-Accel-Buffering: no`；E2E 用 `page.route` 验证浏览器侧增量渲染；部署反代需关闭响应缓冲（记录在 ADR 运维注意项）。
- [客户端断开与服务端取消在测试环境的可观测性有限] → `SseEmitter` 回调 + 终止标记 + `Disposable.dispose()`；单测用可控 `Flux`/`Sinks` 验证取消不落库；真实网络断连依赖容器行为，在 E2E 手工/可用时验证，标为已知边界。
- [`content` 长度口径是 trim 后 500，Bean Validation 的 `@Size` 对原串计数] → `@NotBlank` 在 DTO，长度与十进制解析在 service 用同样式 `FieldViolationPayload` 抛 400；测试覆盖前后空格与 501 字符。
- [测试配置未注入 key 会导致所有 `@SpringBootTest` 启动失败] → 测试配置 `app.assistant.api-key: test-key` 与主配置 `spring.ai.openai.api-key: ${app.assistant.api-key}` 联动；`AssistantPropertiesTest` 单独覆盖缺失场景（不启动 Spring 上下文）。
- [首次拉取 `spring-ai-starter-model-openai` 依赖需要网络] → 首任务先解析依赖/编译验证；复用既有 BOM 1.0.0 不升级 Spring AI 或 Boot。
- [同一会话并发发送（多标签页）导致 `last_message_at` 覆盖或消息交错] → `touchConversation` 用直接 UPDATE 不做乐观锁，避免异步回调抛 409；按 `(created_at, id)` 排序稳定；全局串行化不做（Out of Scope）。
- [失败轮次留下孤立用户消息会进入后续上下文；连续同角色消息可能被部分 OpenAI 兼容端点拒绝] → 规格要求保留用户消息；窗口按原样映射；若上游拒绝，用户收到受控错误，可用「新对话」恢复；后续可做上下文清洗/合并（Out of Scope）。
- [上下文窗口只截断旧消息，不摘要] → 明确为产品取舍；更早消息保留在库，后续可加分页或摘要；窗口大小可配置。
- [模型输出可能很长且无内容审核] → 受 SseEmitter 120 秒超时保护；输出审核与限长不在本 change 范围，记为已知局限。
- [迁移版本与 `add-direct-messages` 的 V8 预留冲突] → 本 change 使用 V9；两 change 表名不同（`assistant_*` vs `conversations/messages`）；先实施者按各自规划编号，若两 change 都在途中不得复用同一版本号。
- [`AI_API_KEY` 缺失或泄漏] → `AssistantProperties` 构造器 fail-fast 且不回显原值；密钥只来自环境变量；日志不打印请求头/密钥；测试只用占位值。

## Migration Plan

1. **部署前配置**：运行环境注入 `AI_API_KEY`（必填；默认路线为千问，填阿里云百炼 API Key，注意 Key 与地域绑定）；可选 `AI_BASE_URL`（默认 `https://dashscope.aliyuncs.com/compatible-mode`，**不要带尾部 `/v1`**）、`AI_MODEL`（默认 `qwen-plus`）、`ASSISTANT_CONTEXT_WINDOW_SIZE`。缺失 `AI_API_KEY` 时新版本后端拒绝启动（与 `AUTH_JWT_SECRET` 同口径），属于部署前的显式检查项。
2. **发布后端**：Flyway 自动应用 `V9`（仅新增 `assistant_conversations` 与 `assistant_messages` 两张表，不修改既有表，向后兼容）；新端点 `/api/assistant/**` 上线；既有端点行为不变。
3. **同步契约**（与后端同提交）：`node .harness/scripts/sync-api-contract.mjs` 更新 `docs/api/openapi.json`；`npm --prefix frontend run api:types` 生成 `frontend/lib/api-schema.d.ts`。
4. **发布前端**：`/assistant` 升级为真实对话页，新增同源代理 `/api/assistant/chat` 与 `loading.tsx`。
5. **验证**：`node .harness/gates/check.mjs`、`openspec validate --all --strict`、后端与前端全量测试、E2E（环境允许时）；若提供真实百炼 `AI_API_KEY`，手工在 `/assistant` 发一条消息确认经千问返回流式回复（不在自动化门禁内，自动化测试不访问真实模型）。
6. **回滚**：
   - 前端可直接回滚到占位版（旧版不调用新端点），后端新表闲置无影响；
   - 后端回滚到旧版本后 `assistant_*` 表保留（旧代码不读写）；如需清理数据，须经明确授权后人工 `DROP`（不可逆）；
   - 环境变量 `AI_API_KEY` 保留不影响旧版本；
   - `docs/api/openapi.json` 与前端类型随代码回滚。
7. **归档**：合并三份 delta 规格；在主 spec 更新 `homepage-ai-entry` 的 Purpose；提交 ADR 0013 并更新 `docs/decisions/README.md` 索引；按子仓库先提交推送、顶层再更新子模块指针的顺序完成收尾。

## Open Questions

无（所有影响规格、方案与任务拆分的决策已在本文件确定）。
