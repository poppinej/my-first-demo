# api-convention Specification

## Purpose

统一所有 HTTP 接口的响应结构与错误语义，使调用方只需要处理一种成功形态与一种失败形态，而不必为每个接口单独判断。

## Requirements

### Requirement: 成功响应统一结构

系统 SHALL 对所有 `/api/**` 的成功响应使用 `{code, message, data}` 结构，成功时 `code` 为 `0`。

#### Scenario: 成功请求

- **WHEN** 请求任一存在的 `/api` 接口并成功处理
- **THEN** 返回 HTTP 2xx，响应体同时包含 `code`、`message`、`data` 三个字段，且 `code` 为 `0`

### Requirement: 受控业务异常转为结构化错误

系统 SHALL 将受控业务异常映射为对应的 HTTP 状态与结构化错误体，`code` 非 `0`。

#### Scenario: 业务异常

- **WHEN** 处理请求时抛出受控业务异常
- **THEN** 返回该异常对应的 HTTP 状态，响应体 `code` 非 `0`，`message` 为可直接展示给用户的中文说明

### Requirement: 未捕获异常不泄漏内部细节

系统 SHALL 将未捕获异常统一返回 HTTP 500 与通用错误码，响应体 MUST NOT 包含异常类名、堆栈或 SQL 片段。

#### Scenario: 运行时异常

- **WHEN** 处理请求时抛出未捕获的运行时异常
- **THEN** 返回 HTTP 500，响应体 `code` 属于服务端错误段，且不包含堆栈、类名或数据库语句

### Requirement: 未知路径返回统一错误体

系统 SHALL 对不存在的 `/api` 路径返回统一错误体，而不是容器默认错误页或 HTML。

#### Scenario: 请求不存在的接口

- **WHEN** 请求 `GET /api/not-exists`
- **THEN** 返回 HTTP 404，`Content-Type` 为 `application/json`，响应体含非 `0` 的 `code` 与 `message`

### Requirement: 参数校验失败返回字段级错误

系统 SHALL 在请求参数校验失败时返回 HTTP 400，并在响应中列出出错字段与原因。

#### Scenario: 缺少必填字段

- **WHEN** 请求体缺少标注为必填的字段
- **THEN** 返回 HTTP 400，响应体 `code` 非 `0`，`data` 中包含该字段名与对应的错误原因
