# Design

## Context

见 `proposal.md` 的 Why。约束现状（2026-12 代码）：

- `GET /api/posts` 走 `PostController.list` → `PostService.list` → `JpaPostStore.findPublished`，后者用三条查询：计数、取 id（`ORDER BY published_at DESC, id ASC LIMIT/OFFSET`）、`findAllById` 回表。
- `PostPageResponse` 被两条路径共用：公开列表与「我的收藏」（`PostInteractionService.myCollections` → `CollectService.mine` → `PostService.toPage`）。改它的形状会同时改到收藏列表。
- 互动计数目前只在 `VoteService.tally` / `CollectService.tally` 里按单帖 `COUNT`；评论数没有任何聚合入口。
- 索引：`posts(status, deleted_at, published_at)`、`post_votes` 唯一键 `(post_id, user_id)`、`post_collects` 唯一键 `(post_id, user_id)`、`post_comments(post_id, parent_comment_id, deleted_at, created_at)`。计数所需的前缀都在。
- `frontend/lib/api.ts` 的 `Payload<K> = Required<Schema<K>>`：契约里新增的字段在前端立即成为必填，测试夹具必须补齐。

## Goals / Non-Goals

**Goals:**

- 列表一次请求返回每篇帖子的三项计数，口径与 `/interactions` 可对照。
- 为列表提供 cursor 与 offset 两种分页，两者互斥且响应同形。
- 提供三种排序，且并列时有确定次序。
- 把「分页参数与响应口径」从规则文件升级为 `api-convention` 规格真源。

**Non-Goals:**

- 不引入反范式计数列、物化视图或缓存层。
- 不让 cursor 支持计数排序。
- 不改前端分页交互与卡片展示。
- 不新增数据库迁移。

## Decisions

### D1 计数字段命名对齐既有互动快照

采用 `commentCount`、`upCount`、`collectCount`，与 `PostInteractionResponse` 的 `upCount` / `collectCount` 同名同义。

- 否决 `upVoteCount` / `bookmarkCount`：同一概念两套字段名，前端要维护映射，且「收藏」在本项目一直叫 collect。
- 否决把 `downCount` 一并放入：列表页没有踩的展示位置，多一个字段就多一次聚合。

### D2 `commentCount` 口径：未软删除的评论全量（含回复）

`COUNT(*) FROM post_comments WHERE post_id = ? AND deleted_at IS NULL`。

- 否决「只数可见顶层评论」：那与 `CommentPageResponse.total` 的语义（可见顶层）耦合，回复一多就与用户直觉相差很远。
- 否决把「已删除但有回复的占位顶层评论」计入：它是占位，不是内容。
- 与 `CommentResponse.replyCount` 的关系：列表的 `commentCount` = 各顶层 `1 + replyCount` 之和 + 可见性差异（占位顶层不计），不作为测试断言的可推导等式，测试单独固定口径。

### D3 计数走批量聚合，一页固定三条查询

新增 `repository/PostStatsQuery`，输入一页的 `postIds`，输出 `Map<Long, PostStats(commentCount, upCount, collectCount)>`，内部三条 `GROUP BY post_id` 语句，未命中的 id 补零。

- 否决逐帖调用 `VoteService.tally`：一页 20 条会放大成 60 次查询。
- 否决把计数塞进主查询的标量子查询：返回列会与 `findAllById` 的实体映射打架，且 `sort` 分支已经让主查询变复杂。
- 代价：一页列表由 3 条查询变成 6 条（计数、取 id、回表、投票、收藏、评论）。

### D4 cursor 编码 `(published_at, id)`，仅配 `sort=latest`

- 排序键必须是不可变且与游标可比：`published_at` 与现状 `ORDER BY` 一致，`id` 作并列消歧。
- 编码：`Base64URL(publishedAtEpochMillis + ":" + id)`，不带填充；解码失败或字段缺失 → `40000`，`field=cursor`。
- 取 `size + 1` 条判定 `hasMore`，返回前 `size` 条；`nextCursor` 由本页末条编码。
- 否决 `created_at` 作游标键：与列表既有「最新发布」语义不符，且要改 `posts-api` 已有排序场景。已知代价见 Risks。
- 否决对计数排序也提供 cursor：计数会变，游标没有稳定含义，翻页会重复或跳过。

### D5 计数排序只支持 offset 模式

`sort=upvotes|comments` 时忽略/拒绝 cursor（本设计选择拒绝，返回 400，`field=cursor`）。排序 SQL：

```
ORDER BY <聚合计数> DESC, published_at DESC, id ASC
```

- 否决「先按计数排序再按 id 分页」的简化：并列时次序不稳定，违反「排序稳定」场景。
- 否决在 service 层内存排序：会破坏分页正确性（必须先全量取回）。

### D6 `size` 上限 50 → 100，三处同步

帖子列表、评论列表、我的收藏同时改 `@Max(100)`，规格同步。只改一处的后果是三处分页口径分裂，而 `api-conventions.md` 明确要求一致。

- 否决「只给 posts 放到 100」：属于同一语义的分叉，评审会被拒。
- 否决「保持 50」：与本次需求冲突，且 cursor 模式下 `size` 与 offset 的 `size` 共用同一个上限，没有理由分开。

### D7 分页响应统一为 6 键，收藏列表复用同一形状

`PostPageResponse` 扩为 `{items, page, size, total, nextCursor, hasMore}`；收藏列表继续复用该 record，`nextCursor` 恒为 `null`，`hasMore = offset + items < total`。

- 否决为 cursor 另建 DTO：两套形状意味着前端要判两种类型，且 `toPage` 要被复制。
- 否决让收藏列表保持 4 键：同一 record 分流需要条件序列化，成本高于收益。

### D8 参数互斥与排序校验在 controller + service 两层完成

- `@Validated` + `@Pattern` 负责单参数形状（`sort` 取值、`tag` kebab-case、`size` 上下界），沿用既有 `ConstraintViolationException` → 400 路径。
- 跨参数规则（`cursor` 与 `page` 互斥、`cursor` 与计数排序互斥）在 controller 方法体首行判定，抛 `BusinessException(INVALID_PARAM, 消息, FieldViolationPayload)`，复用评论父评论校验同一条出口。
- 游标解码失败在 service 抛同样的字段级错误，避免把 Base64 细节泄漏成 500。

### D9 `PostStore` 查询入参改为一个查询对象

`findPublished(int page, int size, String tag)` → `findPublished(PostQuery query)`，`PostQuery` 含 `page`、`size`、`tag`、`sort`、`cursor`（可空）。返回 `PostPageResult(items, total, hasMore)`。

- 三处调用方（公开列表、收藏列表另算、测试）同步改签名，避免再出现「第 4 个参数」式扩散。

### D10 无数据库迁移，计数依赖既有索引前缀

投票/收藏的 `UNIQUE(post_id, user_id)` 直接支撑 `WHERE post_id IN (...) GROUP BY post_id`；评论的 `(post_id, parent_comment_id, deleted_at, created_at)` 同理。计数排序本身无索引可服务（聚合后排序），接受当前数据量下的 filesort。

## Risks / Trade-offs

- [计数排序全表聚合，数据量增大后变慢] → 在 `design.md` 记录切换条件：出现「帖子数 > 5 万」或「列表 P95 > 200ms」任一情形时，另起 change 引入反范式计数列或物化榜单；本次不做。
- [游标扫描期间帖子撤回再发布，位置跳到队首 → 可能重复出现一次] → 接受为已知限制：`posts-api` 不承诺跨请求快照一致；写入本设计与 `posts-api` 的补充说明。去重需要客户端记录已见 id，超出后端单点能力。
- [`total` 与 `items` 来自两次查询，非同一事务快照] → 现状已如此（`countPublished` + 取 id），本次不改变；`hasMore` 以同一策略推导，不额外保证强一致。
- [契约形状变化导致前端类型必填字段增多] → 前端只改测试夹具与派生类型，不改运行时行为；`payload` 里缺失字段会在 typecheck 阶段暴露。
- [`size` 51..100 从 400 变为 200 属于行为放宽] → 现有断言 `size=51 → 400` 必须同步改为 `101`，否则测试先红；proposal 已标 BREAKING。
- [收藏列表形状被同 record 连带改变] → `post-collects` 的 delta 已显式写入 `nextCursor` / `hasMore`，避免归档后主规格与实现不一致。

## Migration Plan

1. 后端：先改测试（RED）→ 实现 → `mvn -f backend/pom.xml test` + `spotless:check`。
2. 重生成契约：`node .harness/scripts/sync-api-contract.mjs`，再 `npm --prefix frontend run api:types`。
3. 前端：补测试夹具字段，跑 `typecheck` / `lint` / `test:unit` / `format:check`。
4. `node .harness/gates/check.mjs`、`openspec validate --all --strict`。
5. 提交顺序：backend → frontend → 顶层指针。

回滚：本次无迁移、无数据变更；回滚 = 还原两个子仓库的提交并重新生成契约快照与前端类型。契约快照必须与代码同回滚，否则 `ApiContractSnapshotTest` 与 `check-api-types.mjs` 会红。

## Open Questions

（无）
