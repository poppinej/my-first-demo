# Spec Delta

## MODIFIED Requirements

### Requirement: 分页读取顶层评论

系统 SHALL 按最新在前返回该帖子的顶层评论分页，`size` 默认 20、上限 100；`total` MUST 只计可见的顶层评论；每条顶层评论 MUST 内联其全部未删除回复，回复按发表时间正序排列。

#### Scenario: 默认分页

- **WHEN** 一篇帖子有 25 条顶层评论，请求评论列表且不带参数
- **THEN** 返回 HTTP 200 与 `code=0`
- **AND** `data.page` 为 1、`data.size` 为 20、`data.total` 为 25，`items` 长度为 20

#### Scenario: 最新在前

- **WHEN** 先后发表两条顶层评论后请求第一页
- **THEN** 后发表的那条排在 `items` 前面

#### Scenario: 回复内联并按时间正序

- **WHEN** 某条顶层评论先后收到两条回复
- **THEN** 该条评论的 `replies` 长度为 2，顺序与发表先后一致
- **AND** `replyCount` 等于 `replies` 长度

#### Scenario: 匿名可读

- **WHEN** 不带任何凭证请求已发布帖子的评论列表
- **THEN** 返回 HTTP 200 与 `code=0`

#### Scenario: 分页参数越界

- **WHEN** 请求 `page=0` 或 `size=101`
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 指出具体字段

#### Scenario: 上限内的每页条数被接受

- **WHEN** 请求评论列表时携带 `size=100`
- **THEN** 返回 HTTP 200 与 `code=0`，`items` 长度不超过 100

#### Scenario: 评论列表不提供游标参数

- **WHEN** 请求评论列表时额外携带 `cursor`
- **THEN** 该参数不改变返回的条目范围，结果与不携带时一致
