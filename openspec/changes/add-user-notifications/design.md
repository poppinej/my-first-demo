# Design

## 1. 背景与目标

互动写端点已经在落库，但事件没有下游。本 change 把「谁做了什么」变成接收人可读、可标读的通知流，并把入口放到账户区。

**目标**：四类事件可靠落成通知、撤销时不留脏数据、主操作不被通知拖垮、未读口径只有一个来源。

**非目标**：实时推送（WebSocket / SSE）、系统公告、按类型筛选、通知删除、保留期清理、私信入口。

**前置依赖**：`add-user-profile` 已归档（复用 `common/DisplayName`、`components/user/avatar.tsx` 与三分支会话读取）。本 change 不重复实现这三样。

## 2. 数据模型

### 2.1 `notifications`

| 列 | 类型 | 约束 / 说明 |
| --- | --- | --- |
| 公共列 | 继承 `BaseEntity` | 雪花主键、`created_at` / `updated_at` / `deleted_at` / `version` |
| `recipient_id` | `BIGINT NOT NULL` | 接收人；`post_comment` / `post_vote` / `post_collect` 为帖子作者，`comment_reply` 为被回复顶层评论作者 |
| `actor_id` | `BIGINT NOT NULL` | 操作者 |
| `type` | `VARCHAR(32) NOT NULL` | `CHECK` 四枚举：`post_vote`、`post_comment`、`comment_reply`、`post_collect` |
| `post_id` | `BIGINT NOT NULL` | 目标帖子 |
| `post_title` | `VARCHAR(200) NOT NULL` | 事件发生时的标题快照 |
| `comment_id` | `BIGINT NULL` | 仅 `comment_reply` 有值，其余为 `NULL` |
| `read_at` | `DATETIME(3) NULL` | `NULL` 即未读；由 service 用注入的 `Clock` 写入 |

索引：`idx_notifications_recipient_created (recipient_id, created_at)`、`idx_notifications_recipient_unread (recipient_id, read_at)`、`idx_notifications_source (post_id, actor_id, type)`。迁移文件 `V7__create_notifications.sql`。

**为什么冗余 `post_title`**：规格要求帖子删除或撤回草稿后条目仍显示「事件发生时的标题」。不在本表留快照就必须 join 一个已经不可见的帖子，取不到值。

**为什么没有唯一键**：`post_vote` / `post_collect` 的幂等由 `post_votes` / `post_collects` 自身的 `UNIQUE` 保证——只有首次插入成功才写通知；评论与回复通知天然允许多条。加唯一键反而挡不住 `comment_id IS NULL` 的场景（`NULL` 不参与去重）。

**删除策略**：本表属「可撤销关系表」门类，取消点赞 / 取消收藏时**物理删行**，`deleted_at` 恒为 `NULL`，与 `post_votes` / `post_collects` 一致。

## 3. 事件写入

### 3.1 单一入口

`service/NotificationService` 暴露两个方法：

- `record(NotificationType type, long recipientId, long actorId, long postId, String postTitle, Long commentId)`：`recipientId == actorId` 时直接返回；否则插入一行未读通知。
- `revoke(long recipientId, long actorId, NotificationType type, long postId)`：物理删除对应行。

### 3.2 与主操作解耦

`record` 与 `revoke` 标注 `@Transactional(propagation = Propagation.REQUIRES_NEW)`，调用方用 try/catch 包住并只记 `WARN` 日志。理由：主操作（点赞、收藏、评论）本身不建事务，通知写入必须成为独立事务；`REQUIRES_NEW` 让它在未来主操作被包进事务时仍然独立回滚，捕获异常后不影响外层。

### 3.3 调用点

| 事件 | 落点 | 写入 / 撤回 |
| --- | --- | --- |
| 点赞 | `VoteService.vote` | 首次插入成功 → `record(post_vote, 帖子作者, 投票者, postId, 标题, null)`；取消 → `revoke` |
| 收藏 | `CollectService.collect` | 首次插入成功 → `record(post_collect, …)`；取消 → `revoke` |
| 顶层评论 | `CommentService.create`（`parentId == null`） | `record(post_comment, 帖子作者, 评论者, postId, 标题, null)` |
| 回复评论 | `CommentService.create`（`parentId != null`） | `record(comment_reply, 父评论作者, 回复者, postId, 标题, 新回复 id)` |

标题取 `PostService` 已加载的帖子实体，不额外查询。评论软删除不 `revoke`（规格要求通知保留）。

## 4. 接口设计

### 4.1 端点

| 方法 | 路径 | 成功 | 失败 |
| --- | --- | --- | --- |
| `GET` | `/api/notifications?page&size` | 200 + `items` / `page` / `size` / `total` | 400、401、403、423 |
| `GET` | `/api/notifications/unread-count` | 200 + `unreadCount` | 401、403、423 |
| `PATCH` | `/api/notifications/{id}/read` | 200 + 更新后 `unreadCount` | 401、403、404、423 |
| `POST` | `/api/notifications/read-all` | 200 + `updatedCount` | 401、403、423 |

DTO 用 `record`，放 `dto/`：`NotificationResponse`、`NotificationPageResponse`、`UnreadCountResponse`、`ReadAllResponse`；`id` / `actorId` / `postId` / `commentId` 一律 `String`。

### 4.2 字段扁平而非嵌套

PRD 草案写的是 `actor{id, nickname, avatarUrl}` 与 `target{...}` 嵌套。实现改为扁平十一键：`actorId`、`actorName`、`actorAvatar`、`postId`、`postTitle`、`commentId`。理由：与 `CommentResponse`、`PostListItemResponse` 的既有形状一致，前端不必为同一类信息写两套解构；嵌套不带来任何校验收益。

### 4.3 已读语义

- 单条：先按 `(id, recipient_id)` 查，查不到 404（不区分「不存在」与「不是你的」）；`read_at` 为 `NULL` 时写入 `clock.instant()`，已读则原样返回，保证重复调用返回 200 且时间不变。
- 全部：单条 `UPDATE ... SET read_at = ? WHERE recipient_id = ? AND read_at IS NULL`，返回受影响行数；已读行不被改写。

### 4.4 鉴权

四个端点都用 `ViewerResolver.subject`（写语义，401 / 403 / 423 由既有认证链产生）；归属校验在 service 层完成，controller 不做判断。

## 5. 前端

### 5.1 文件归属

| 文件 | 类型 | 职责 |
| --- | --- | --- |
| `lib/notifications.ts` | 服务端读 + 类型 | 列表与未读计数的读取；`Schema<'NotificationResponse'>` 派生 |
| `app/notifications/page.tsx` | async server component | 门禁、三分支取数、列表组合 |
| `app/notifications/loading.tsx` | server component | 骨架 |
| `app/notifications/actions.ts` | `'use server'` | 重试，`revalidatePath('/notifications')` |
| `components/notifications/notification-list.tsx` | client 叶子 | 全部已读、点击标读、错误提示 |
| `components/notifications/notification-item.tsx` | 展示组件 | 头像、动作文案、标题、时间、未读标识 |
| `app/api/notifications/[id]/read/route.ts` | 同源转发 | `PATCH` → `forwardBackendRequest` |
| `app/api/notifications/read-all/route.ts` | 同源转发 | `POST` → `forwardBackendRequest` |

浏览器不直连后端（ADR-0005）：两个写端点必须走同源转发；列表与计数由服务端组件直接读 `BACKEND_URL`。

### 5.2 点击即标读

条目是 `<Link href={target}>`，`onClick` 里 fire-and-forget 调标读并 `router.refresh()` 更新时间；标读失败只影响下次进入时的未读状态，不阻断导航。目标地址：非回复类 `/posts/{postId}`；`comment_reply` 为 `/posts/{postId}#comment-{commentId}`。

### 5.3 账户区徽标

`AccountBar` 在已登录分支读取未读计数；失败时按 0 处理（不渲染徽标），不阻塞账户区其余元素。徽标用 `aria-label="{n} 条未读通知"`，数字用 `aria-hidden` 避免重复朗读。

### 5.4 文案（中文）

`赞了你的攻略`、`评论了你的攻略`、`回复了你的评论`、`收藏了你的攻略`；页面标题 `通知`；全部已读按钮 `全部标为已读`；空态 `暂无通知` / `收到点赞、评论或收藏后会出现在这里`；错误态 `通知暂时打不开`。

## 6. 方案对比

| 决策 | 采纳 | 否决 | 理由 |
| --- | --- | --- | --- |
| 标题展示 | `post_title` 快照列 | 运行时 join 帖子 | 目标删除或撤回后 join 不到标题，规格要求仍显示原题 |
| 通知写入 | `REQUIRES_NEW` 独立事务 + 调用方捕获 | 与主操作同事务 | 同事务下通知失败会把点赞一起回滚 |
| 撤销清理 | 物理删行 | 软删除 + 过滤 | 关系不存在即通知不存在；软删除会让未读计数与唯一口径都要额外过滤 |
| 列表字段 | 扁平十一键 | PRD 草案的 `actor` / `target` 嵌套 | 与既有 DTO 一致，少一层解构 |
| 未读口径 | 每次 `COUNT` 统计 | 计数器列 + 增减维护 | 计数器会在并发与撤销下漂移，规模小无需缓存 |
| 单条已读 | `PATCH` | `POST` | 改的是 `read_at` 一个状态位，`PATCH` 语义准确；项目已有 `@PatchMapping` 先例 |
| 评论定位 | 详情页锚点 `#comment-<id>` | 通知里内联评论全文 | 内联会让通知列表承担评论正文渲染，锚点复用既有详情页 |

## 7. 风险与回滚

| 风险 | 触发条件 | 影响 | 缓解 |
| --- | --- | --- | --- |
| 首页多一次请求 | 已登录渲染账户区 | 首屏变慢 | 未读数与 `/api/auth/me` 并行发起；失败静默 |
| 收藏通知的可观察性变化 | 作者看到收藏者身份 | 与 `post-collects` Purpose 的「只对本人可见」表述冲突 | proposal 显式标 BREAKING；归档时修订 Purpose；delta 用 ADDED |
| 通知表增长 | 事件流无上限 | 列表变慢 | 两个接收人索引 + 分页；不做清理任务 |
| 通知写入拖慢主操作 | 每次点赞多一次插入 | 写延迟上升 | 单行插入、无额外查询；失败只记日志 |
| 锚点改造波及详情页 | 详情页评论渲染变化 | 既有详情页测试红 | 锚点为空时行为不变；先补锚点测试再改渲染 |
| 与 `add-user-profile` 并行实施 | 两个 change 同时改账户区与帖子 DTO | 合并冲突 | 按 proposal 的依赖顺序实施：先归档个人中心，再开通知 |

**回滚方式**：删除 `app/notifications/`、`components/notifications/`、`app/api/notifications/`、通知相关后端文件与迁移；恢复 `VoteService` / `CollectService` / `CommentService` 的通知调用；`notifications` 表可保留为空，不影响既有查询。
