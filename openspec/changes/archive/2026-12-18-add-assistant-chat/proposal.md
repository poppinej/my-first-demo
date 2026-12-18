## Why

首页 AI 助手入口目前只通往 `/assistant` 的纯前端占位对话：发送后本地追加固定文案「（AI 回复能力即将上线）」，不产生任何网络请求，刷新即清空，用户拿不到真实帮助。

现在要做：站点内容与账号体系已就绪，`/assistant` 已有服务端登录门禁与完整的输入交互骨架，Spring AI BOM 1.0.0 也已随 MCP Server 接入并验证可运行；把占位对话升级为真实对话只差「后端流式聊天 + 多轮上下文持久化 + 前端流式渲染」这一层。继续推迟会让首页 AI 入口长期停在占位状态，也无法验证 ChatClient 流式链路在本项目技术栈下是否可用。

## What Changes

- 后端新增 AI 对话能力：
  - 引入 `spring-ai-starter-model-openai`（复用 Spring AI BOM 1.0.0），通过环境变量配置 OpenAI 兼容端点（`AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL`，默认指向阿里云百炼千问 OpenAI 兼容模式，`AI_BASE_URL` 不带尾部 `/v1`），固定系统提示词定义 WanderChina 旅行助手角色；`AI_API_KEY` 必填，缺失时拒绝启动（与 `AUTH_JWT_SECRET` 同口径）。
  - 新增 `POST /api/assistant/chat`：登录用户发送消息，响应 `text/event-stream`，依次输出 `meta` / `delta` / `done` / `error` 事件；建流前的认证、校验与归属错误仍返回统一 JSON 错误信封。
  - 新增 `GET /api/assistant/conversations/latest`：返回当前用户最近一次会话及该会话最近 50 条消息（按时间正序）；无会话时 `data` 为 `null`。
  - 新增 MySQL 持久化：`assistant_conversations` 与 `assistant_messages` 两张表（Flyway `V9`，避开未实施的 `add-direct-messages` 占用的 `V8`）；会话按登录用户隔离；每次发送取包含本次用户消息在内的最近 N 条（N 默认 20，可配置）作为模型上下文窗口，更早消息不送模型但仍保留在库中。
  - 新增错误码 `ASSISTANT_UNAVAILABLE`（`50300`），模型调用失败时以 `error` 事件下发受控文案，不泄漏异常细节。
  - 更新 OpenAPI 契约快照与前端派生类型。
- 前端 `/assistant` 升级为真实聊天窗口：
  - 新增同源流式代理 `POST /api/assistant/chat`（以流透传 SSE，不做整体缓冲、不套用 5 秒超时）；页面服务端读取最近会话历史作为首屏数据。
  - 发送后追加用户消息与流式助手占位，随 `delta` 增量渲染，`done` 收尾；支持空态、加载失败与流式错误态。
  - 新增「新对话」按钮：清空当前视图并在下一条消息创建新会话；进入页面时自动恢复最近会话。
  - 保留既有交互：500 字上限、Enter 发送 / Shift+Enter 换行、IME 组合防护、多行自适应高度、自动滚动、移动端 `h-dvh` 布局与键盘可达性。
  - 助手回复按 Markdown 渲染并复用 `lib/markdown.ts` 的转义与 URL 白名单规则；用户消息按纯文本呈现。
  - 重写受影响的单元测试并同步更新真实 E2E 用例。
- 规格修订：`api-convention` 增加 `text/event-stream` 流式端点的受控例外口径；`homepage-ai-entry` 用真实流式对话替换「本地占位对话」要求。

**Out of Scope（不做）**

- 多会话管理 UI（会话列表、切换、重命名、删除、清空）与更早历史消息的分页浏览；本 change 只支持「恢复最近会话」与「新对话」。
- 停止生成、重新生成、编辑已发消息、附件、语音、建议问题。
- 模型工具调用与站内数据检索（RAG）：不挂 `@Tool`，不调用 MCP 工具。
- 匿名访问与配额限流系统；仅登录用户可用。
- 提示词运营后台与内容审核系统。

## Capabilities

### New Capabilities

- `assistant-chat`: AI 助手对话能力——登录用户经 SSE 流式发送消息并接收增量回复、多轮上下文窗口裁剪、会话与消息的 MySQL 持久化、按用户隔离与模型失败降级口径。

### Modified Capabilities

- `homepage-ai-entry`: 对话页从「本地占位对话（零网络请求）」改为「真实流式对话」：最近会话恢复、流式渲染、新对话、空态/错误态与 Markdown 呈现，原占位应答要求移除。
- `api-convention`: 为声明 `text/event-stream` 的流式端点补充成功响应与错误口径的受控例外（不再要求所有 `/api/**` 成功响应都是 JSON 信封）。

## Impact

- 后端：`backend/pom.xml`（新增 `spring-ai-starter-model-openai`）、`application.yml`（`spring.ai.openai.*`、`app.assistant.*`）、`config/`（ChatClient 装配与配置绑定）、`entity/`、`repository/`、`dto/`、`service/`、`controller/AssistantController.java`、`common/ErrorCode.java`、Flyway 迁移 `V9__create_assistant_conversations_and_messages.sql`，以及单元/接口/集成测试。
- 前端：`app/assistant/page.tsx`、`app/assistant/loading.tsx`、`components/assistant/assistant-client.tsx`、`app/api/assistant/chat/route.ts`、`lib/assistant.ts`、`lib/backend-proxy.ts`（新增流式转发）、`lib/api.ts`、`lib/api-schema.d.ts`（重新生成），以及对应单元测试。
- 契约与文档：`docs/api/openapi.json`、`openspec/specs/`（归档时合并）、`tests/e2e/ai-assistant.real.spec.ts` 与 `tests/e2e/README.md`、ADR（SSE 例外与上下文策略）。
- 运行环境：新增环境变量 `AI_API_KEY`（必填；默认路线填阿里云百炼 API Key）、`AI_BASE_URL`（默认 `https://dashscope.aliyuncs.com/compatible-mode`，不带尾部 `/v1`）、`AI_MODEL`（默认 `qwen-plus`）；测试配置注入占位 key 并替换模型网关，不访问真实模型。
- 已知风险：模型回答质量与延迟不由本 change 保证；上下文窗口只截断旧消息、不做摘要；单会话内并发发送不做全局串行化。
