# Design

## 1. 背景与目标

本 change 同时解决两件事：让用户拥有可编辑的资料，并让资料在评论、帖子与账户区可见。后者必须与前者同批交付，因为通知与私信都要显示「是谁」，而 `authorName` 的派生兜底逻辑一旦分散实现，三处会漂移。

**目标**：四项资料可读写、校验可定位、外显有兜底、存量空昵称不报错。

**非目标**：头像上传、公开用户主页、昵称唯一、改密与注销、兴趣推荐、通知与私信。

## 2. 数据模型

### 2.1 `users` 两列

| 列 | 类型 | 约束 | 理由 |
| --- | --- | --- | --- |
| `avatar_url` | `VARCHAR(500) NULL` | 无默认值 | 与校验上限一致；可空表示未设置 |
| `bio` | `VARCHAR(160) NULL` | 无默认值 | 与校验上限一致 |

迁移文件 `V6__add_user_profile.sql`，只 `ALTER TABLE users ADD COLUMN`，不回填、不改既有列。

### 2.2 `user_interests`

| 列 | 类型 | 约束 |
| --- | --- | --- |
| 公共列 | 继承 `BaseEntity` | 雪花主键、`created_at` / `updated_at` / `deleted_at` / `version` |
| `user_id` | `BIGINT NOT NULL` | 索引，不建物理外键 |
| `topic` | `VARCHAR(32) NOT NULL` + `CHECK` 六枚举 | — |
| 唯一键 | `UNIQUE(user_id, topic)` | 唯一键不含 `deleted_at` |

**为什么是可撤销关系表**：兴趣是「用户与标签」的关系，行存在即成立。全量更新时按 `user_id` 物理删除旧行再插入新行，理由与 `post_votes` / `post_collects` 相同（`database-convention` 的「可撤销关系表允许物理删除行」），避免 `deleted_at` 让唯一索引失效。

### 2.3 昵称列可空性修正

`V1__create_users.sql` 的 `nickname` 允许 `NULL`，`UserEntity` 却标 `nullable = false`。本 change 把实体改为可空，与库对齐；**不改库表**（避免存量数据迁移与锁表）。

## 3. 接口设计

### 3.1 端点

| 方法 | 路径 | 成功 | 失败 |
| --- | --- | --- | --- |
| `GET` | `/api/me/profile` | 200 + 7 键资料 | 401/403/423 |
| `PUT` | `/api/me/profile` | 200 + 更新后 7 键资料 | 400 字段错误 |

DTO 用 `record`，放 `dto/`：`UserProfileResponse`（`id` 为 `String`）、`UserProfileUpdateRequest`（四键，允许 `null`）。controller 只做绑定、`@Valid` 与委派；业务失败抛 `BusinessException(ErrorCode.X)`。

### 3.2 全量更新事务

`PUT` 在一个事务内完成：更新 `users` 两列与 `nickname` → 删除该用户全部 `user_interests` → 批量插入新标签。任一步失败整体回滚。校验在事务之前完成，避免「先写后校验」。

### 3.3 字段校验落点

| 字段 | 规则 | 落点 |
| --- | --- | --- |
| `nickname` | 去空白后 2–32 码点；禁控制字符；不唯一 | 自定义校验（码点计数不能用 `@Size`） |
| `avatarUrl` | 可空；`https://`；合法 URI；≤500；无空白 | 自定义校验 |
| `bio` | 可空；≤160 码点；空白归一化 `null` | 自定义校验 + service 归一化 |
| `interests` | ≤5；六枚举；重复即 400 | 自定义校验 |

码点计数统一用 `codePointCount(0, length)`，与前端字符计数口径一致。

### 3.4 字段错误顺序

`data.fields` 固定按 `nickname`、`avatarUrl`、`bio`、`interests` 排列。实现上用有序列表显式组装，不依赖 `HashMap` 迭代顺序。

## 4. 外显改造

### 4.1 派生名与头像的单一来源

新建展示名工具（如 `common/DisplayName.java`）：`displayName(id, nickname)` 返回昵称或 `用户` + 末 6 位。评论、帖子、账户区三处复用，禁止各自实现。

### 4.2 后端组装

- `AuthUser` 的 `nickname` 从 `null` 改为真实值；`AuthUserResponse` 键集合不变。
- 帖子列表与详情 DTO 各加 `authorName`、`authorAvatar`；列表页用 `IN` 批量查作者资料，禁止逐条查询（N+1）。
- 评论 DTO 加 `authorAvatar`，`authorName` 改用展示名工具。

### 4.3 前端展示

- `components/user/avatar.tsx`：原生 `<img>` + `onError` 首字符占位，尺寸 `sm`（列表/评论 32）与 `md`（详情/`/me` 96）。
- `components/posts/post-card.tsx` 增加作者行；帖子详情增加作者区；评论条目增加头像。
- `components/auth/account-bar.tsx`：昵称优先、回退邮箱本地部分，新增「个人资料」入口。
- `lib/session.ts` 的 `SessionUser` 增加 `nickname`，`readUser` 同步读取。

## 5. 前端 `/me` 页面

结构与状态矩阵见 `docs/design/add-user-profile.md` 第 1–6 节，本文件只固化三条实现约束：

1. **三分支取数**：`getCurrentUser()` 目前把非 200 与网络失败都折叠为 `null`，无法区分「未登录」与「后端故障」。新增可区分 `unauthorized | unavailable | ready` 的读取函数，`/me` 用它；`/assistant` 继续用 `getCurrentUser()`，行为不变。
2. **头像用原生 `<img>`**：任意用户域名无法预置 `remotePatterns`，沿用 `post-card.tsx` 的 ADR-0010 豁免，不引入 `next/image` 与 `unoptimized`。
3. **兴趣用 `Button` toggle**：`aria-pressed` 表达选中，达到 5 个时未选项 `disabled`；不新增 `ui/checkbox` 原子组件。

## 6. 方案对比

| 决策 | 采纳 | 否决 | 理由 |
| --- | --- | --- | --- |
| 兴趣存储 | 独立 `user_interests` 表 + 物理删行重建 | `users.interests` 存 JSON 列 | JSON 列无法用唯一键防重，也无法按标签反查；后续推荐扩展受限 |
| 兴趣存储 | 同上 | 逗号分隔字符串列 | 同上，且校验与排序只能在应用层做 |
| 昵称可空性 | 改实体为可空 | 迁移库表为 `NOT NULL` + 回填派生名 | 回填会批量写库并固化假昵称；展示层兜底已足够 |
| `PUT` 语义 | 全量更新，四键必填 | 部分更新（省略即保持） | 前端只有一个保存按钮，全量语义让「清空」显式可表达；部分更新会让「清空简介」与「不修改简介」无法区分 |
| 兴趣重复项 | 返回 400 | 静默去重 | 静默修改用户输入，与 `tag-input` 的「不静默纠正」原则冲突 |
| 作者资料查询 | `IN` 批量查询 | 逐条查询作者 | 列表 20 条会产生 20 次额外查询 |
| `/me` 门禁 | 502 → 错误态 | 沿用 `/assistant` 的 502 → 登录页 | 把后端故障误报成登出；PRD 明确要求错误态 |

## 7. 兼容性与风险

| 风险 | 触发条件 | 影响 | 缓解 |
| --- | --- | --- | --- |
| 契约快照变化 | 三处响应新增字段 | `ApiContractSnapshotTest` 红 | 先改快照断言再改 DTO；同步 `openapi.json` 与 `api-schema.d.ts` |
| 存量 `nickname` 为 `NULL` | 老账号从未设置昵称 | 实体 `nullable=false` 导致读取异常 | 本 change 将实体改为可空；所有展示走派生名兜底 |
| 列表 N+1 | 作者资料逐条查询 | 列表接口变慢 | 强制 `IN` 批量；测试用查询计数断言 |
| 外链头像不可控 | 任意域名 404 或防盗链 | 破图 | 前端首字符占位；后端只校验格式，不探测可达性 |
| 账户区改动波及首页 | `account-bar` 被首页与帖子页共用 | 既有快照或单测失败 | 先更新 `account-session` 断言，再改组件；双视口截图 |
| 评论 `authorName` 语义变化 | 既有测试断言派生名 | 单测红 | 测试改为「有昵称用昵称、无昵称派生」两例 |

**兼容性**：三处响应均为新增键或语义放宽，不删除字段；`authorName` 类型不变。对既有前端消费者向后兼容。

**回滚方式**：删除 `app/me/`、`components/user/`、新增后端 controller/service/repository/DTO 与迁移；恢复 5 份 spec 的 delta；`users` 两列与 `user_interests` 表可保留为空，不影响既有查询。
