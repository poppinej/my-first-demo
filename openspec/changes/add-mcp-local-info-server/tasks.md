# Tasks

## 1. 依赖接入

- [x] 1.1 在 `backend/pom.xml` 增加属性 `spring-ai.version=1.0.0`、`<dependencyManagement>` 导入 `org.springframework.ai:spring-ai-bom`、`<dependencies>` 声明 `spring-ai-starter-mcp-server-webmvc`；验证：在 JDK 17 下执行 `mvn -f backend/pom.xml -DskipTests compile` 成功（首次联网拉取 Spring AI 依赖），且 `mvn -f backend/pom.xml dependency:tree -Dincludes=org.springframework.ai` 能看到 starter 与传递依赖，`io.modelcontextprotocol.sdk:mcp` 版本为 `0.10.0`。

## 2. 工具与 MCP Server（TDD）

- [x] 2.1 （RED）新建 `backend/src/test/java/com/learn/app/mcp/LocalInfoServiceTest.java`：用 `Clock.fixed(Instant.parse("2026-12-15T00:00:00Z"), ZoneOffset.UTC)` 断言 `message` 等于「你好 我这边是mcp测试」、`serverTime` 等于 `2026-12-15T00:00:00Z`、`hostname`/`os`/`javaVersion` 非空，并用 Jackson 序列化结果断言 JSON 字段集合恰为 `message, hostname, os, javaVersion, serverTime`；验证：`mvn -f backend/pom.xml test -Dtest=LocalInfoServiceTest` 因 `LocalInfoService`/`LocalInfoResult` 尚不存在而失败（保留 RED 输出）。

- [x] 2.2 （RED）新建 `backend/src/test/java/com/learn/app/mcp/McpLocalInfoIntegrationTest.java`：`@SpringBootTest(webEnvironment = RANDOM_PORT)` + MCP Java SDK `McpSyncClient` 经 SSE 连接 `http://localhost:<port>/sse`（先查看 1.1 拉取的 `mcp` 0.10.0 jar 确认 SSE client transport 类名），`initialize` 后断言服务器 capabilities 仅含 tools，`listTools()` 含 `get_local_info`、无入参且描述非空，`callTool("get_local_info", Map.of())` 的文本 JSON 含固定文案与非空 `hostname`/`os`/`javaVersion`/`serverTime`；client 显式关闭并加 `@Timeout`；验证：`mvn -f backend/pom.xml test -Dtest=McpLocalInfoIntegrationTest` 运行失败（工具未实现/未注册，保留 RED 输出）。

- [x] 2.3 新建 `backend/src/main/java/com/learn/app/mcp/LocalInfoResult.java`（record：`message, hostname, os, javaVersion, serverTime`）与 `backend/src/main/java/com/learn/app/mcp/LocalInfoService.java`（构造器注入 `Clock`，方法标注 `@Tool(name = "get_local_info", description = "获取后端服务器本地信息：返回问候语、主机名、操作系统、JDK 版本与服务器当前时间")`，主机名/操作系统/JDK 版本读取异常或空白回退 `"unknown"`，时间取 `clock.instant().toString()`）；验证：`mvn -f backend/pom.xml test -Dtest=LocalInfoServiceTest` 通过。

- [x] 2.4 在 `backend/src/main/resources/application.yml` 增加 `spring.ai.mcp.server` 配置：`name: wanderchina-mcp`、`version: ${APP_VERSION:0.0.1-SNAPSHOT}`、`type: SYNC`、`capabilities: {tool: true, resource: false, prompt: false, completion: false}`，保持默认 SSE 端点 `/sse` 与 `/mcp/message`、`stdio` 默认 `false`；验证：配置键与 design.md D5 一致，执行 `mvn -f backend/pom.xml test -Dtest=LocalInfoServiceTest` 不出现配置绑定错误。

- [x] 2.5 新建 `backend/src/main/java/com/learn/app/config/McpConfig.java`，声明 `ToolCallbackProvider localInfoTools(LocalInfoService localInfoService)` Bean，返回 `MethodToolCallbackProvider.builder().toolObjects(localInfoService).build()`；验证：`mvn -f backend/pom.xml test -Dtest=McpLocalInfoIntegrationTest` 通过（GREEN）。

## 3. 回归与门禁

- [x] 3.1 回归既有契约与健康检查：`mvn -f backend/pom.xml test -Dtest=ApiContractSnapshotTest,HealthControllerTest`（需 JDK 17 与 `DB_USERNAME`/`DB_PASSWORD` 环境变量）；验证：测试通过且顶层 `docs/api/openapi.json` 无变化（`git status` 确认）。

- [x] 3.2 格式与后端全量测试：先 `mvn -f backend/pom.xml spotless:apply`，再执行 `mvn -f backend/pom.xml -q spotless:check` 与 `mvn -f backend/pom.xml test`；验证：均通过，无新增失败用例。

- [x] 3.3 项目门禁与规格校验：执行 `node .harness/gates/check.mjs` 与 `openspec validate --all --strict`；验证：两条命令退出码均为 0。

## Workflow follow-up

- 在 `backend/` 子仓库提交（说明为何接入 MCP）并推送到 `main`，再回顶层更新并提交 `backend` 子模块指针。
- 完成代码评审且无 Critical / High 问题后归档 change。
- 在交付说明中给出本机 Agent 客户端的 MCP 配置示例：SSE URL `http://localhost:8081/sse`。
