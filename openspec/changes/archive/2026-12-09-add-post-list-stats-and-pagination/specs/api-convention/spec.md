# Spec Delta

## ADDED Requirements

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
