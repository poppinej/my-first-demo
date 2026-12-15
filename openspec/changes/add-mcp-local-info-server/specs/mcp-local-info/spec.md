# Spec Delta

## Purpose

让本机 AI Agent 能通过 MCP 协议（HTTP SSE）发现并调用后端提供的只读本地信息工具，形成可验证的 MCP Server 最小闭环，同时不改变现有 REST 接口与接口契约。

## ADDED Requirements

### Requirement: MCP 工具端点通过 HTTP SSE 可用

后端启用 MCP Server 后 SHALL 在 `/sse` 提供 SSE 事件流端点、在 `/mcp/message` 接收 JSON-RPC 消息，客户端完成 MCP 初始化握手后 MUST 能发现工具能力。这两个端点 MUST NOT 位于 `/api/**` 路径前缀之下。

#### Scenario: 客户端连接 SSE 端点并完成初始化

- **WHEN** 支持 MCP 的客户端以 HTTP SSE 方式连接 `http://<host>:8081/sse` 并发送 `initialize` 请求
- **THEN** 服务端完成初始化握手并由 `/mcp/message` 接受后续 JSON-RPC 请求

#### Scenario: 端点不占用 /api 前缀

- **WHEN** 检查 MCP 端点路径
- **THEN** `/sse` 与 `/mcp/message` 均不以 `/api/` 开头

### Requirement: 注册 get_local_info 工具

MCP Server SHALL 暴露名为 `get_local_info` 的无参数工具，工具描述 MUST 非空并说明用于获取服务端本地信息；`tools/list` 返回的工具清单中 MUST 包含该名称。

#### Scenario: 客户端发现 get_local_info 工具

- **WHEN** 客户端调用 `tools/list`
- **THEN** 返回的工具列表中包含名称为 `get_local_info` 的工具，其输入参数为空且描述非空

### Requirement: get_local_info 返回固定问候与服务端本地信息

调用 `get_local_info` 成功后 SHALL 返回包含 `message`、`hostname`、`os`、`javaVersion`、`serverTime` 五个字段的结果。`message` MUST 为「你好 我这边是mcp测试」；`hostname`、`os`、`javaVersion` MUST 为非空字符串，读取失败时以 `unknown` 占位；`serverTime` MUST 为服务器当前时间的 ISO-8601 UTC 字符串。

#### Scenario: 调用工具返回完整本地信息

- **WHEN** 客户端调用 `tools/call` 执行 `get_local_info`
- **THEN** 结果包含 `message` 为「你好 我这边是mcp测试」
- **AND** `hostname`、`os`、`javaVersion` 均为非空字符串
- **AND** `serverTime` 为 ISO-8601 UTC 时间字符串

#### Scenario: 时间来自服务器时钟

- **WHEN** 服务器时钟固定为 `2026-12-15T00:00:00Z` 时调用 `get_local_info`
- **THEN** 结果的 `serverTime` 为 `2026-12-15T00:00:00Z`

### Requirement: 本地信息的安全边界

工具返回结果 MUST 只包含 `message`、`hostname`、`os`、`javaVersion`、`serverTime` 五个字段；MUST NOT 包含环境变量、用户名、工作目录、凭据或任何业务数据。

#### Scenario: 返回结果不含敏感本机信息

- **WHEN** 客户端调用 `tools/call` 执行 `get_local_info`
- **THEN** 返回结果仅包含上述五个字段，不包含环境变量值、用户名、文件路径或业务数据

### Requirement: 仅声明工具能力

MCP Server 在初始化握手时 SHALL 只声明 tools 业务能力，MUST NOT 声明 resources、prompts 或 completions 能力；MCP Java SDK 0.10.0 默认附带的 logging 能力不在此限。

#### Scenario: 握手能力仅包含工具

- **WHEN** 客户端完成 `initialize` 握手
- **THEN** 服务器返回的 capabilities 包含 tools，不包含 resources、prompts、completions 与 experimental
- **AND** logging 为 SDK 默认能力（无配置项可关闭）

### Requirement: 不改变现有 REST 接口与接口契约

接入 MCP Server SHALL NOT 改变任何 `/api/**` 接口的路径、响应体或错误码；OpenAPI 契约快照 MUST 保持不变；现有前端页面 MUST 正常工作。

#### Scenario: 现有接口与契约不受影响

- **WHEN** 在启用 MCP Server 的情况下访问任意现有 `/api/**` 接口并生成 `/v3/api-docs`
- **THEN** 接口响应结构与错误码与接入前一致
- **AND** 生成的契约快照与提交的 `docs/api/openapi.json` 一致
