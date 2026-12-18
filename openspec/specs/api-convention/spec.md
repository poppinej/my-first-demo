# api-convention Specification

## Purpose

统一所有 HTTP 接口的响应结构与错误语义，使调用方只需要处理一种成功形态与一种失败形态，而不必为每个接口单独判断。

## Requirements

### Requirement: 成功响应统一结构

系统 SHALL 对所有 `/api/**` 的成功响应使用 `{code, message, data}` 结构，成功时 `code` 为 `0`。显式声明成功响应为 `text/event-stream` 的流式端点 SHALL 适用本规格的「流式端点响应口径」，不要求套用 JSON 信封。

#### Scenario: 成功请求

- **WHEN** 请求任一存在的、成功响应不是 `text/event-stream` 的 `/api` 接口并成功处理
- **THEN** 返回 HTTP 2xx，响应体同时包含 `code`、`message`、`data` 三个字段，且 `code` 为 `0`

#### Scenario: 流式端点的成功响应不套用 JSON 信封

- **WHEN** 请求一个声明成功响应为 `text/event-stream` 的 `/api` 接口并成功建立流
- **THEN** 返回 HTTP 200 与 `Content-Type: text/event-stream`，响应体为事件流而不是 `{code, message, data}` JSON 对象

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

系统 SHALL 在请求参数校验失败时返回 HTTP 400，并在响应中列出出错字段与原因。`data` MUST 为对象且唯一键为 `fields`，其值为错误项数组；把错误项数组直接作为 `data` 的形状 MUST NOT 再被使用。数组每项 MUST 只含 `field` 与 `message` 两个键，`field` 为请求字段名，`message` 为可直接展示的中文说明。顶层 `message` MUST 同时给出可直接展示的说明，MUST NOT 因存在 `data.fields` 而被省略或置空。

#### Scenario: 缺少必填字段

- **WHEN** 请求体缺少标注为必填的字段
- **THEN** 返回 HTTP 400，响应体 `code` 非 `0`，`data.fields` 中包含该字段名与对应的错误原因

#### Scenario: data 为对象而不是数组

- **WHEN** 检查任一参数校验失败响应的 `data`
- **THEN** `data` 为对象，键集合恰为 `fields`，且 `fields` 为数组

#### Scenario: 每个错误项只有两个键

- **WHEN** 检查 `data.fields` 中的任一项
- **THEN** 该项键集合恰为 `field` 与 `message`，`message` 非空

#### Scenario: 多层校验同时失败

- **WHEN** 请求体同时有两个字段校验失败
- **THEN** `data.fields` 含两项，顺序与字段在请求体中的声明顺序一致

#### Scenario: 顶层说明不被字段错误取代

- **WHEN** 响应同时包含顶层 `message` 与非空的 `data.fields`
- **THEN** 顶层 `message` 非空，且两个位置的文案都可直接展示给用户

### Requirement: 错误码前三位与 HTTP 状态一致

错误响应中的 `code` SHALL 以其实 HTTP 状态的前三位为段位前缀，后两位自 `00` 起：`400` 对应 `40000`、`401` 对应 `40100`、`403` 对应 `40300`、`404` 对应 `40400`、`405` 对应 `40500`、`409` 对应 `40900`、`415` 对应 `41500`。MUST NOT 把不同 HTTP 状态映射到同一段位前缀。

#### Scenario: 方法不被支持

- **WHEN** 以未声明的 HTTP 方法请求一个已存在的接口
- **THEN** 返回 HTTP 405 且 `code` 为 `40500`

#### Scenario: 媒体类型不被支持

- **WHEN** 以服务端不解析的 `Content-Type` 提交请求体
- **THEN** 返回 HTTP 415 且 `code` 为 `41500`

#### Scenario: 路径不存在

- **WHEN** 请求不存在的 `/api` 路径
- **THEN** 返回 HTTP 404 且 `code` 为 `40400`

#### Scenario: 并发更新冲突

- **WHEN** 一条记录在读取后、写回前被另一次写入改动，本次写入因版本不匹配失败
- **THEN** 返回 HTTP 409 且 `code` 为 `40900`，`message` 可直接展示给用户

#### Scenario: 未捕获异常仍在服务端段位

- **WHEN** 处理请求时抛出未捕获的运行时异常
- **THEN** 返回 HTTP 500 且 `code` 为 `50000`

### Requirement: 分页参数与响应口径

系统 SHALL 对所有分页读取端点使用同一套参数口径：offset 模式用 `page`（从 1 开始）与 `size`，`size` 默认 20、上限 100；支持游标的端点额外接受 `cursor`，且 `cursor` 与 `page` MUST 互斥。分页响应的 `data` MUST 含 `items`、`page`、`size`、`total`；支持游标的端点 MUST 额外含 `nextCursor` 与 `hasMore`。

#### Scenario: 缺省分页参数

- **WHEN** 请求任一分页端点且不携带任何分页参数
- **THEN** 返回 `page` 为 1、`size` 为 20，`items` 长度不超过 20

#### Scenario: 每页条数越界

- **WHEN** 请求分页端点时携带 `size=101` 或 `size=0`
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 含 `field` 为 `size` 的项

#### Scenario: 每页条数在上限内

- **WHEN** 请求分页端点时携带 `size=100`
- **THEN** 返回 HTTP 200，`items` 长度不超过 100，且不因条数较大被拒绝

#### Scenario: 分页响应必需键

- **WHEN** 任一分页端点成功返回
- **THEN** `data` 至少含 `items`、`page`、`size`、`total` 四个键

#### Scenario: 支持游标的端点键集合固定

- **WHEN** 请求公开帖子列表且该端点已实现游标模式
- **THEN** `data` 的键集合恰为 `items`、`page`、`size`、`total`、`nextCursor`、`hasMore`

#### Scenario: 两种分页模式互斥

- **WHEN** 对支持游标的端点同时携带 `page`（大于 1）与 `cursor`
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 含 `field` 为 `cursor` 的项

#### Scenario: 不提供参数别名

- **WHEN** 请求分页端点时额外携带 `offset=20&limit=5`
- **THEN** 该两个参数不改变返回的条目范围，分页结果仍由 `page` 与 `size` 决定

#### Scenario: 禁止出现第二种参数命名

- **WHEN** 检查分页端点的参数列表
- **THEN** MUST NOT 存在与 `page` / `size` 语义相同的 `offset` / `limit` 参数声明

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
