# Design

## Context

动机见 `proposal.md` 的 Why。这里只列约束本方案设计的现状：

- `BaseEntity` 已固定 `id` / `created_at` / `updated_at` / `deleted_at` / `version` 五列，标识由 `SnowflakeIdGenerator` 在 store 层生成，时间列由数据库写入、实体标 `insertable=false`。
- `application.yml` 是 `ddl-auto=validate`：建表只走 Flyway，实体与库表不一致即启动失败。**JPA 的 `@Table(uniqueConstraints=…)` 不产生任何 DDL，校验阶段也不校验唯一约束**，所以"一人一票"必须由迁移脚本里的 `UNIQUE KEY` 承担。
- `PostService` 已把可见性收在两处私有方法：`requireReadable`（读：他人草稿与已删除同形 404）与 `requireAuthor`（写：他人已发布 40301、他人草稿 404）。三个新 service 必须共用同一判定，不能各写一份。
- `PostController` 的凭证解析是私有方法 `subject` / `viewer`，写端点走 `AuthService.currentUser(accessToken).id()` 的既有链（401 / 403 / 423）。
- `ApiContractSnapshotTest` 比对 `docs/api/openapi.json`，前端类型由 `npm --prefix frontend run api:types` 从同一份快照派生。任何端点增删都会同时影响两处。
- `AuthUser` 的 `nickname` **本期恒为 `null`**（注册请求只有 email 与 password），详情页当前也不显示作者。

## Goals / Non-Goals

**Goals:**

- 三张互动表落库，取消语义在数据库约束层面自洽（唯一键成立、并发安全、可反复切换）。
- 三个新 service 的帖子可见性判定与 `posts-api` 完全一致，不出现"草稿从互动端点泄露"的第二条路径。
- 端点形状让调用方只维护一份互动状态，不需要为"投票后收藏数会不会变"做假设。
- 契约快照与前端派生类型以最小改动同步，`posts-api` 已发布的响应形状不动。

**Non-Goals:**

- 前端任何文件（另立 `add-post-interactions-ui`）。
- 昵称、头像等身份资料能力。
- 互动计数的冗余列、热门排序、通知与 @ 提及。
- 评论的富文本 / Markdown 渲染。

## Decisions

### D1 取消关系用物理删除，保留内容的用软删除

| 表 | 取消方式 | 理由 |
| --- | --- | --- |
| `post_votes` | `DELETE` 行 | 投票是关系型事实，取消后无留痕价值；删行让 `UNIQUE (post_id, user_id)` 天然成立 |
| `post_collects` | `DELETE` 行 | 同上 |
| `post_comments` | 写 `deleted_at` | 子回复需要父评论锚点，删除后要占位；内容需要留档 |

**被否决**：全软删除 + `UNIQUE (post_id, user_id, deleted_at)` —— MySQL 唯一索引不比较 `NULL`，未删除行全部 `deleted_at IS NULL`，约束形同虚设。全软删除 + 功能性唯一索引 `IF(deleted_at IS NULL, 0, id)` —— 能跑通但迁移脚本可读性极差，团队后续无人敢动。全物理删除（含评论）—— 子回复悬空，且无法呈现"该评论已删除"。

代价是 `database-convention` 出现一个例外门类，已在 delta spec 里补成 Requirement，而不是在代码里偷着硬删。

### D2 互动统计走独立端点，不内联进帖子详情

`GET /api/posts/{id}/interactions` 返回 `{upCount, downCount, collectCount, userVote, userCollected}`。

**理由**：`userVote` / `userCollected` 是"看的人"的属性，不是帖子的属性；而 `GET /api/posts/{id}` 做的是宽容凭证（坏 token 按匿名），把身份相关字段混进去会让"这个 404 是帖子不存在还是我的票查不到"变成调试噩梦。也避免 `posts-api` 的"键集合恰为 10 项"Requirement 每加一个功能就改写一次。

**被否决**：内联进详情（改 posts-api 契约、响应持续膨胀）；把评论数也塞进快照再拆两个端点（评论数已由评论列表的 `total` 承载，重复下发反而制造两个真源）。

### D3 投票/收藏用 `POST` 承载 toggle，不提供 `PUT` / `DELETE`

toggle 语义天然不幂等（重试一次等于取消），`PUT` 承诺的幂等性在这里是谎言。同时不提供 `DELETE /vote`、`DELETE /collect`，避免"两个入口都能取消"的双写面。

**被否决**：`PUT {type}` 设值 + `DELETE` 取消 —— 语义最 REST，但与已确认的产品行为（再点一次即取消）不符，前端要自己判断该发哪个方法。

### D4 写端点回传完整互动快照

`POST /vote`、`POST /collect` 成功时返回与 `GET /interactions` 同形状的 data。

**理由**：前端只需一个 reducer，不必推断"投票是否影响收藏数"。代价是投票响应里出现收藏字段，看起来略冗余——换取的是一处状态真源。

**被否决**：只回传本功能的字段（前端要合并两次响应）；返回 `204`（多一次往返）。

### D5 评论只允许两层，父评论必须是未删除的顶层评论

`parentCommentId` 指向回复、指向其他帖子的评论、指向已删除评论，一律 400 且 `field=parentCommentId`。

**理由**：两层已经覆盖"回复某人"的真实需求，查询与渲染都是二维循环，可测试边界清晰。任意多层要做递归 CTE 或全量读内存，前端还要递归组件。

**被否决**：回复的回复归并到顶层并额外记录被回复人 —— 体验更好但多一个字段、一条渲染规则与一组断言，超出本 change。

### D6 回复全量内联，用批量查询避免 N+1

顶层评论分页（`page` / `size`，默认 20、上限 50），每条内联全部未删除回复（正序）；`replyCount` 等于 `replies` 长度。

**实现约束**：必须先取当前页的顶层评论标识，再一条 `WHERE parent_comment_id IN (:ids) AND deleted_at IS NULL` 批量查回复并在内存 `groupBy`。**禁止**在循环里逐条查。

**触发条件（写进本文件，不是 TODO）**：当出现单条顶层评论回复数超过 200 的真实数据时，改为"内联前 3 条 + 展开分页"，届时另立 change 并同步改 spec。

**被否决**：一开始就做折叠分页 —— 多一个端点、一套前端展开态与分页态，当前没有数据支撑。

### D7 顶层评论最新在前

`ORDER BY created_at DESC, id DESC`。发布后立刻能在第一页看到自己的评论，不需要"跳到末页"的交互；楼层叙事本来也没有做。

**被否决**：最早在前（楼层序）—— 新评论落在最后一页，用户发布后看不到自己刚写的内容。

### D8 已删除评论的占位规则

- 有未删除回复 → 保留位置，`deleted=true`，`content` / `authorId` / `authorName` 全为 `null`，`replies` 照常下发。
- 没有未删除回复 → 整条不出现，不计入 `total`。

**理由**：占位是为了让子回复有锚点，不是为了展示墓碑；不暴露删除者与删除时间。`total` 只计"可见的顶层评论"，避免分页出现空页。

**实现约束**：顶层评论的可见条件是 `deleted_at IS NULL OR EXISTS(未删除回复)`，需在查询里表达，不能靠内存过滤后重算总数（否则分页错位）。

### D9 互动沿袭帖子可见性，判定单点复用

三个新 service 统一调用 `PostService` 的可见性判定，不另写一份。需要把现有私有方法提升为可复用的公开方法（具体形态在实施时定，方向是"抛出即 404 的 `requireVisiblePost(id, subject)`"与"要求 published 的判定"两个入口）。

读写差异：

| 场景 | 结果 |
| --- | --- |
| 他人草稿 / 已删除 / 不存在 | 读与写都是 40400，与"标识不存在"逐字节一致 |
| 作者本人草稿 | 读评论/互动快照允许（与详情页一致）；发表、投票、收藏为 40001「草稿不可互动」 |
| 无凭证写 | 40100 |

**被否决**：新 service 各自实现可见性 —— 一处漏改就是草稿泄露。

### D10 评论作者展示名由标识派生

`authorName` = `用户` + 标识后 6 位数字（不足 6 位用全部）。字段形状固定，昵称能力接入时只替换取值规则。

**被否决**：不显示名字（评论区变成无名发言）；本 change 顺带补昵称（要动 auth 的响应白名单与注册请求，范围膨胀）。

### D11 计数实时聚合，不加冗余列

`upCount` / `downCount` / `collectCount` 用 `COUNT(*)` 聚合；`posts` 表结构不变，`updatedAt` 不因互动而变（spec 已把这条写成可观察断言）。

**理由**：单表带索引计数在万级数据下可接受；冗余列会引入两套真源与补偿逻辑。`posts` 表的 `updated_at` 由数据库 `ON UPDATE` 维护，一旦用冗余列写帖子行，就会误推进 `updatedAt`。

**被否决**：`posts` 加 `up_count` / `down_count` / `collect_count` 列 —— 需要事务补偿、对账任务，且会污染帖子详情的 `updatedAt` 语义。将来热门排序确实需要时另立 change。

### D12 "我的收藏"只按凭证取，不接受 `userId`

`GET /api/me/collections`；请求里带任何账号标识参数一律忽略，只按凭证返回本人收藏。同时过滤已软删除与已撤回草稿的帖子（关系行保留，重新发布后自然回归）。

**被否决**：`GET /api/collections?userId=` —— 等于任何人可以翻别人的收藏夹。

### D13 实体与表统一 `post_` 前缀

表 `post_comments` / `post_votes` / `post_collects`，类 `PostCommentEntity` / `PostVoteEntity` / `PostCollectEntity`，迁移 `V3__create_post_interactions.sql`。用户列：评论用 `author_id`（与 `posts.author_id` 一致），投票与收藏用 `user_id`（不是"作者"）。

**被否决**：`CommentEntity` 这类泛名 —— 与表名对不上，且将来"评论审核"等概念进来后名字不够用。

### D14 唯一键冲突按"已存在"处理

投票/收藏的读-判-写三步存在竞态：两个并发同向请求，第二个会撞 `Duplicate entry`。约定为**捕获冲突后按"已存在"返回当前统计，不执行第二次切换**。否则同一个双击会变成"点赞→取消"，计数乱跳。

### D15 新增错误码 `COMMENT_FORBIDDEN(40302)`

删除他人评论返回 40302，与帖子的 `POST_FORBIDDEN(40301)` 并列；前三位对齐 HTTP 403。既有 `GlobalExceptionHandlerTest` 没覆盖新码，实施时需补一条映射断言。

## Risks / Trade-offs

| 风险 | 处理 |
| --- | --- |
| 回复全量内联在爆款评论上撑大响应 | D6 的触发阈值；索引含 `(post_id, parent_comment_id, deleted_at, created_at)`，届时改折叠不动表结构 |
| 每次详情页要跑 4 个聚合查询（赞/踩/收/我的状态） | 计数走唯一键或 `post_id` 前缀索引；数据量到达万级后再评估冗余列，届时必须同时解决 `updatedAt` 污染问题 |
| 并发 toggle 撞唯一键 | D14 的"按已存在处理"；测试用并发请求断言最终只有一条记录 |
| 帖子被删除后互动行成为孤儿 | 所有读取路径按帖子可见性过滤，不做级联清理（删帖是软删除，恢复帖子后互动应当回来） |
| 展示名是"用户012345"，观感差 | 已确认为已知妥协；昵称能力接入时只改取值规则，DTO 形状不变 |
| 契约快照与前端派生类型不同步 | 实施收尾必须跑 `node .harness/scripts/sync-api-contract.mjs` 与 `npm --prefix frontend run api:types`，否则 api-contract 门禁红 |
| `ddl-auto=validate` 下漏写迁移列会启动失败 | 先写迁移再写实体；本地跑一次 `mvn test` 即可暴露 |
| `.qoder/rules` 的分页表述已过期 | 本 change 修正 `api-conventions.md`，并在 `database-conventions.md` 指向"可撤销关系表"门类 |
| 完整门禁的 test 阶段会跑前端单测，`markdown-editor.test.tsx` 在机器高负载下 `findByRole` 超时偶发失败（与本 change 无关） | 单独运行 64/64 绿、重跑门禁 10/10 绿；若再次出现，为该用例补显式等待上限（属测试资产修改，不需新 change） |

## Migration Plan

1. 新增 `V3__create_post_interactions.sql`（只加表，不改 `posts` / `users`）。
2. 部署顺序：迁移先于代码。`ddl-auto=validate` 会在实体先到、表后到时直接让启动失败，这是预期的保护，不是故障。
3. 回滚：Flyway 无 undo，开发库回滚方式为 `DROP TABLE post_collects, post_votes, post_comments` 后回退后端版本；生产环境不在本 change 范围。
4. 兼容性：只新增端点，不改任何既有响应形状与既有错误码含义，旧前端不受影响；`docs/api/openapi.json` 与 `frontend/lib/api-schema.d.ts` 属于新增条目。

## Open Questions

- 互动快照是否需要在将来附带"评论数"：当前由评论列表的 `total` 单独承载，若详情页出现"一次请求拿全部计数"的性能诉求再评估，不影响本设计。
