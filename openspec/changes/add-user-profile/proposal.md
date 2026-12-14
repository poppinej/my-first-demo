# Proposal

## Why

用户能注册、登录、发帖、评论，但系统里没有任何可编辑、可展示的身份：`GET /api/auth/me` 的 `nickname` 在契约上恒为 `null`，评论作者名由标识派生为「用户012345」，帖子列表与详情只返回 `authorId`。用户对自己的内容没有归属感，别人也无法判断是否值得互动。

后续的通知与站内信都必须回答「是谁赞了你 / 是谁给你发了消息」。资料契约与外显能力不先落地，两者都要先填占位再返工。

## What Changes

- `users` 表新增两列：`avatar_url`（可空，≤500 字符）、`bio`（可空，≤160 字符）；昵称复用既有 `nickname` 列。
- 新建 `user_interests` 表保存兴趣标签：一行一个标签，`UNIQUE(user_id, topic)`。
- 新增 `GET /api/me/profile`：读取本人完整资料（7 键）。
- 新增 `PUT /api/me/profile`：全量更新，四个键必须同时提交，显式 `null` / 空数组表示清空。
- 新增 `/me` 页面：服务端登录门禁 + 资料编辑表单 + 字段级错误 + 保存状态。
- 兴趣标签固定 6 个枚举：`food`、`history`、`nature`、`city-walk`、`shopping`、`nightlife`，0–5 个。
- **BREAKING** `GET /api/auth/me` 的 `nickname` 由「恒为 `null`」改为返回真实昵称或 `null`，键集合仍为 5 键。
- **BREAKING** 帖子列表项由 9 键扩为 11 键、详情由 10 键扩为 12 键，各新增 `authorName`、`authorAvatar`。
- **BREAKING** 评论条目新增 `authorAvatar`；`authorName` 改为「昵称优先、派生名兜底」，形状不变。
- 前端在帖子列表、帖子详情、评论区、首页账户区展示昵称与头像；无头像时用昵称首字符圆形占位。
- 新增可复用头像组件 `components/user/avatar.tsx`，供后续通知与私信复用。

## Capabilities

### New Capabilities

- `user-profile-api`: 本人资料的读取与全量更新契约，含四项字段的校验、字段级错误顺序、统一信封口径。
- `user-profile-pages`: `/me` 页面的登录门禁、表单回填与编辑、保存状态、字段错误呈现、双视口与可访问性。

### Modified Capabilities

- `auth-api`: `/api/auth/me` 的 `nickname` 语义由「恒为 `null`」改为真实值。
- `post-comments`: 评论 `authorName` 改为昵称优先、派生兜底；新增 `authorAvatar`。
- `posts-api`: 列表项与详情新增 `authorName`、`authorAvatar`，键集合数量变化。
- `posts-pages`: 帖子列表与详情新增作者昵称与头像的展示。
- `account-session`: 账户区由「显示邮箱本地部分」改为「昵称优先、无昵称回退邮箱本地部分」，并新增指向 `/me` 的入口。

## Impact

- 后端：`UserEntity`、新增 `UserInterestEntity` 与迁移 `V6__add_user_profile.sql`、新增 controller / service / repository、`AuthUser` 与 `/api/auth/me` 的读取、帖子与评论 DTO 组装、`ApiContractSnapshotTest` 快照。
- 契约：`docs/api/openapi.json` 需重新生成，前端 `lib/api-schema.d.ts` 需重新派生。
- 前端：新增 `app/me/`、`components/user/`；修改 `components/posts/post-card.tsx`、`components/posts/comment-*`、`components/auth/account-bar.tsx`、`lib/session.ts`（`SessionUser` 增加 `nickname`）。
- 规格：`auth-api`、`post-comments`、`posts-api`、`posts-pages`、`account-session` 五份既有断言被修改，归档时合并。
- 数据：存量用户 `nickname` 保持 `NULL`，展示层一律兜底派生名，不回填。
