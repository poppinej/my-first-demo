# Tasks

## 1. 后端依赖与助手配置

- [x] 1.1 在 `backend/pom.xml` 添加 `org.springframework.ai:spring-ai-starter-model-openai`（版本由既有 `spring-ai-bom:1.0.0` 管理），运行 `mvn -f backend/pom.xml -q -DskipTests dependency:resolve` 确认依赖拉取成功（首次需联网）。
- [x] 1.2 在 `backend/src/main/resources/application.yml` 增加 `spring.ai.openai.*` 与 `app.assistant.*`：`spring.ai.openai.base-url: ${AI_BASE_URL:https://dashscope.aliyuncs.com/compatible-mode}`（默认千问 OpenAI 兼容模式，**不带尾部 `/v1`**；Spring AI 默认在其后拼 `/v1/chat/completions`）、`spring.ai.openai.api-key: ${app.assistant.api-key}`、`spring.ai.openai.chat.options.model: ${AI_MODEL:qwen-plus}`、`app.assistant.api-key: ${AI_API_KEY:}`、`app.assistant.context-window-size: ${ASSISTANT_CONTEXT_WINDOW_SIZE:20}`，并在 `backend/src/test/resources/config/application.yml` 的 `app:` 下追加 `assistant.api-key: test-key`；运行 `mvn -f backend/pom.xml test -Dtest=HealthControllerTest` 确认 Spring 上下文与既有测试仍通过。
- [x] 1.3 [RED] 新增 `backend/src/test/java/com/learn/app/config/AssistantPropertiesTest.java`：覆盖缺失/空白 `api-key` 抛 `IllegalArgumentException` 且消息不回显原值、`context-window-size` 默认 20、`< 1` 抛异常；运行 `mvn -f backend/pom.xml test -Dtest=AssistantPropertiesTest` 确认失败。
- [x] 1.4 [GREEN] 新增 `backend/src/main/java/com/learn/app/config/AssistantProperties.java`（`@ConfigurationProperties(prefix = "app.assistant")` record，构造器 fail-fast），在 `backend/src/main/java/com/learn/app/config/AssistantConfig.java` 用 `@EnableConfigurationProperties(AssistantProperties.class)` 注册；运行 `mvn -f backend/pom.xml test -Dtest=AssistantPropertiesTest` 通过。

## 2. 数据库迁移、实体与仓库层

- [x] 2.1 新增 `backend/src/main/resources/db/migration/V9__create_assistant_conversations_and_messages.sql`（按 design D3：两张表、索引及其服务查询注释、`role` CHECK、`TEXT` 正文无默认无索引），运行 `mvn -f backend/pom.xml test -Dtest=HealthControllerTest` 确认 Flyway 应用与 `ddl-auto=validate` 启动正常。
- [x] 2.2 [RED] 新增 `backend/src/test/java/com/learn/app/repository/JpaAssistantStoreTest.java`（沿用 `JpaNotificationStoreTest` 与 `DatabaseReset` 模式）：覆盖 `insertConversation`/`insertMessage` 回填雪花 id 与时间、`findLatestConversation` 按 `last_message_at DESC, id DESC`、`findRecentMessages` 倒序 `LIMIT` 后正序返回、`deleted_at` 过滤、`findOwnedConversation` 归属隔离、`saveAssistantReply` 同事务插入助手消息并更新 `last_message_at`；运行 `mvn -f backend/pom.xml test -Dtest=JpaAssistantStoreTest` 确认失败。
- [x] 2.3 [GREEN] 新增 `backend/src/main/java/com/learn/app/entity/` 下 `AssistantConversationEntity.java`、`AssistantMessageEntity.java`、`AssistantMessageRole.java`、`AssistantMessageRoleConverter.java`（均 `extends BaseEntity`，字段按 design D3），以及 `backend/src/main/java/com/learn/app/repository/` 下 `AssistantStore.java`、`JpaAssistantStore.java`、`AssistantConversationJpaRepository.java`、`AssistantMessageJpaRepository.java`；运行 `mvn -f backend/pom.xml test -Dtest=JpaAssistantStoreTest` 通过。
- [x] 2.4 在 `backend/src/main/java/com/learn/app/common/ErrorCode.java` 新增 `ASSISTANT_UNAVAILABLE(50300, "AI 助手暂时不可用，请稍后再试", HttpStatus.SERVICE_UNAVAILABLE)`；在 `backend/src/test/java/com/learn/app/common/GlobalExceptionHandlerTest.java` 补充 50300 段位与 503 状态一致的断言，运行 `mvn -f backend/pom.xml test -Dtest=GlobalExceptionHandlerTest` 通过。

## 3. 模型网关与服务层（TDD）

- [x] 3.1 [RED] 新增 `backend/src/test/java/com/learn/app/support/FakeAssistantStore.java`、`backend/src/test/java/com/learn/app/support/FakeAssistantModelGateway.java` 与 `backend/src/test/java/com/learn/app/service/AssistantChatServiceTest.java` 的校验/归属用例（空白、trim 后 501 字、恰好 500 字、非十进制/负号/溢出 `conversationId`、他人/不存在会话 40400 且不写库不调用网关）；运行 `mvn -f backend/pom.xml test -Dtest=AssistantChatServiceTest` 确认失败。
- [x] 3.2 [RED] 在 `AssistantChatServiceTest.java` 追加流式与上下文窗口用例：新会话事件序列（`meta` 首帧含字符串 `conversationId` → `delta` 拼接等于落库助手消息 → `done` 含 `conversationId` 与 `messageId`）、续接既有会话不新增会话、默认窗口 20 与配置 5 的裁剪、网关输入首项为 `AssistantPrompts.SYSTEM_PROMPT` 且其后为时间正序窗口消息、更早消息仍保留在库；运行 `mvn -f backend/pom.xml test -Dtest=AssistantChatServiceTest` 确认失败。
- [x] 3.3 [RED] 在 `AssistantChatServiceTest.java` 追加失败/取消/最近会话用例：网关抛错与空白输出均以 `meta` + `error(50300, 非空中文且不含异常类名)` 结束且不落库助手消息、用户消息保留；`SseEmitter` 记录子类的 `onCompletion`/发送异常触发取消后 `dispose` 且不落库；`getLatestConversation` 无会话返回 null、首轮返回 user+assistant 正序、60 条返回最近 50 条且正序；运行 `mvn -f backend/pom.xml test -Dtest=AssistantChatServiceTest` 确认失败。
- [x] 3.4 [GREEN] 新增 `backend/src/main/java/com/learn/app/service/AssistantPrompts.java`、`AssistantPromptMessage.java`、`AssistantModelGateway.java`（`Flux<String> stream(List<AssistantPromptMessage>)`）与 `AssistantChatService.java` 的 `prepareTurn`（trim 长度校验、十进制解析、归属校验、建会话、保存用户消息、`last_message_at = clock.instant()`、读窗口并组装 prompt）；运行 `mvn -f backend/pom.xml test -Dtest=AssistantChatServiceTest` 确认校验/归属用例通过。
- [x] 3.5 [GREEN] 在 `AssistantChatService.java` 实现流编排（`stream(prepared, emitter)`：`meta`/`delta`/`done`/`error` 发帧、`Schedulers.boundedElastic()` 订阅、累计文本非空白才落库、受控降级文案、`SseEmitter` 的 `onCompletion/onError/onTimeout` 取消与 `AtomicBoolean` 终止标记）与 `getLatestConversation(long userId)`；运行 `mvn -f backend/pom.xml test -Dtest=AssistantChatServiceTest` 全绿。
- [x] 3.6 [RED] 新增 `backend/src/test/java/com/learn/app/service/SpringAiAssistantModelGatewayTest.java`（用假 `ChatModel` 验证 `SYSTEM`/`USER`/`ASSISTANT` 三种角色映射为 Spring AI 消息、首条为 system、返回流文本），运行 `mvn -f backend/pom.xml test -Dtest=SpringAiAssistantModelGatewayTest` 确认失败。
- [x] 3.7 [GREEN] 新增 `backend/src/main/java/com/learn/app/service/SpringAiAssistantModelGateway.java`（构造注入 `ChatModel`，以 `ChatClient.builder(chatModel)` 自建客户端，不注入全局 `ChatClient.Builder`、不注册任何工具），在 `AssistantConfig.java` 中声明 `AssistantModelGateway` bean；运行 `mvn -f backend/pom.xml test -Dtest=SpringAiAssistantModelGatewayTest` 通过。
- [x] 3.8 运行 `mvn -f backend/pom.xml -q spotless:apply` 与 `mvn -f backend/pom.xml test -Dtest=AssistantChatServiceTest,SpringAiAssistantModelGatewayTest,JpaAssistantStoreTest,AssistantPropertiesTest` 确认新增服务层测试全绿且格式统一。

## 4. 控制器、OpenAPI 契约与派生类型

- [x] 4.1 [RED] 新增 `backend/src/test/java/com/learn/app/controller/AssistantControllerTest.java`（`@SpringBootTest` + `@AutoConfigureMockMvc` + `@TestConfiguration` 提供 `@Primary` Fake `AssistantModelGateway`，沿用 `HomeRankingCacheIntegrationTest` 模式；覆盖 401/423/415/400/404 统一 JSON 信封且无 SSE、200 SSE 事件序列（MockMvc 异步派发）、`Accept: application/json` 下建流前错误仍为 JSON、流内 error 帧与用户消息保留且无助手消息、`GET /api/assistant/conversations/latest` 未登录 401 / 无会话 `data:null` / 消息项键集合恰为四项）；运行 `mvn -f backend/pom.xml test -Dtest=AssistantControllerTest` 确认失败。
- [x] 4.2 [GREEN] 新增 `backend/src/main/java/com/learn/app/controller/AssistantController.java`（`@PostMapping(value = "/chat", consumes = MediaType.APPLICATION_JSON_VALUE)` 返回 `ResponseEntity<SseEmitter>` 并显式设置 `Content-Type: text/event-stream` 与 `Cache-Control: no-cache`；`GET /api/assistant/conversations/latest` 返回 `ApiResponse<AssistantConversationResponse>`）与 `backend/src/main/java/com/learn/app/dto/` 下 `AssistantChatRequest.java`、`AssistantConversationResponse.java`、`AssistantMessageResponse.java`、`AssistantStreamEvent.java`；运行 `mvn -f backend/pom.xml test -Dtest=AssistantControllerTest` 全绿。
- [x] 4.3 在 `AssistantController` 与 DTO 补 OpenAPI 注解（`@Operation`、`@ApiResponse(content = text/event-stream, schema = AssistantStreamEvent)` 等）；先运行 `mvn -f backend/pom.xml test -Dtest=ApiContractSnapshotTest` 确认快照漂移失败（RED），再执行 `node .harness/scripts/sync-api-contract.mjs` 重写 `docs/api/openapi.json` 并重跑通过（GREEN）。
- [x] 4.4 执行 `npm --prefix frontend run api:types` 重新生成 `frontend/lib/api-schema.d.ts`，确认生成文件包含 `AssistantStreamEvent`、`AssistantConversationResponse`、`AssistantMessageResponse`、`AssistantChatRequest`；运行 `npm --prefix frontend run typecheck` 通过。
- [x] 4.5 运行 `mvn -f backend/pom.xml -q spotless:check` 与 `mvn -f backend/pom.xml test` 确认后端全量测试与格式检查通过。

## 5. 前端流式代理、解析器与取数（TDD）

- [x] 5.1 [RED] 在 `frontend/lib/backend-proxy.test.ts` 追加 `forwardBackendStream` 用例（SSE 流式透传且不经 `text()` 缓冲、响应头 `cache-control` / `x-accel-buffering`、非 SSE 错误 JSON 透传状态与正文、上游不可达 502/50200、`cookie`/`content-type` 转发、`request.signal` 传递）；运行 `npm --prefix frontend run test:unit -- lib/backend-proxy.test.ts` 确认失败。
- [x] 5.2 [GREEN] 在 `frontend/lib/backend-proxy.ts` 新增 `forwardBackendStream`（按 design D6），保持 `forwardBackendRequest` 行为不变；运行 `npm --prefix frontend run test:unit -- lib/backend-proxy.test.ts` 通过。
- [x] 5.3 [RED] 新增 `frontend/app/api/assistant/chat/route.test.ts`（POST 转发到 `/api/assistant/chat` 并返回流式响应，GET/PUT/PATCH/DELETE 返回 405 统一信封）；运行 `npm --prefix frontend run test:unit -- app/api/assistant/chat/route.test.ts` 确认失败。
- [x] 5.4 [GREEN] 新增 `frontend/app/api/assistant/chat/route.ts`（`export const dynamic = 'force-dynamic'`、POST 调 `forwardBackendStream(request, '/api/assistant/chat')`、其余方法显式导出 `methodNotAllowed()`）；运行 `npm --prefix frontend run test:unit -- app/api/assistant/chat/route.test.ts` 通过。
- [x] 5.5 [RED] 新增 `frontend/lib/assistant.test.ts`（SSE 解析：UTF-8 多字节跨块、`\r\n`、多 `data:` 行、注释行、未知事件忽略、无 `done` 的异常中断；`sendAssistantChat`：POST 头与体、新会话省略 `conversationId`、非 2xx 解析信封 `message`、非 SSE content-type 报错；`getLatestAssistantConversation` 成功/`null`/错误）；运行 `npm --prefix frontend run test:unit -- lib/assistant.test.ts` 确认失败。
- [x] 5.6 [GREEN] 在 `frontend/lib/api.ts` 增加 `AssistantMessage`、`AssistantConversation`、`AssistantStreamEvent` 派生类型；新增 `frontend/lib/assistant.ts` 实现 `parseAssistantStream`、`sendAssistantChat`、`getLatestAssistantConversation`；运行 `npm --prefix frontend run test:unit -- lib/assistant.test.ts` 通过。

## 6. 前端对话页与组件（TDD）

- [x] 6.1 [RED] 重写 `frontend/components/assistant/assistant-client.test.tsx` 用例（空态、历史消息渲染、助手 Markdown 与 `<script>` 转义、用户消息保留换行、发送后乐观追加/清空输入/增量渲染/done 恢复、第二次发送携带 `meta` 返回的 `conversationId`、生成期间发送与新对话按钮禁用且 Enter 不发送、空白不发送、新对话清空且下次请求不带 `conversationId`、非 2xx 错误 `role="alert"` 且消息保留、流内 error 保留部分文本、流异常中断提示、历史加载失败提示且仍可发送、500 字上限、IME/Enter/Shift+Enter/自适应高度/`role="log"`）；运行 `npm --prefix frontend run test:unit -- components/assistant/assistant-client.test.tsx` 确认失败。
- [x] 6.2 [GREEN] 重写 `frontend/components/assistant/assistant-client.tsx`（新 props、状态机、`MarkdownContent` 渲染助手消息、错误与空态与历史失败提示、新对话、自动滚动、卸载 abort、可访问性与令牌样式）；运行 `npm --prefix frontend run test:unit -- components/assistant/assistant-client.test.tsx` 通过。
- [x] 6.3 [RED] 更新 `frontend/app/assistant/page.test.tsx`（mock `/api/auth/me` 与 `/api/assistant/conversations/latest` 两次取数：断言 cookie 转发、未登录不调 latest、`data:null` 传入空历史、latest 失败不重定向并传失败标记、既有 401/403/423/502 重定向保持不变），运行 `npm --prefix frontend run test:unit -- app/assistant/page.test.tsx` 确认失败。
- [x] 6.4 [GREEN] 修改 `frontend/app/assistant/page.tsx`（服务端读取最近会话、失败降级传 props、保留 `AccountBar` 与 `h-dvh`）并新增 `frontend/app/assistant/loading.tsx` 骨架页（沿用 `app/posts/loading.tsx` 风格）；运行 `npm --prefix frontend run test:unit -- app/assistant/page.test.tsx` 通过。
- [x] 6.5 前端整体质量验证：先用 prettier 格式化改动文件（`npm --prefix frontend exec -- prettier --write ...`），再运行 `npm --prefix frontend run format:check`、`run typecheck`、`run lint`、`run test:unit` 全部通过。

## 7. E2E 与文档

- [x] 7.1 更新 `tests/e2e/ai-assistant.real.spec.ts`：保留真实后端的登录门禁、入口与布局、输入上限/键盘/IME/自适应/响应式断言；发送链路改用 `page.route('**/api/assistant/chat', ...)` 返回确定性 SSE（增量渲染、生成期间禁用、新对话、流内 error 与非 2xx 错误态、Markdown 安全渲染），以新账号或空历史断言空态；在文件头与 `tests/e2e/README.md` 注明仅模拟浏览器侧流式渲染契约、不验证真实模型；运行 `npx playwright test tests/e2e/ai-assistant.real.spec.ts --config playwright.real.config.ts`（环境不满足时至少运行 `npx playwright test --list` 通过收集）。
- [x] 7.2 新增 `docs/decisions/0013-assistant-sse-streaming.md`（按 `.harness/templates/adr.md`，记录 SSE 受控例外、`SseEmitter` 与 `produces` 陷阱、上下文窗口与表设计、失败不落库与取消、自建 `ChatClient` 隔离工具、否决方案、反代缓冲注意项），并在 `docs/decisions/README.md` 索引表新增 0013 行（可顺带补齐 0012）；对照模板人工核对章节齐全。
- [x] 7.3 在 `docs/specs/homepage/ai-assistant-entry.md` 增加一段状态说明（占位设计已由本 change 的真实流式对话取代，指向归档后的 `assistant-chat` 能力）；人工核对措辞与规格一致。
- [x] 7.4 门禁与规格终检：确认运行 `node .harness/scripts/sync-api-contract.mjs` 与 `npm --prefix frontend run api:types` 后无额外 diff；运行 `node .harness/gates/check.mjs` 退出码为 0，且 `openspec validate --all --strict` 全部通过。

## Workflow follow-up

- 按项目评审要求执行代码评审，确保无 Critical / High 问题后再归档。
- 按子仓库先行顺序提交并推送：`backend/`、`frontend/` 分别提交并推送到各自 `main`，再在顶层提交子模块指针与 `docs/`、`openspec/` 变更。
- 运行 `openspec archive add-assistant-chat` 合并三份 delta 规格。
- 归档后更新 `openspec/specs/homepage-ai-entry/spec.md` 的 Purpose（去掉「纯前端骨架/占位应答」的旧描述），再运行 `openspec validate --all --strict` 确认通过。
