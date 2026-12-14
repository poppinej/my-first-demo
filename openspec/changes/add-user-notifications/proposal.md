## Why

点赞、评论、收藏已经在写计数，但被互动的作者完全感知不到：有人点赞只看到 `upCount` 加一，有人评论要反复打开自己的帖子才发现，有人收藏则什么也看不到。内容创作者因此缺少正反馈，社区关系链也建立不起来。

通知还是私信的主要发起入口（从「谁赞了你」直接发起对话），所以它必须先于 `add-direct-messages` 落地。

## What Changes

- 新增 `notifications` 表与「通知」能力：点赞、评论、回复评论、收藏四类事件为帖子作者或被回复评论作者生成通知；自己的动作不通知自己。
- 新增四个端点：`GET /api/notifications?page&size`、`GET /api/notifications/unread-count`、`PATCH /api/notifications/{id}/read`、`POST /api/notifications/read-all`。
- **BREAKING**（对 `post-collects` 的可观察行为）：收藏由「只对本人可见」扩展为「收藏者对作者具名可见」。收藏列表仍只对本人开放，但作者会收到含收藏者昵称与头像的通知。`post-collects` 的 delta 记为 ADDED，并需在归档时修订其 Purpose 表述。
- 点赞与收藏取消时**物理删除**对应通知，保证「关系不存在 ⇒ 通知不存在」；评论与回复删除时通知保留，点进去呈现既有的「不存在或已删除」。
- 通知写入与主操作解耦：通知写失败只记日志，点赞、评论、收藏本身仍然成功。
- 新增 `/notifications` 页面：倒序列表、未读标记、单条已读、全部已读、空态、错误态与重试。
- 账户区新增「通知」入口与未读徽标；未读数为 0 时不显示徽标。
- 通知条目不预埋「发私信」入口：`/messages` 尚不存在，预埋会跳到 404，该入口留给 `add-direct-messages`。

## Capabilities

### New Capabilities

- `user-notifications-api`: 四类事件源、通知列表分页、未读计数、单条已读、全部已读、撤销清理与写入解耦的契约。
- `user-notifications-pages`: `/notifications` 页面的登录门禁、列表呈现、未读交互、空态与错误态。

### Modified Capabilities

- `post-collects`: 新增「收藏产生具名通知」的可观察行为，收藏者昵称与头像对帖子作者可见。
- `account-session`: 账户区新增「通知」入口与未读徽标，未读为 0 时不渲染徽标。

## Impact

- 后端：新增 `notifications` 表（`V7__create_notifications.sql`）、`entity/NotificationEntity`、`repository/Notification*`、`service/NotificationService`、`controller/NotificationController`、`dto/Notification*`；`VoteService`、`CollectService`、`CommentService` 增加通知写入调用。
- 后端：`docs/api/openapi.json` 与 `frontend/lib/api-schema.d.ts` 重新生成；`ApiContractSnapshotTest` 覆盖新端点。
- 前端：新增 `app/notifications/`、`components/notifications/`；`components/auth/account-bar.tsx` 增加入口与徽标；首页与 `/me` 的账户区随账户区读取多一次未读计数请求。
- 依赖：显示 `actor` 昵称与头像依赖 `add-user-profile` 已落地；本 change 不重复实现展示名兜底工具，直接复用 `DisplayName`。
- 数据增长：通知是无上限事件流，只分页不清理；索引按 `(recipient_id, created_at)` 与 `(recipient_id, read_at)` 设计。
