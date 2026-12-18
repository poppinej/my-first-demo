# Spec Delta

## MODIFIED Requirements

### Requirement: 成功响应统一结构

系统 SHALL 对所有 `/api/**` 的成功响应使用 `{code, message, data}` 结构，成功时 `code` 为 `0`。显式声明成功响应为 `text/event-stream` 的流式端点 SHALL 适用本规格的「流式端点响应口径」，不要求套用 JSON 信封。

#### Scenario: 成功请求

- **WHEN** 请求任一存在的、成功响应不是 `text/event-stream` 的 `/api` 接口并成功处理
- **THEN** 返回 HTTP 2xx，响应体同时包含 `code`、`message`、`data` 三个字段，且 `code` 为 `0`

#### Scenario: 流式端点的成功响应不套用 JSON 信封

- **WHEN** 请求一个声明成功响应为 `text/event-stream` 的 `/api` 接口并成功建立流
- **THEN** 返回 HTTP 200 与 `Content-Type: text/event-stream`，响应体为事件流而不是 `{code, message, data}` JSON 对象

## ADDED Requirements

### Requirement: 流式端点响应口径

声明成功响应为 `text/event-stream` 的流式端点 SHALL 在响应建立前按统一 JSON 错误信封返回认证、参数校验、媒体类型与资源归属错误；流建立后发生的错误 SHALL 通过流内终止事件表达，MUST NOT 切换为 JSON 信封响应体，也 MUST NOT 包含异常类名、堆栈或上游凭据。流内错误事件的 `code` SHALL 使用五位段位编码且前三位对应该错误的语义 HTTP 状态段位（如上游模型不可用对应 `50300`）。

#### Scenario: 建流前错误仍为 JSON 信封

- **WHEN** 请求流式端点时未登录、参数非法或请求不存在的资源，导致响应流未建立
- **THEN** 返回对应的 HTTP 4xx 状态与 `Content-Type: application/json`，响应体含非 `0` 的 `code` 与可直接展示的 `message`
- **AND** 不返回 `text/event-stream`

#### Scenario: 建流后错误走流内终止事件

- **WHEN** 流式端点已返回 HTTP 200 与 `text/event-stream` 后上游生成失败
- **THEN** 错误以流内终止事件下发，事件含五位错误码与非空中文说明，不含异常类名、堆栈或上游凭据
- **AND** 不追加 JSON 信封响应体

#### Scenario: 流式端点未被支持的方法

- **WHEN** 以未声明的 HTTP 方法请求一个流式端点
- **THEN** 返回 HTTP 405 与 `code=40500`，响应体为统一 JSON 错误信封
