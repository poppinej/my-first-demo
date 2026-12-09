# post-collects Specification

## Purpose

让读者一键收藏已发布帖子并在自己的收藏夹里回看；收藏是读者与帖子之间的可撤销关系，计数对外公开，"我的收藏"只对本人可见并按收藏时间倒序呈现。

## Requirements

### Requirement: 收藏切换

已认证用户 SHALL 能对已发布帖子建立或取消收藏：该用户尚未收藏时 MUST 建立收藏，已收藏时 MUST 取消收藏。

#### Scenario: 首次收藏

- **WHEN** 携带有效凭证对一条已发布帖子提交收藏，且此前未收藏过
- **THEN** 返回 HTTP 200 与 `code=0`
- **AND** `data.userCollected` 为 `true`，`data.collectCount` 比请求前多 1

#### Scenario: 再次提交即取消收藏

- **WHEN** 在已收藏状态下再次提交收藏
- **THEN** 返回 HTTP 200 与 `code=0`
- **AND** `data.userCollected` 为 `false`，`data.collectCount` 回到首次收藏前的值

#### Scenario: 取消后可重新收藏

- **WHEN** 收藏、取消、再次收藏同一篇帖子
- **THEN** 三次均返回 HTTP 200 与 `code=0`
- **AND** 第三次的 `data.userCollected` 为 `true`，`data.collectCount` 与首次收藏后相同

### Requirement: 一人一收由数据库约束保证

同一账号对同一帖子 MUST 最多存在一条有效收藏；并发提交 MUST NOT 产生两条记录，也 MUST NOT 把"重复的收藏"误判为取消。

#### Scenario: 并发两次收藏

- **WHEN** 同一账号对同一帖子并发提交两次收藏
- **THEN** 两次都返回 HTTP 200 与 `code=0`
- **AND** 该帖子该账号最终只有一条收藏记录，`userCollected` 为 `true`

### Requirement: 读取收藏计数与个人状态

系统 SHALL 在互动快照中提供该帖子的收藏数与调用方是否已收藏；匿名调用 MUST 返回 `collectCount` 且 `userCollected` 为 `false`。

#### Scenario: 匿名读取

- **WHEN** 不带凭证请求互动快照
- **THEN** `data.collectCount` 为真实计数，`data.userCollected` 为 `false`

#### Scenario: 已收藏的账号读取

- **WHEN** 一个已收藏该帖子的账号请求互动快照
- **THEN** `data.userCollected` 为 `true`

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

### Requirement: 收藏沿袭帖子可见性

收藏 MUST 只允许已发布帖子；不存在、已软删除或他人草稿的帖子 MUST 返回与标识不存在完全相同的 404，作者对本人草稿收藏 MUST 返回 `40001`，未登录 MUST 返回 401。

#### Scenario: 已删除帖子不可收藏

- **WHEN** 携带有效凭证收藏一篇已删除帖子
- **THEN** 返回 HTTP 404 与 `code=40400`

#### Scenario: 他人草稿不可收藏

- **WHEN** 携带有效凭证收藏他人草稿
- **THEN** 返回 HTTP 404 与 `code=40400`

#### Scenario: 作者对本人草稿收藏

- **WHEN** 作者携带有效凭证收藏自己的草稿
- **THEN** 返回 HTTP 400 与 `code=40001`

### Requirement: 收藏不改变帖子内容

收藏 MUST NOT 修改帖子的标题、正文、标签、状态与发布时间，也 MUST NOT 推进帖子详情的 `updatedAt`。

#### Scenario: 收藏后帖子不变

- **WHEN** 记录某帖子的详情响应，随后该帖子被他人收藏，再请求详情
- **THEN** 两次响应的 `title`、`content`、`tags`、`status`、`publishedAt`、`updatedAt` 逐字相同

### Requirement: 收藏写端点回传互动快照

收藏成功时 MUST 下发与互动快照同形状的响应，且其中不属于收藏的字段 MUST 与紧随其后的读取结果一致。

#### Scenario: 收藏响应包含投票状态

- **WHEN** 一个已投 `up` 的账号提交收藏
- **THEN** 响应中 `data.upCount` 与收藏前相同，`data.userVote` 为 `up`
- **AND** 紧接着请求互动快照，各字段与收藏响应逐字相同
