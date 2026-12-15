# Proposal

## Why

后端目前只有面向浏览器的 REST 接口（`/api/**`），没有任何 MCP 能力，本机 AI Agent（Claude Desktop、Cursor、Qoder 等支持 MCP 的客户端）无法发现或调用后端能力。需要先落地一个只读的「获取本地信息」测试工具，在不碰现有业务的前提下验证 Spring AI MCP Server 的装配、SSE 端点与客户端连通性，为后续把真实业务能力暴露为 MCP 工具打底。

现在做的理由：这是最小可运行闭环，依赖版本边界（Spring AI 1.0.x 搭配 Boot 3.4 / JDK 17 只支持 SSE）与端点配置需要实测确认。推迟的代价：后续接入真实工具时仍要重新踩一遍依赖兼容与传输配置的坑。

## What Changes

- 引入 Spring AI 1.0.0（BOM + `spring-ai-starter-mcp-server-webmvc`），在现有后端进程内启用 MCP Server，使用 SSE 传输：事件流端点 `/sse`、消息端点 `/mcp/message`（均不在 `/api/**` 下）。
- 新增只读 MCP 工具 `get_local_info`：无参数，调用后返回固定问候文案「你好 我这边是mcp测试」以及服务端本地信息（主机名、操作系统、JDK 版本、服务器当前时间 ISO-8601 UTC）。
- 通过 `ToolCallbackProvider`（`MethodToolCallbackProvider`）把 `@Tool` 方法注册为 MCP 工具，由 starter 自动转换为 `tools/list` / `tools/call` 的 MCP 工具定义。
- 服务器时间通过注入的 `Clock` 读取，遵守后端「`src/main` 不出现 `Instant.now()`」约定。
- 仅声明工具能力；不注册 MCP resource / prompt。
- 现有 REST 接口、统一响应体、OpenAPI 契约快照与前端行为不变。

## Out of Scope（不做）

- 不做 stdio 传输；不做 Streamable HTTP（Spring AI 1.0.x 不支持，需 Spring Boot 4.x + Spring AI 2.x，属于独立升级，不混进本次以依赖升级为主体的改动）。
- 不做 MCP 端点的鉴权、限流与公网暴露配置。
- 不新增 REST 形式的本地信息接口，不改前端页面。
- 不暴露景点、帖子等业务数据，不提供 MCP resource / prompt / completion 能力。
- 不返回环境变量、用户名、工作目录等可能敏感的本机信息。

## Capabilities

### New Capabilities

- `mcp-local-info`: MCP Server 的 SSE 端点与工具能力声明，`get_local_info` 工具的参数、返回文案与本地信息字段，本地信息安全边界，以及与现有 REST 接口和 OpenAPI 契约互不影响的约束。

### Modified Capabilities

（无）

## Impact

- 依赖：`backend/pom.xml` 增加 `spring-ai-bom:1.0.0`（dependencyManagement）与 `spring-ai-starter-mcp-server-webmvc`（传递引入 MCP Java SDK）。
- 后端：新增 `com.learn.app.mcp` 包（`LocalInfoService`、`LocalInfoResult`）与 `config/McpConfig`；`application.yml` 增加 `spring.ai.mcp.server.*` 配置。
- 测试：新增 `LocalInfoService` 单元测试与 MCP SSE 协议集成测试（`McpSyncClient` 连接随机端口）。
- 契约/文档：MCP 端点不挂在 `/api/**` 下，预期 `docs/api/openapi.json` 与 `frontend/lib/api-schema.d.ts` 不变化（实施时验证 `ApiContractSnapshotTest`）。
- 安全：MCP 端点默认无鉴权，仅用于本地/开发演示；任何对外暴露前需另提 change 设计鉴权。
