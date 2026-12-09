# 帖子列表：互动统计与分页增强

## Why

站内公开列表 `/api/posts` 目前只有 6 个字段、单一 `page/size` 分页，且互动数据只能逐帖调用 `/interactions` 才能拿到。列表页因此无法呈现"哪篇更受欢迎"，也无法按热度发现内容；前端为每张卡片补计数要么发起 N 次请求，要么放弃展示。

现在做的原因：首页缺少站内新帖区块、卡片缺少互动信息，都卡在"列表一次拿不到计数"这一点上；cursor 分页则是列表继续变大后避免深翻页代价的前置能力。

推迟的代价：每增一个消费列表的地方（首页最新攻略、社区热榜）就要重复一遍"取列表 + 逐帖取计数"的拼接逻辑，请求数随卡片数线性增长；分页口径越晚统一，后续端点越多。

## What Changes

- `PostListItemResponse` 追加 3 个计数字段：`commentCount`、`upCount`、`collectCount`（命名对齐既有 `PostInteractionResponse`，不引入 `upVoteCount` / `bookmarkCount` 第二套叫法）。
- 列表响应由 4 键扩为 6 键：`{items, page, size, total, nextCursor, hasMore}`。
- 新增 cursor 分页：`cursor` + `size`，游标编码 `(published_at, id)`；与 `page` 互斥，同时出现返回 400。
- 新增排序参数 `sort`：`latest`（默认，`published_at DESC, id ASC`）、`upvotes`、`comments`；非法值返回 400。
- **BREAKING**（对规格内部而言）：`size` 上限由 50 提升到 100，`size=51..100` 从"400"变为"正常返回"；该上限在帖子列表、评论列表、我的收藏三处同步，避免三处口径分裂。
- cursor 仅允许与 `sort=latest` 组合；按计数排序只支持 `page/size` 模式，混用返回 400。
- `api-convention` 新增「分页参数与响应口径」Requirement，把原先只写在规则文件里的分页约定升级为规格真源。
- 评论列表与我的收藏只抬 `size` 上限，不提供 cursor。

## Out of Scope

- **不**改前端列表页的分页交互：仍走 `page` + 每页 12 条，cursor 作为后端先行能力。
- **不**在卡片上展示计数：`post-card.tsx` 本轮不改，计数字段只保证可用。
- **不**做首页「最新攻略」区块：另起 change（`add-homepage-latest-posts`），依赖本次的 `sort` 与计数字段。
- **不**新增"我的帖子 / 我的草稿"入口：草稿可见性规则不变，仍是作者凭详情页链接查看。
- **不**引入 `offset` / `limit` 参数别名：`page/size` 已经是 offset 语义，再加别名等于同一语义两套写法。
- **不**引入反范式计数列（`up_count` / `comment_count`）或物化排行榜：当前数据量下查询时聚合足够，切换条件写入 design.md。
- **不**改变列表可见性：仍是只含 `status='published' AND deleted_at IS NULL` 的帖子。
- **不**新增 `downCount`：踩数继续只在 `/interactions` 提供。

## Capabilities

### New Capabilities

（无）

### Modified Capabilities

- `posts-api`：公开列表的列表项字段（6 → 9 键）、分页模式（offset + cursor）、排序参数、`size` 上限与分页响应键集合。
- `api-convention`：新增跨端点的分页参数与响应口径 Requirement（两种模式互斥、`size` 默认 20 上限 100、分页响应 6 键、禁止 `offset`/`limit` 别名）。
- `post-comments`：`size` 上限 50 → 100，「分页参数越界」场景的边界值同步为 101。
- `post-collects`：`size` 上限 50 → 100；列表项形状与分页响应跟随帖子列表口径（新增 3 个计数字段与 `nextCursor` / `hasMore`）。

## Impact

- 后端（`backend/`）：
  - `controller/PostController.java`（新增 `cursor` / `sort` 绑定与互斥校验，`@Max` 50 → 100）
  - `controller/CommentController.java`、`controller/PostInteractionController.java`（`@Max` 同步 100）
  - `dto/PostListItemResponse.java`、`dto/PostPageResponse.java`（字段与键集合变化）
  - `service/PostService.java`（`toPage` 组装计数与 `nextCursor` / `hasMore`）
  - `repository/PostStore.java`、`JpaPostStore.java`、`PostJpaRepository.java`（cursor 条件、排序分支、批量计数）
  - 新增批量计数查询（投票/收藏/评论按 `post_id IN (:ids)` 聚合），禁止 N+1
  - `src/test/.../PostControllerTest`、`JpaPostStoreTest`、`ApiContractSnapshotTest`（快照与断言同步）
- 契约：`docs/api/openapi.json` 重新生成，`frontend/lib/api-schema.d.ts` 重新生成（`check-api-types.mjs` 会挡未重生成）
- 前端（`frontend/`）：类型随派生文件自动变化；`post-card.tsx`、`posts/page.tsx`、`pagination.tsx` 本轮不改行为
- 数据库：**无迁移**。计数依赖既有索引前缀：`uq_post_votes_post_user`、`uq_post_collects_post_user`、`idx_post_comments_thread`；`sort=upvotes|comments` 为聚合排序，无索引可服务（记录于 design）
- 门禁：`node .harness/gates/check.mjs`、`openspec validate --all --strict`
