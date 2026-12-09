# Proposal

## Why

帖子详情页目前只有正文与作者操作区，读者读完不能评论、不能表态、不能收藏——`posts-api` 已把帖子的增删改查与可见性判定收口，却没有任何"读者与帖子之间"的关系数据。这三类互动又都必须先回答同一组底层问题（一人一票怎么保证、取消时数据去哪、计数从哪来），一旦分开做就会各写一套规则。

推迟的代价是具体的：详情页没有互动，站点就只是只读的展示页，`posts-pages` 的详情页验收也永远缺一块；而如果没有一个 change 统一裁决"唯一约束与软删除如何共存"，后续每张关系表都要重新论证一次。

## What Changes

- 新增三张互动表与对应实体、迁移脚本 `V3__create_post_interactions.sql`：`post_comments`（两层评论，软删除）、`post_votes`（点赞/点踩，一人一票）、`post_collects`（收藏，一人一收）。
- 投票与收藏的"取消"采用**物理删除行**：`UNIQUE (post_id, user_id)` 因此天然成立且并发安全；评论采用软删除，以便父评论被删后子回复仍有锚点并显示"该评论已删除"占位。
- 新增读端点三个：`GET /api/posts/{id}/interactions`（计数与当前用户状态）、`GET /api/posts/{id}/comments`（顶层评论分页 + 每条内联全部回复）、`GET /api/me/collections`（我的收藏分页，过滤已删帖子）。
- 新增写端点四个：`POST /api/posts/{id}/vote`（相同取消 / 不同切换）、`POST /api/posts/{id}/collect`（已收藏则取消）、`POST /api/posts/{id}/comments`（发布或回复）、`DELETE /api/comments/{commentId}`（仅评论作者）。
- 所有写端点成功时返回**完整的互动快照**（与 `GET /interactions` 同形状），使调用方只需维护一份状态。
- 新增错误码 `COMMENT_FORBIDDEN(40302)`；其余错误复用既有 `40000` / `40300` / `40400` / `40900`。
- 修改 `database-convention`：新增"可撤销关系表"门类，允许取消关系时物理删除行（五个公共列仍保留）。
- 修正 `.qoder/rules/api-conventions.md` 中已过期的"本项目还没有分页接口"表述（评论与收藏是第三、四次复用 `page` / `size`）。

**Out of Scope**

- 前端详情页的互动 UI（评论框、投票按钮、收藏按钮、收藏列表页）——另立 `add-post-interactions-ui`。
- 用户昵称能力：评论作者展示名由标识派生（`用户{id 后 6 位}`），真正的昵称（注册可选填 + 个人设置）另立 change。
- 帖子作者删除他人评论的"版主权"、评论举报与审核：没有角色体系与申诉流程，提前开口子等于无约束删帖。
- 评论的 Markdown 渲染与富文本：评论按纯文本存储与展示，不引入第二套 sanitize（ADR-0010 只覆盖帖子正文）。
- 回复折叠分页：本阶段内联全部回复，design 记录改折叠的触发阈值。
- 互动计数的冗余列与热门排序：计数实时聚合，不改 `posts` 表结构，不参与首页排序。
- 通知、@ 提及、点赞列表（谁赞了我）等衍生能力。

## Capabilities

### New Capabilities

- `post-comments`: 帖子评论的发布、两层回复、软删除与分页读取行为——含父评论删除后的占位、回复归属校验、作者标识与展示名口径。
- `post-votes`: 帖子投票的切换语义（相同取消、不同切换）、一人一票的并发保证与计数口径。
- `post-collects`: 帖子收藏的切换语义、计数口径与"我的收藏"列表的分页与过滤规则。

### Modified Capabilities

- `database-convention`: 新增"可撤销关系表"门类——取消关系时物理删除行，五个公共列仍保留，业务读取不依赖 `deleted_at` 过滤。

## Impact

- 后端新增：`entity/PostCommentEntity.java`、`PostVoteEntity.java`、`PostCollectEntity.java`、`VoteType.java`；`repository/PostCommentJpaRepository.java`、`PostVoteJpaRepository.java`、`PostCollectJpaRepository.java` 及对应 Store 接口与实现；`service/CommentService.java`、`VoteService.java`、`CollectService.java`、`PostInteractionService.java`；`controller/CommentController.java`、`VoteController.java`、`CollectController.java`；`dto/` 下评论、互动快照与请求记录。
- 后端修改：`common/ErrorCode.java` 增 `COMMENT_FORBIDDEN`；`controller/PostController.java` 的凭证解析需可被新 controller 复用（现为私有方法）；`service/PostService.java` 的可见性判定需对外暴露，避免三处各写一份"草稿 404 / 已删 404"。
- 迁移：新增 `backend/src/main/resources/db/migration/V3__create_post_interactions.sql`；`ddl-auto=validate`，实体与库表不一致即启动失败。`@Table(uniqueConstraints=...)` 仅为文档，唯一约束必须写在迁移里。
- 接口契约：`docs/api/openapi.json` 重新生成、`frontend/lib/api-schema.d.ts` 重新派生；`ApiContractSnapshotTest` 与 `GlobalExceptionHandlerTest` 需覆盖新端点与新错误码。
- 协作规则：`.qoder/rules/api-conventions.md` 的分页表述修正；`.qoder/rules/database-conventions.md` 需指向新增的"可撤销关系表"门类。
- 前端：本 change 不改动 `frontend/` 任何文件，但契约快照与派生类型会随之变化。
- 依赖：无新增第三方依赖。
