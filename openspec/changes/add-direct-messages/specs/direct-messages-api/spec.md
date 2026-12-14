# Spec Delta

## ADDED Requirements

### Requirement: 会话的幂等创建或取回

`POST /api/messages/conversations` SHALL 按对端标识取回或创建一个一对一对话。同一对用户 MUST 只有一个会话，与谁先发起无关；重复调用 MUST 返回同一个会话标识。对端不存在或已注销时 MUST 返回 HTTP 404 与 `code=40400`，MUST NOT 创建会话；对端为调用方本人时 MUST 返回 HTTP 400，`data.fields` 的 `field` 为 `peerId`。

#### Scenario: 首次创建

- **WHEN** 用户 A 提交 B 的标识且两人此前没有会话
- **THEN** 返回 HTTP 200 与 `code=0`
- **AND** `data.id` 为新建会话的字符串标识

#### Scenario: 重复调用取回同一会话

- **WHEN** A 再次提交 B 的标识
- **THEN** 返回的 `data.id` 与首次相同
- **AND** 数据库中这一对用户仍只有一个会话

#### Scenario: 对端从另一侧发起

- **WHEN** B 提交 A 的标识
- **THEN** 返回的仍是同一个会话标识

#### Scenario: 对端不存在

- **WHEN** 提交一个不存在的用户标识
- **THEN** 返回 HTTP 404 与 `code=40400`
- **AND** 不产生新的会话行

#### Scenario: 对端已注销

- **WHEN** 提交一个已注销账号的标识
- **THEN** 返回 HTTP 404 与 `code=40400`

#### Scenario: 与自己建会话

- **WHEN** 提交调用方自己的标识
- **THEN** 返回 HTTP 400，`data.fields` 中 `field` 为 `peerId`

#### Scenario: 标识不是十进制

- **WHEN** 提交 `peerId` 为非数字字符串
- **THEN** 返回 HTTP 400，`data.fields` 中 `field` 为 `peerId`

### Requirement: 会话列表

`GET /api/messages/conversations` SHALL 返回调用方参与的、已有消息的会话，按最后消息时间倒序分页；`page` 从 1、`size` 默认 20 上限 50。每项键集合 MUST 恰为 `id`、`peerId`、`peerName`、`peerAvatar`、`lastMessageBody`、`lastMessageAt`、`unreadCount` 七项。尚未发送过消息的空会话 MUST NOT 出现在列表中。`lastMessageBody` MUST 为纯文本原文，MUST NOT 截断后省略原文以外内容。

#### Scenario: 倒序与字段

- **WHEN** 调用方有两个会话，其中一个刚收到新消息
- **THEN** 该会话排在前面
- **AND** 每项含七个键，`unreadCount` 只统计对方发来的未读消息

#### Scenario: 空会话不出现

- **WHEN** 调用方刚创建会话但双方都没有发送消息
- **THEN** 该会话不出现在列表中

#### Scenario: 分页边界

- **WHEN** 请求携带 `size=51` 或 `page=0`
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 指出具体字段

#### Scenario: 对端已注销

- **WHEN** 会话对端已注销
- **THEN** 该项 `peerName` 为 `用户已注销`、`peerAvatar` 为 `null`
- **AND** 会话与消息不被删除

#### Scenario: 对端展示名

- **WHEN** 对端昵称为 `山野旅人`
- **THEN** 该项 `peerName` 为 `山野旅人`

#### Scenario: 对端无昵称

- **WHEN** 对端未设置昵称，标识为 `89012345`
- **THEN** 该项 `peerName` 为 `用户012345`，`peerAvatar` 为 `null`

### Requirement: 会话归属校验

会话详情与发送消息 MUST 只允许会话的两个参与者调用；非参与者与不存在的会话 MUST 返回完全相同的 HTTP 404 与 `code=40400`。

#### Scenario: 非参与者读取

- **WHEN** 第三方使用他人会话标识请求详情
- **THEN** 返回 HTTP 404 与 `code=40400`，响应中不含消息内容

#### Scenario: 非参与者发送

- **WHEN** 第三方使用他人会话标识发送消息
- **THEN** 返回 HTTP 404 与 `code=40400`
- **AND** 该会话不新增任何消息

### Requirement: 会话详情与历史消息游标

`GET /api/messages/conversations/{id}?before&size` SHALL 返回会话摘要、消息页与翻页信息。消息 MUST 按时间倒序返回（最新在前），每项键集合恰为 `id`、`senderId`、`body`、`createdAt` 四项。`before` MUST 为上一页返回的不透明游标，缺省取最新一页；游标非法 MUST 返回 HTTP 400 且 `data.fields` 的 `field` 为 `before`。

本端点使用 `before` 游标而非 `page` / `size`，理由：同一会话会持续插入新消息，页码翻页会造成重复或漏项；该差异是对 `api-conventions` 分页口径的显式豁免，`size` 仍沿用默认 20、上限 50。

#### Scenario: 首屏取最新一页

- **WHEN** 会话有 25 条消息且不带参数请求详情
- **THEN** 返回 20 条消息，最新的排在第一项
- **AND** `hasMore` 为 `true`，`nextCursor` 不为 `null`

#### Scenario: 用游标加载更早

- **WHEN** 携带上一页的 `nextCursor` 作为 `before` 再请求
- **THEN** 返回更早的 5 条消息，与上一页无重复、无遗漏
- **AND** `hasMore` 为 `false`，`nextCursor` 为 `null`

#### Scenario: 游标非法

- **WHEN** 携带无法解析的 `before` 值
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 中 `field` 为 `before`

#### Scenario: 消息键集合固定

- **WHEN** 任意一条消息出现在 `items` 中
- **THEN** 该项恰好含四个键，`senderId` 为字符串，`body` 为原文

### Requirement: 发送消息

`POST /api/messages/conversations/{id}/messages` SHALL 以纯文本发送一条消息，正文长度 MUST 为 1–1000 个码点；去掉首尾空白后为空 MUST 返回 HTTP 400，`data.fields` 的 `field` 为 `content`。发送成功 MUST 返回新生消息的四键形状，并把该会话的 `lastMessageAt` 推进到该消息时间。

#### Scenario: 发送成功

- **WHEN** 参与者发送 `Hello`
- **THEN** 返回 HTTP 200 与 `code=0`
- **AND** `data.body` 为 `Hello`、`data.senderId` 为发送者标识
- **AND** 该会话在双方列表中都排到最前

#### Scenario: 空消息

- **WHEN** 发送空串或只含空白的正文
- **THEN** 返回 HTTP 400 与 `code=40000`，`field` 为 `content`

#### Scenario: 超过长度上限

- **WHEN** 发送 1001 个码点的正文
- **THEN** 返回 HTTP 400 与 `code=40000`

#### Scenario: 恰好 1000 个码点

- **WHEN** 发送 1000 个码点的正文
- **THEN** 返回 HTTP 200 与 `code=0`

#### Scenario: 会话不存在

- **WHEN** 向不存在的会话标识发送消息
- **THEN** 返回 HTTP 404 与 `code=40400`

### Requirement: 进入会话即标读

读取会话详情时 SHALL 把该会话内对方发来的未读消息全部标为已读；调用方自己发送的消息 MUST NOT 被计入未读。标读 MUST 幂等，重复进入同一会话 MUST NOT 改变任何消息的已读时刻。

#### Scenario: 首次进入清零未读

- **WHEN** 对端发来 2 条未读消息后调用方读取该会话详情
- **THEN** 该会话的 `unreadCount` 变为 0
- **AND** 会话列表中该项不再显示未读

#### Scenario: 重复进入

- **WHEN** 再次读取同一会话详情
- **THEN** 返回 HTTP 200 与 `code=0`，已读时刻不变

#### Scenario: 自己发的消息不计未读

- **WHEN** 调用方发送一条消息后立即读取会话详情
- **THEN** 该消息不使调用方产生未读

### Requirement: 全局未读会话数

`GET /api/messages/unread-count` SHALL 返回存在未读消息的会话数，供账户区徽标使用；`data.unreadConversations` MUST 为非负整数，没有任何未读会话时为 0。该口径 MUST 与各会话 `unreadCount` 大于 0 的会话数一致。

#### Scenario: 两个会话有未读

- **WHEN** 调用方有两个会话各含未读消息，另一个会话已全部已读
- **THEN** `data.unreadConversations` 为 2

#### Scenario: 全部已读

- **WHEN** 所有会话都没有未读消息
- **THEN** `data.unreadConversations` 为 0

#### Scenario: 未登录读取

- **WHEN** 未携带凭证请求全局未读会话数
- **THEN** 返回 HTTP 401 与 `code=40100`

### Requirement: 私信端点的鉴权与媒体类型

五个端点均要求有效凭证：未登录 MUST 返回 401、账号锁定 MUST 返回 423、账号不可用 MUST 返回 403。写端点只接受 JSON，其他媒体类型 MUST 返回 415 与 `code=41500`。

#### Scenario: 未登录读取会话列表

- **WHEN** 未携带凭证请求会话列表
- **THEN** 返回 HTTP 401 与 `code=40100`

#### Scenario: 锁定账号读取详情

- **WHEN** 锁定状态账号携带有效凭证请求会话详情
- **THEN** 返回 HTTP 423 与 `code=42300`

#### Scenario: 发送消息使用非 JSON

- **WHEN** 发送消息时请求体媒体类型为 `text/plain`
- **THEN** 返回 HTTP 415 与 `code=41500`
