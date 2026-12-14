# Spec Delta

## ADDED Requirements

### Requirement: 通知列表的形状与分页

`GET /api/notifications` SHALL 返回调用方通知的时间倒序分页，`page` 从 1、`size` 默认 20 上限 50。每项键集合 MUST 恰为 `id`、`type`、`read`、`readAt`、`createdAt`、`actorId`、`actorName`、`actorAvatar`、`postId`、`postTitle`、`commentId` 十一项；`type` MUST 为 `post_vote`、`post_comment`、`comment_reply`、`post_collect` 之一；`commentId` 仅 `comment_reply` 有值，其余为 `null`。`id`、`actorId`、`postId`、`commentId` MUST 为字符串。

#### Scenario: 默认分页

- **WHEN** 调用方有 25 条通知且不带参数请求列表
- **THEN** 返回 HTTP 200 与 `code=0`
- **AND** `data.page` 为 1、`data.size` 为 20、`data.total` 为 25，`items` 长度为 20

#### Scenario: 时间倒序

- **WHEN** 先后产生两条通知后请求列表
- **THEN** 较新的那条排在前面

#### Scenario: 键集合固定

- **WHEN** 任意一条通知出现在 `items` 中
- **THEN** 该项恰好含十一个键，不多不少
- **AND** `read` 为布尔值，`readAt` 在未读时为 `null`

#### Scenario: 每页条数越界

- **WHEN** 请求列表时携带 `size=51` 或 `page=0`
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 指出具体字段

### Requirement: 通知条目中的操作者展示字段

`actorName` MUST 复用统一展示名口径：优先作者昵称，未设置时回退为 `用户` 加标识后 6 位；`actorAvatar` MUST 为头像地址或 `null`，MUST NOT 用空串代替。

#### Scenario: 操作者有昵称与头像

- **WHEN** 点赞者的昵称为 `山野旅人` 且设置了头像
- **THEN** 该项的 `actorName` 为 `山野旅人`、`actorAvatar` 为该头像地址

#### Scenario: 操作者无昵称与头像

- **WHEN** 操作者从未设置昵称与头像，标识为 `89012345`
- **THEN** 该项的 `actorName` 为 `用户012345`、`actorAvatar` 为 `null`

### Requirement: 未读通知计数

`GET /api/notifications/unread-count` SHALL 返回调用方的未读通知数；`data.unreadCount` MUST 为非负整数，无未读时为 0。该口径 MUST 与通知列表中 `read=false` 的条数一致。

#### Scenario: 有未读通知

- **WHEN** 调用方有 3 条未读与 2 条已读通知
- **THEN** 返回 HTTP 200 与 `code=0`，`data.unreadCount` 为 3

#### Scenario: 全部已读

- **WHEN** 调用方所有通知都已读
- **THEN** `data.unreadCount` 为 0

#### Scenario: 未登录读取计数

- **WHEN** 未携带凭证请求未读计数
- **THEN** 返回 HTTP 401 与 `code=40100`

### Requirement: 单条通知标为已读

`PATCH /api/notifications/{id}/read` SHALL 把调用方的一条通知标为已读，并返回 `data.unreadCount` 为更新后的未读数。对已读条目的重复调用 MUST 仍返回 200，且 `readAt` MUST 保持首次标读的时刻不变。通知不存在或不属于调用方时 MUST 返回 HTTP 404 与 `code=40400`。

#### Scenario: 首次标读

- **WHEN** 调用方把自己的一条未读通知标为已读
- **THEN** 返回 HTTP 200 与 `code=0`
- **AND** `data.unreadCount` 比请求前少 1，该条的 `readAt` 不再为 `null`

#### Scenario: 重复标读不改时间

- **WHEN** 对同一条已读通知再次调用标读
- **THEN** 返回 HTTP 200 与 `code=0`
- **AND** `readAt` 与首次标读后相同，`unreadCount` 不变

#### Scenario: 标记他人通知

- **WHEN** 调用方把不属于自己的通知标识提交标读
- **THEN** 返回 HTTP 404 与 `code=40400`，该通知的已读状态不变

#### Scenario: 不存在的通知

- **WHEN** 调用方对一个不存在的通知标识提交标读
- **THEN** 返回 HTTP 404 与 `code=40400`

### Requirement: 全部通知标为已读

`POST /api/notifications/read-all` SHALL 把调用方全部未读通知标为已读，返回 `data.updatedCount` 为本次改变状态的条数。已读条目的 `readAt` MUST NOT 被改写；重复调用 MUST 返回 200 且 `updatedCount` 为 0。

#### Scenario: 有未读时全部标读

- **WHEN** 调用方有 3 条未读通知时调用全部已读
- **THEN** 返回 HTTP 200 与 `code=0`，`data.updatedCount` 为 3
- **AND** 随后请求未读计数得到 0

#### Scenario: 重复调用

- **WHEN** 在全部已读后再次调用全部已读
- **THEN** 返回 HTTP 200 与 `code=0`，`data.updatedCount` 为 0

#### Scenario: 未登录调用

- **WHEN** 未携带凭证调用全部已读
- **THEN** 返回 HTTP 401 与 `code=40100`

### Requirement: 四类事件源与接收人

系统 SHALL 在四类事件上生成通知：`post_vote`（点赞帖子）与 `post_collect`（收藏帖子）的接收人是帖子作者；`post_comment`（评论帖子）的接收人是帖子作者；`comment_reply`（回复评论）的接收人是被回复顶层评论的作者。操作者与接收人为同一账号时 MUST NOT 生成通知。

#### Scenario: 点赞通知作者

- **WHEN** 用户 A 点赞用户 B 的已发布帖子
- **THEN** B 收到一条 `post_vote` 通知，含 A 的 `actorId`、`actorName`、`actorAvatar` 与该帖 `postId`、`postTitle`

#### Scenario: 自己点赞自己的帖子

- **WHEN** 用户 B 点赞自己的帖子
- **THEN** 不生成任何通知

#### Scenario: 评论通知作者

- **WHEN** 用户 A 在 B 的帖子下发表顶层评论
- **THEN** B 收到一条 `post_comment` 通知，`commentId` 为 `null`

#### Scenario: 回复评论通知被回复者

- **WHEN** 用户 A 回复 B 的顶层评论
- **THEN** B 收到一条 `comment_reply` 通知，`commentId` 为 A 新建回复的标识
- **AND** 该帖作者若不是 B，不因这条回复收到通知

#### Scenario: 收藏通知作者

- **WHEN** 用户 A 收藏 B 的已发布帖子
- **THEN** B 收到一条 `post_collect` 通知，含 A 的展示字段

### Requirement: 撤销事件时清理通知

取消点赞或取消收藏时 MUST 物理删除对应的 `post_vote` / `post_collect` 通知，未读数相应减少；同一关系重新建立时 MUST 生成新通知且初始为未读。评论或回复被软删除时通知 MUST 保留。

#### Scenario: 取消点赞删除通知

- **WHEN** A 点赞 B 的帖子后又取消
- **THEN** B 的通知列表不再出现该 `post_vote` 条目，未读数减 1

#### Scenario: 取消收藏删除通知

- **WHEN** A 收藏 B 的帖子后又取消收藏
- **THEN** 该 `post_collect` 通知消失，未读数减 1

#### Scenario: 重新点赞生成新通知

- **WHEN** 取消点赞后再次点赞同一帖子
- **THEN** B 重新收到一条未读的 `post_vote` 通知

#### Scenario: 删除评论后通知保留

- **WHEN** A 删除自己刚发表的评论
- **THEN** B 的 `post_comment` 通知仍在列表中

### Requirement: 目标失效时的降级

通知指向的帖子被删除或撤回为草稿后 MUST 仍出现在列表中，`postTitle` MUST 保持事件发生时的标题；读取列表 MUST NOT 因目标失效返回错误。

#### Scenario: 帖子删除后通知仍在

- **WHEN** 帖子被作者删除后其接收人请求通知列表
- **THEN** 返回 HTTP 200 与 `code=0`，该条通知仍在 `items` 中

#### Scenario: 目标失效不污染列表

- **WHEN** 列表中同时存在有效目标与已失效目标的通知
- **THEN** 全部条目正常返回，失效条目不报错也不被静默移除

### Requirement: 通知写入不拖垮主操作

通知写入 MUST 在独立事务中执行；写入失败 MUST NOT 使点赞、评论或收藏请求失败，MUST NOT 回滚主操作，主操作的计数与响应 MUST 与通知写入成功时一致。

#### Scenario: 通知写入失败时点赞仍成功

- **WHEN** 通知写入抛出异常而点赞请求正常到达
- **THEN** 点赞返回 HTTP 200 与更新后的计数
- **AND** 帖子作者的未读数不因这次失败而增加

#### Scenario: 通知失败不回滚收藏

- **WHEN** 收藏写入成功后通知写入失败
- **THEN** `post_collects` 中该收藏关系仍然存在，`collectCount` 已加 1

### Requirement: 通知端点的鉴权与归属

四个端点均要求有效凭证，未登录 MUST 返回 401、账号锁定 MUST 返回 423、账号不可用 MUST 返回 403；通知归属校验失败 MUST 统一返回 404，MUST NOT 用 403 暴露他人通知的存在性。

#### Scenario: 未登录读取列表

- **WHEN** 未携带凭证请求通知列表
- **THEN** 返回 HTTP 401 与 `code=40100`

#### Scenario: 锁定账号读取列表

- **WHEN** 处于锁定状态的账号携带有效凭证请求通知列表
- **THEN** 返回 HTTP 423 与 `code=42300`

#### Scenario: 归属失败不泄露存在性

- **WHEN** 调用方对他人通知提交标读
- **THEN** 返回 HTTP 404 与 `code=40400`，响应中不含该通知的任何字段
