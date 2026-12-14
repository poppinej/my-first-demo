# Design

## 1. 背景与目标

把「读者」变成「可对话的人」：一对一会话、纯文本消息、会话列表与历史加载、进入即标读，并从通知条目与帖子作者区提供发起入口。

**目标**：同一对用户只有一个会话、历史翻页不重不漏、未读口径与徽标一致、发起路径可达。

**非目标**：实时推送、群聊、富媒体、撤回与删除、拉黑与举报、用户搜索、已读回执。

**前置依赖**：`add-user-profile`（`DisplayName`、`Avatar`、三分支读取）与 `add-user-notifications`（通知条目上的私信入口挂载点）均已归档。

## 2. 数据模型

### 2.1 `conversations`

| 列 | 类型 | 约束 / 说明 |
| --- | --- | --- |
| 公共列 | 继承 `BaseEntity` | `deleted_at` 恒为 `NULL`（本期不可删除会话） |
| `user_low_id` | `BIGINT NOT NULL` | `min(发起人, 对端)` |
| `user_high_id` | `BIGINT NOT NULL` | `max(发起人, 对端)` |
| `last_message_at` | `DATETIME(3) NULL` | 空会话为 `NULL` |
| `last_message_body` | `VARCHAR(1000) NULL` | 最后一条消息的正文快照 |

约束：`UNIQUE(user_low_id, user_high_id)`（唯一键不含 `deleted_at`，因为本表不做软删除）；`KEY idx_conversations_low (user_low_id, last_message_at)`、`KEY idx_conversations_high (user_high_id, last_message_at)`。

**为什么归一化**：`(A,B)` 与 `(B,A)` 若是两行，同一对用户会有两个会话，且并发双向发起时无法靠唯一键兜底。写入前在 service 里取 `min` / `max`。

**为什么冗余 `last_message_body`**：会话列表要显示摘要。若逐会话查最后一条消息，20 条列表就是 20 次额外查询；冗余后列表零额外查询。

### 2.2 `messages`

| 列 | 类型 | 约束 / 说明 |
| --- | --- | --- |
| 公共列 | 继承 `BaseEntity` | `deleted_at` 恒为 `NULL`（本期不可删除消息） |
| `conversation_id` | `BIGINT NOT NULL` | 无物理外键 |
| `sender_id` | `BIGINT NOT NULL` | 发送者 |
| `body` | `VARCHAR(1000) NOT NULL` | 1–1000 码点，`CHECK` |
| `read_at` | `DATETIME(3) NULL` | 收件人读取时刻；发送者自己的消息恒为 `NULL` 且不计入未读 |

索引：`idx_messages_conversation_created (conversation_id, created_at, id)`、`idx_messages_unread (conversation_id, sender_id, read_at)`。迁移文件 `V8__create_conversations_and_messages.sql`。

### 2.3 未读口径

- **会话级未读**：`messages` 中 `sender_id <> 我 AND read_at IS NULL` 的条数。
- **全局未读会话数**：上述条数大于 0 的会话个数，一条聚合查询完成。
- **进入会话标读**：`UPDATE messages SET read_at = ? WHERE conversation_id = ? AND sender_id <> ? AND read_at IS NULL`，幂等。
- **会话列表的未读数**：对当前页的会话 ID 集合做一次 `GROUP BY conversation_id` 聚合，禁止逐会话 `COUNT`。

发送者自己的消息不设 `read_at`，因此「自己发的消息不计未读」由 `sender_id <> 我` 保证，而不是靠额外状态位。

## 3. 接口设计

### 3.1 端点

| 方法 | 路径 | 成功 | 失败 |
| --- | --- | --- | --- |
| `POST` | `/api/messages/conversations` | 200 + 会话摘要 | 400、401、403、404、423 |
| `GET` | `/api/messages/conversations?page&size` | 200 + 会话分页 | 400、401、403、423 |
| `GET` | `/api/messages/conversations/{id}?before&size` | 200 + 会话摘要 + 消息页 | 400、401、403、404、423 |
| `POST` | `/api/messages/conversations/{id}/messages` | 200 + 新消息 | 400、401、403、404、415、423 |
| `GET` | `/api/messages/unread-count` | 200 + `unreadConversations` | 401、403、423 |

DTO 用 `record`，放 `dto/`：`ConversationResponse`、`ConversationPageResponse`、`MessageResponse`、`MessagePageResponse`、`UnreadConversationsResponse`；所有标识字段为 `String`。

### 3.2 游标

新增 `repository/MessageCursor`（`createdAt` + `id`）与 `MessageCursorCodec`（`Base64URL(millis:id)`，无填充），结构与 `PostCursorCodec` 一致。查询按 `(created_at DESC, id DESC)` 取 `before` 之前的一页；下一页游标由本页最末条编码，没有更多时为 `null`。

不抽公共游标类：`PostCursorCodec` 的字段名与错误文案绑定 `publishedAt` 语义，抽象会让两边都变难读。

### 3.3 幂等创建

`POST /api/messages/conversations` 的流程：校验对端（存在、未注销、不是自己）→ 归一化 `low/high` → 按唯一键查询 → 命中即返回 → 未命中插入 → 撞唯一键（并发）则回查并返回已有会话。空会话落库但 `last_message_at` 为 `NULL`，列表查询过滤 `last_message_at IS NOT NULL`。

**为什么空会话也落库**：`/messages/new?to=` 需要拿到会话标识才能重定向；不落库就得把「创建」推迟到第一条消息，页面无法给出稳定地址。

### 3.4 GET 详情带标读

`GET /api/messages/conversations/{id}` 在返回消息前执行标读。这是对「GET 无副作用」的已知豁免，理由是产品规格要求「进入会话即已读」，拆成独立端点会让前端多一次请求且容易漏调。标读幂等，重复进入不改写已读时刻。

### 3.5 发送

`POST .../messages`：`@Valid` 校验正文 1–1000 码点（去首尾空白后非空）→ 归属校验 → 插入消息 → 同一事务内更新会话的 `last_message_at` 与 `last_message_body`。归属失败与不存在统一 404。

## 4. 前端

### 4.1 文件归属

| 文件 | 类型 | 职责 |
| --- | --- | --- |
| `lib/messages.ts` | 服务端读 + 类型 | 会话列表、详情、全局未读；`Schema<'ConversationResponse'>` 等派生 |
| `app/messages/page.tsx` | async server component | 门禁、列表、空态、错误态 |
| `app/messages/[id]/page.tsx` | async server component | 门禁、详情首屏、组合对话组件 |
| `app/messages/new/page.tsx` | async server component | 读 `to`、创建或取回会话、重定向或渲染「用户不可用」 |
| `components/messages/conversation-list.tsx` | 展示组件 | 会话行：头像、名称、摘要、时间、未读徽标 |
| `components/messages/conversation-view.tsx` | client 叶子 | 消息气泡、加载更早、发送、滚动定位 |
| `app/api/messages/conversations/route.ts` | 同源转发 | `POST` 创建或取回 |
| `app/api/messages/conversations/[id]/route.ts` | 同源转发 | `GET` 更早消息 |
| `app/api/messages/conversations/[id]/messages/route.ts` | 同源转发 | `POST` 发送 |

浏览器不直连后端（ADR-0005）：写端点与「加载更早」都走同源转发；列表与首屏由服务端组件直接读。

### 4.2 对话页交互

- 首屏按时间正序渲染（接口给的是倒序，页面 `reverse()`），进入后滚动到底部。
- 「加载更早」把新到的一页 `reverse()` 后前插；前插后用「加载前后 `scrollHeight` 差」修正 `scrollTop`，避免视口跳动。
- 发送成功把新消息追加到末尾并清空输入框；失败保留正文并显示错误。提交中用 `pending` 状态禁用按钮。
- 消息正文用 `whitespace-pre-wrap break-words` 渲染，不解析 Markdown。

### 4.3 入口

- 通知条目：`/messages/new?to=<actorId>`，用 `<Link>`，不触发条目的 `onClick` 标读（阻止冒泡）。
- 帖子作者区：`post-detail-view` 新增可选 `messageHref`，由页面在「已登录且非作者」时注入；`isAuthor` 为真或匿名时不传。
- 账户区：新增「私信」入口与全局未读会话徽标，读取方式与通知徽标一致（失败按 0）。

### 4.4 文案（中文）

`私信`、`暂无会话`、`从帖子或通知中找到作者发起对话`、`加载更早消息`、`发送`、`消息不能为空`、`消息不能超过 1000 字`、`该用户不可用`、`用户已注销`、`会话不存在`。

## 5. 方案对比

| 决策 | 采纳 | 否决 | 理由 |
| --- | --- | --- | --- |
| 会话唯一性 | `UNIQUE(low, high)` + 归一化写入 | 每个方向各存一行 | 双向各一行会产生两个会话，并发发起无法靠唯一键兜底 |
| 最后消息 | 会话表冗余 `last_message_body` / `last_message_at` | 列表时逐会话查最后一条 | 20 条列表 = 20 次额外查询 |
| 未读存储 | `messages.read_at` | 会话级 `last_read_at` | 会话级时间点无法表达「部分已读」，且两端口径容易漂移 |
| 历史分页 | `before` 游标 | `page` / `size` | 新消息插入会让页码翻页重复或漏项；已按 `api-conventions` 显式申请豁免 |
| 标读时机 | GET 详情内标读 | 独立 `POST /read` 端点 | 前端多一次请求且容易漏调；标读幂等，副作用可控 |
| 空会话 | 落库但列表隐藏 | 不落库 | 不落库则 `/messages/new` 无法给出稳定地址 |
| 未读聚合 | 当前页会话集合一次 `GROUP BY` | 逐会话 `COUNT` | 同样避免 N+1 |

## 6. 风险与回滚

| 风险 | 触发条件 | 影响 | 缓解 |
| --- | --- | --- | --- |
| 陌生人骚扰 | 任意用户可对任意用户发起 | 无处置手段 | 已知风险；上线前评估最小「拒收私信」开关，不在本 change |
| 并发建会话 | 双方同时发起 | 可能插入两次 | 唯一键兜底，捕获冲突后回查 |
| 消息只增 | 无删除能力 | 表持续增长 | `(conversation_id, created_at, id)` 索引 + 游标分页 |
| GET 带副作用 | 爬虫或预取触发标读 | 未读被提前清零 | 仅同源页面调用；`cache: 'no-store'`；不暴露给外部预取 |
| 入口依赖前两个 change | 通知/作者区尚未落地 | 无法挂载入口 | 严格按 profile → notifications → messages 顺序实施与归档 |
| 长消息撑破布局 | 1000 字无空格 | 移动端横向滚动 | `break-words`；双视口截图 |

**回滚方式**：删除 `app/messages/`、`components/messages/`、`app/api/messages/`、私信相关后端文件与迁移；移除通知条目与作者区的私信入口；两张表可保留为空，不影响既有查询。
