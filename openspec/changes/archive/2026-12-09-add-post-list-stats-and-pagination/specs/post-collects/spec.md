# Spec Delta

## MODIFIED Requirements

### Requirement: 我的收藏列表

系统 SHALL 返回调用方本人的收藏分页，按收藏时间倒序，`size` 默认 20、上限 100；`items` MUST 为帖子摘要形状并含 `commentCount`、`upCount`、`collectCount`；已软删除或他人不可见的帖子 MUST NOT 出现且 MUST NOT 计入 `total`。响应中的 `nextCursor` MUST 为 `null`（收藏列表不提供游标模式），`hasMore` MUST 反映是否还有更早收藏的帖子。

#### Scenario: 默认分页

- **WHEN** 一个账号收藏了 25 篇帖子后请求收藏列表且不带参数
- **THEN** 返回 HTTP 200 与 `code=0`
- **AND** `data.page` 为 1、`data.size` 为 20、`data.total` 为 25，`items` 长度为 20
- **AND** `nextCursor` 为 `null`，`hasMore` 为 `true`

#### Scenario: 按收藏时间倒序

- **WHEN** 先后收藏两篇帖子后请求第一页
- **THEN** 后收藏的那篇排在前面

#### Scenario: 已删除帖子不出现在收藏列表

- **WHEN** 收藏的一篇帖子被作者删除后请求收藏列表
- **THEN** 该帖子不在 `items` 中，`total` 相应减少

#### Scenario: 撤回为草稿的帖子不出现在收藏列表

- **WHEN** 收藏的一篇帖子被作者撤回为草稿后请求收藏列表
- **THEN** 该帖子不在 `items` 中
- **AND** 该帖子重新发布后再次出现在列表中

#### Scenario: 只返回本人的收藏

- **WHEN** 一个账号携带有效凭证请求收藏列表，并额外提交他人的账号标识作为查询参数
- **THEN** 返回的仍是该账号本人的收藏，他人的收藏不出现，请求不因该参数失败

#### Scenario: 未登录读取收藏列表

- **WHEN** 未携带凭证请求收藏列表
- **THEN** 返回 HTTP 401 与 `code=40100`

#### Scenario: 列表项含互动统计

- **WHEN** 收藏的帖子有 3 个赞、2 次收藏与 1 条评论
- **THEN** 该项的 `upCount` 为 3、`collectCount` 为 2、`commentCount` 为 1
- **AND** 三个计数的口径与公开列表同名字段一致

#### Scenario: 每页条数越界

- **WHEN** 请求收藏列表时携带 `size=101` 或 `page=0`
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 指出具体字段

#### Scenario: 上限内的每页条数被接受

- **WHEN** 收藏列表请求携带 `size=100`
- **THEN** 返回 HTTP 200 与 `code=0`，`items` 长度不超过 100
