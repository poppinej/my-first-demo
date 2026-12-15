# Design

## Context

见 `proposal.md` 的 Why。当前约束：

- `backend/` 为 JDK 17 + Spring Boot 3.4.4 + Maven 单模块，包根 `com.learn.app`，默认端口 8081，已存在 `ClockConfig` 提供 `Clock` Bean（`Clock.systemUTC()`）。
- 现有 HTTP 入口全部是 `@RestController` 的 `/api/**` REST 接口，统一响应体 `{code, message, data}`；`WebConfig` 的 CORS 仅放开 `/api/**`；`ApiContractSnapshotTest` 比对 `/v3/api-docs` 与 `docs/api/openapi.json`。
- 本地 Maven 仓库当前没有 `org.springframework.ai` 依赖，实施时首次拉取需可访问 Maven Central。
- 已核实的版本事实：
  - Maven Central 上 `spring-ai-bom` 存在 `1.0.0` ~ `1.0.9`、`1.1.x`、`2.x`；其中 `spring-ai-starter-mcp-server-webmvc:1.0.0` 基于 Spring Boot 3.4.5 构建，`1.0.1` 起基于 Spring Boot 3.5.0 构建。
  - Spring AI 1.0.9 的 `McpServerProperties` 只有 `stdio` 与 SSE 相关配置（`sse-endpoint` 默认 `/sse`、`sse-message-endpoint` 默认 `/mcp/message`），**没有** `protocol=STREAMABLE` / Streamable HTTP 属性；Streamable HTTP 是 Spring AI 2.x 才有的能力（需 Spring Boot 4.x）。
  - 用户已确认：本次改用 SSE 传输，不升级 Spring Boot。

## Goals / Non-Goals

**Goals:**

- 在现有 8081 后端进程内启用基于 Spring AI 1.0.0 的 MCP Server（WebMVC + SSE），最小改动、可预测、可回滚。
- 暴露一个只读无参工具 `get_local_info`，返回固定问候文案 + 主机名 / 操作系统 / JDK 版本 / 服务器当前时间（ISO-8601 UTC）。
- 仅声明 tools 能力；不影响 `/api/**` 行为与 OpenAPI 契约快照。
- 用「先失败测试再实现」覆盖工具返回内容、字段安全边界与真实 SSE 协议连通性。

**Non-Goals:**

- 不提供 stdio、Streamable HTTP、resource/prompt/completion。
- 不做 MCP 鉴权、限流、HTTPS、公网暴露配置。
- 不新增 REST 接口、不改前端、不改数据库。
- 不把 `get_local_info` 做成可传参（如按类别过滤）的工具。

## Decisions

### D1. 依赖：Spring AI BOM 1.0.0 + `spring-ai-starter-mcp-server-webmvc`

- `backend/pom.xml` 用 `<dependencyManagement>` 导入 `org.springframework.ai:spring-ai-bom:1.0.0`，再引入 `spring-ai-starter-mcp-server-webmvc`（不写版本）。新增属性 `spring-ai.version=1.0.0`。
- 选 `1.0.0` 的理由：该版本按 Spring Boot 3.4.5 构建，与项目 3.4.4 同 minor；`1.0.1+` 按 3.5.x 构建，跨 minor 有兼容风险。BOM 由父 POM 的 dependencyManagement 优先于传递依赖，Boot 传递版本会收敛回 3.4.4。
- 否决：
  - **手写 JSON-RPC + SSE 协议**：需要自己实现 `initialize`、会话、`tools/list`、`tools/call` 与 JSON Schema，超出「简单测试」成本，且后续无法复用 Spring AI 工具生态。
  - **Spring Boot 4.x + Spring AI 2.x 用 Streamable HTTP**：大版本升级波及全部现有功能与门禁，不应混入这个测试性 change。
  - **独立 MCP 服务或 stdio 进程**：现有 REST 与 MCP 可以在同一 WebMVC 进程共存，独立进程增加部署与依赖（DB 自动配置等）复杂度。

### D2. 传输与端点：SSE，保持默认路径

- `spring-ai-starter-mcp-server-webmvc` 在 `stdio=false`（默认）时自动注册 SSE 传输：`GET /sse` 事件流、`POST /mcp/message` JSON-RPC 消息。不设置 `base-url`、不改两个端点默认值，避免落入 `/api/**`（否则会与统一响应体契约、CORS 白名单混淆）。
- `WebConfig` 的 CORS 不扩展到 MCP 端点：MCP 客户端是 Agent 进程而非浏览器，不需要 CORS；浏览器前端仍只走 `/api/**`。
- 否决：
  - **Streamable HTTP**：Spring AI 1.0.x 无此属性（见 Context 核实），不可用。
  - **把 `base-url` 设为 `/api`**：`/api/**` 的契约门禁与统一响应体不适用于 JSON-RPC，必须隔离。
  - **stdio**：与同进程 8081 Web 服务冲突，且需要独立 profile 排除 DataSource 等自动配置。

### D3. 工具定义与返回模型：`com.learn.app.mcp` 包

新增文件：

- `backend/src/main/java/com/learn/app/mcp/LocalInfoResult.java`：`record LocalInfoResult(String message, String hostname, String os, String javaVersion, String serverTime)`。
- `backend/src/main/java/com/learn/app/mcp/LocalInfoService.java`：构造器注入 `Clock`；方法标注 `@Tool(name = "get_local_info", description = "获取后端服务器本地信息：返回问候语、主机名、操作系统、JDK 版本与服务器当前时间")`，无参数。
- 字段取值：
  - `message` 固定 `"你好 我这边是mcp测试"`。
  - `hostname`：`InetAddress.getLocalHost().getHostName()`，任何异常或空白回退 `"unknown"`。
  - `os`：`os.name` + `os.version` 拼接并 trim，空白回退 `"unknown"`。
  - `javaVersion`：`java.version`，空白回退 `"unknown"`。
  - `serverTime`：`clock.instant().toString()`（ISO-8601 UTC，例如 `2026-12-15T00:00:00Z`），遵守后端「时间一律注入 Clock」红线。
- 返回值会被 Spring AI 序列化为 JSON 文本放入 MCP `TextContent`；record 的 5 个组件天然限定输出字段集合，满足安全边界。
- 否决：
  - 直接返回拼好的中文字符串：结构化字段便于客户端/测试断言与后续扩展。
  - 返回 `Map<String, Object>`：字段集合不可控，容易泄漏额外字段，且缺少类型。
  - 返回 `java.net.InetAddress` / `System.getenv()`：包含敏感信息或不可序列化。

### D4. 注册方式：`ToolCallbackProvider` Bean

- 新增 `backend/src/main/java/com/learn/app/config/McpConfig.java`：

  ```java
  @Bean
  ToolCallbackProvider localInfoTools(LocalInfoService localInfoService) {
      return MethodToolCallbackProvider.builder().toolObjects(localInfoService).build();
  }
  ```

- 理由：starter 自动收集 `ToolCallbackProvider` Bean 并转成 MCP tool specification，`@Tool` 的 name/description 与无参 schema 自动映射；后续新增 `@Tool` 方法只需加入 toolObjects 或新建 provider。
- 否决：直接写 `McpServerFeatures.SyncToolSpecification` 低层 API（与 Spring AI `@Tool` 抽象重复，参数 Schema 与调用日志需手工维护）。

### D5. 配置：`application.yml` 增加 `spring.ai.mcp.server`

```yaml
spring:
  ai:
    mcp:
      server:
        name: wanderchina-mcp
        version: ${APP_VERSION:0.0.1-SNAPSHOT}
        type: SYNC
        capabilities:
          tool: true
          resource: false
          prompt: false
          completion: false
```

- 只开 tools 能力，避免在握手时宣告空 resource/prompt/completion。
- 实施核实：MCP Java SDK 0.10.0 的 `ServerCapabilities.Builder` 默认预置 `logging` 能力，Spring AI 1.0.0 无配置可关闭；规格已明确豁免该 SDK 默认能力，集成测试断言 resources/prompts/completions/experimental 为空且 logging 非空。
- `stdio` 保持默认 `false`；SSE 端点保持默认 `/sse` 与 `/mcp/message`。
- `version` 复用已有 `APP_VERSION` 环境变量。

### D6. 测试策略（TDD）

- `backend/src/test/java/com/learn/app/mcp/LocalInfoServiceTest.java`（纯单元测试，不起 Spring）：
  - 固定 `Clock.fixed(Instant.parse("2026-12-15T00:00:00Z"), ZoneOffset.UTC)`。
  - 断言 `message` 等于「你好 我这边是mcp测试」、`serverTime` 等于 `2026-12-15T00:00:00Z`、`hostname`/`os`/`javaVersion` 非空。
  - 用项目现有 Jackson 序列化结果断言 JSON 字段集合恰为 `message, hostname, os, javaVersion, serverTime`（安全边界）。
- `backend/src/test/java/com/learn/app/mcp/McpLocalInfoIntegrationTest.java`（`@SpringBootTest(webEnvironment = RANDOM_PORT)`）：
  - 使用 classpath 中已有的 MCP Java SDK `McpSyncClient` + SSE client transport 连接 `http://localhost:<port>/sse`，完成 `initialize`。
  - 断言 `listTools()` 含 `get_local_info`、描述非空、无入参；`callTool("get_local_info", Map.of())` 的文本 JSON 含固定文案与非空本地信息字段。
  - 断言 `initialize` 后服务器 capabilities 仅声明 tools（resources/prompts 为空）。
  - client 显式关闭，测试加 `@Timeout` 防 SSE 长连接挂起。
  - 实施记录：SSE 为长连接，测试上下文关闭时 Tomcat 优雅停机默认等待活跃请求 30 秒（Surefire 打印 `kill self fork JVM`）；集成测试用 `@SpringBootTest(properties = "server.shutdown=immediate")` 仅在该测试上下文立即停机，不影响生产配置。
  - 说明：MCP SDK client transport 的具体类名/构造器随 1.0.0 传递的 SDK 版本（`mcp` 0.10.0）而定，属于测试写法细节，不影响规格与方案；实施时先查看依赖 classpath 再落测试，若 SDK client 不可用则退化为用 JDK `HttpClient` 验证 SSE 握手与 JSON-RPC，仍保留同一组断言口径。
- 回归：运行既有后端全量测试（含 `ApiContractSnapshotTest`、`HealthControllerTest`）确认真源与 `docs/api/openapi.json` 未变化。
- 门禁：`node .harness/gates/check.mjs`、`mvn -f backend/pom.xml -q spotless:check`、`openspec validate --all --strict`。

## Risks / Trade-offs

- **[首次拉取 Spring AI 依赖需要外网/镜像]** → 实施第一步先解析依赖（`mvn -f backend/pom.xml -DskipTests compile`）；失败则报告阻塞并停止，不改用手写协议降级。
- **[1.0.0 基于 Boot 3.4.5，项目为 3.4.4]** → 父 POM dependencyManagement 收敛 Boot 传递版本到 3.4.4；靠全量后端测试与门禁回归验证；若出现不兼容再评估升 3.4.x 补丁（仅限 patch 级、单独说明）。
- **[SSE 端点默认无鉴权，监听 0.0.0.0]** → 明确仅本地开发/演示；公网暴露需另立 change 增加鉴权与网络边界。
- **[Spring AI 自动配置影响既有 `@SpringBootTest` 用例]** → MCP 自动配置只注册 WebMvc 路由与工具回调，不新增数据源/端口依赖；实施后跑全量后端测试验证；若测试上下文受影响，在测试中显式关闭 `spring.ai.mcp.server.enabled`（仅测试范围）而非改主配置语义。
- **[SSE 集成测试长连接导致测试挂起]** → client 显式 close、`@Timeout` 限时、随机端口避免与 8081 冲突；测试上下文设置 `server.shutdown=immediate` 避免优雅停机等待 SSE 长连接（30 秒）。
- **[工具输出被模型/客户端当作纯文本，字段解析依赖 JSON 序列化器]** → 测试解析 JSON 而非比对原始字符串；字段名保持稳定。

## Migration Plan

- 无数据库迁移、无前端改动、无 OpenAPI 快照变化（实施时由 `ApiContractSnapshotTest` 验证）。
- 部署：随 `backend/` 下次启动自动生效；Agent 客户端配置 `url` 为 `http://localhost:8081/sse`（SSE）。
- 回滚：revert `backend/` 子仓库本次提交（依赖、`mcp/`、`config/McpConfig`、`application.yml` 配置）即可；无状态残留。
- 兼容性：既有 `/api/**` 路由、响应体与错误码不变；未配置 `APP_VERSION` 时 MCP server version 默认 `0.0.1-SNAPSHOT`。

## Open Questions

无。
