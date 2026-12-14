## Why

用户之间现在没有任何一对一沟通渠道：想约伴同行、追问帖子里没写清的路线、私聊摄影机位，都只能回到公开评论区，导致两个后果——公开内容被大量与主题无关的对话污染；涉及行程时间与联系方式的信息没有安全出口。

内容与互动已齐备（帖子、评论、点赞、收藏、通知），缺的是把「读者」变成「可对话的人」的最后一环。

## What Changes

- 新增 `conversations` 与 `messages` 两张表：一对一单聊，同一对用户只有一个会话，由归一化的 `(user_low_id, user_high_id)` 唯一约束保证。
- 新增五个端点：`GET /api/messages/conversations?page&size`、`GET /api/messages/conversations/{id}?before&size`、`POST /api/messages/conversations`（按对端标识幂等取回或创建）、`POST /api/messages/conversations/{id}/messages`（发送 1–1000 字符纯文本）、`GET /api/messages/unread-count`（供账户区徽标）。
- 会话内历史采用 `before` 游标而非 `page` / `size`：同一会话持续插入新消息，页码翻页会重复或漏项。该差异在 delta spec 与 design 中显式写明理由，不悄悄绕过 `api-conventions`。
- 新增三个页面：`/messages`（会话列表）、`/messages/{id}`（对话）、`/messages/new?to={userId}`（发起并跳转）。
- 进入会话即把该会话内对方发来的未读消息标为已读；未读分两级：会话级未读数与全局未读会话数。
- 通知条目旁新增「发私信」入口；帖子详情作者区新增「发私信」入口（作者本人与未登录访客不显示）。
- 创建会话时对端不存在或已注销返回 404，MUST NOT 创建空会话；与自己建会话返回 400。
- 本期不做 WebSocket / SSE / 轮询，进入页面时拉取；不做撤回、删除、拉黑与举报。

## Capabilities

### New Capabilities

- `direct-messages-api`: 会话幂等创建、会话列表分页、历史消息 `before` 游标、发送消息、未读标读与两级未读口径的契约。
- `direct-messages-pages`: `/messages`、`/messages/{id}`、`/messages/new` 三个页面的门禁、列表、对话与发送交互。

### Modified Capabilities

- `user-notifications-pages`: 通知条目新增「发私信」入口，复用本 change 的发起端点。
- `posts-pages`: 帖子详情作者区新增「发私信」入口，作者本人与未登录访客不显示。
- `account-session`: 账户区新增「私信」入口与全局未读会话徽标，与通知徽标并列。

## Impact

- 后端：新增 `V8__create_conversations_and_messages.sql`、`entity/ConversationEntity`、`entity/MessageEntity`、`repository/Conversation*`、`repository/Message*`、`service/DirectMessageService`、`controller/DirectMessageController`、`dto/Conversation*`、`dto/Message*`，以及 `MessageCursor` / `MessageCursorCodec`。
- 后端：`docs/api/openapi.json`、`frontend/lib/api-schema.d.ts` 重新生成；`ApiContractSnapshotTest` 覆盖五个新端点。
- 前端：新增 `app/messages/`、`app/api/messages/`（同源转发）、`components/messages/`；`components/notifications/notification-item.tsx` 与 `components/posts/post-detail-view.tsx` 增加入口；`components/auth/account-bar.tsx` 增加全局未读会话徽标。
- 依赖顺序：`add-user-profile` → `add-user-notifications` → `add-direct-messages`。本 change 对 `user-notifications-pages` 的 delta 记为 ADDED，归档时必须先归档 `add-user-notifications`，否则 ADDED 的 requirement 会落到不存在的 capability 上。
- 已知风险：任何人可对任何人发起私信，本期无拉黑与举报；上线前评估最小化的「拒收私信」开关，不在本 change 范围。
- 数据只增：消息与会话不可删除，索引按 `(conversation_id, created_at)` 设计，分页用游标。
