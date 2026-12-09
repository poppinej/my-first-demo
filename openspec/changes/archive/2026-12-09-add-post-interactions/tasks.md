# Tasks

批次划分见 design.md 的 D1–D15。每批完成后跑一次 `node .harness/gates/check.mjs --fast` 并停下确认，再进入下一批。

## 1. 地基：迁移、错误码、可见性复用

- [x] 1.1 新建 `backend/src/main/resources/db/migration/V3__create_post_interactions.sql`（`post_comments` / `post_votes` / `post_collects`，含五列公共字段、`uq_post_votes_post_user`、`uq_post_collects_post_user`、`ck_post_votes_type`、`ck_post_comments_content_len` 与三个索引）；验证：启动后端 Flyway 执行成功，`SHOW CREATE TABLE` 三表含唯一键与 CHECK
- [x] 1.2 新建 `backend/src/test/java/com/learn/app/repository/PostInteractionSchemaTest.java`，断言直接插入重复 `(post_id, user_id)` 抛 `DataIntegrityViolationException`；验证：先跑出失败（此时唯一键尚未生效或表尚缺）再随 1.1 转绿
- [x] 1.3 在 `backend/src/test/java/com/learn/app/common/GlobalExceptionHandlerTest.java` 新增 `COMMENT_FORBIDDEN` 的 403 / `40302` 映射断言并跑出 RED，再到 `backend/src/main/java/com/learn/app/common/ErrorCode.java` 增 `COMMENT_FORBIDDEN(40302, ...)`；验证：该测试用例转绿
- [x] 1.4 在 `backend/src/test/java/com/learn/app/service/PostServiceTest.java` 先加两条用例（作者本人草稿可读但不可互动、他人草稿读与写均为 404），再在 `backend/src/main/java/com/learn/app/service/PostService.java` 暴露可复用的可见性入口与"要求已发布"入口；验证：新增用例转绿且既有用例全绿
- [x] 1.5 抽出 `backend/src/main/java/com/learn/app/controller/ViewerResolver.java`，把 `PostController` 的私有 `subject` / `viewer` 迁过去；验证：`PostControllerTest` 全绿，行为无变化

## 2. 投票（领域层）

> 控制器的 `POST /vote` 不在本组：写端点必须回传完整互动快照（含收藏字段），依赖第 3 组存储与第 4 组聚合服务。
> 原 2.5 / 2.6 已平移到 §4.5 / §4.6，内容未变。

- [x] 2.1 新建 `backend/src/test/java/com/learn/app/support/FakeVoteStore.java` 与 `backend/src/test/java/com/learn/app/service/VoteServiceTest.java`，覆盖首次投票、相同即取消、相反即切换、未定义取值、唯一键冲突按"已存在"处理；验证：编译失败即 RED
- [x] 2.2 新建 `backend/src/main/java/com/learn/app/entity/VoteType.java`（`up` / `down` 对外取值）与 `backend/src/main/java/com/learn/app/entity/PostVoteEntity.java`；验证：启动时 `ddl-auto=validate` 通过，实体与 V3 表结构一致
- [x] 2.3 新建 `backend/src/main/java/com/learn/app/repository/PostVoteStore.java`、`PostVoteJpaRepository.java`、`JpaPostVoteStore.java`（标识生成与审计时间写入口只在此）；验证：2.1 的服务层用例转绿
- [x] 2.4 新建 `backend/src/main/java/com/learn/app/dto/VoteRequest.java`（`type` 限 `up` / `down`）与 `backend/src/main/java/com/learn/app/dto/PostInteractionResponse.java`（`upCount` / `downCount` / `collectCount` / `userVote` / `userCollected`）；验证：`PostRequestValidationTest` 同风格的字段级校验用例对 `VoteRequest` 转绿
- [x] 2.7 新建 `backend/src/test/java/com/learn/app/repository/PostVoteConcurrencyTest.java`，并发两次相同投票；验证：断言最终只有一条记录且 `userVote` 不为 `null`

## 3. 收藏（领域层）

> 同 §2：控制器部分（原 3.4 / 3.7）平移到 §4.7 / §4.8。

- [x] 3.1 新建 `backend/src/test/java/com/learn/app/support/FakeCollectStore.java` 与 `backend/src/test/java/com/learn/app/service/CollectServiceTest.java`，覆盖首次收藏、再次取消、取消后重新收藏、并发；验证：编译失败即 RED
- [x] 3.2 新建 `backend/src/main/java/com/learn/app/entity/PostCollectEntity.java`；验证：启动 `ddl-auto=validate` 通过
- [x] 3.3 新建 `backend/src/main/java/com/learn/app/repository/PostCollectStore.java`、`PostCollectJpaRepository.java`、`JpaCollectStore.java`；验证：3.1 的登录态用例转绿
- [x] 3.5 在 `CollectServiceTest` 增"我的收藏"用例：默认分页、按收藏时间倒序、已删帖子不出现、撤回草稿不出现且重新发布后回归；验证：用例先 RED
- [x] 3.6 在 `PostCollectJpaRepository` 增计数与标识查询（过滤 `deleted_at IS NULL` 与帖子仍为 `published`），并在 `JpaCollectStore` 回表组装帖子摘要；验证：3.5 转绿

## 4. 聚合快照与互动控制器

- [x] 4.1 新建 `backend/src/test/java/com/learn/app/service/PostInteractionServiceTest.java`，覆盖匿名快照、已投票账号、已收藏账号、坏凭证按匿名、已删帖子 404；验证：编译失败即 RED
- [x] 4.2 新建 `backend/src/main/java/com/learn/app/service/PostInteractionService.java` 组装三份计数与个人状态，可见性委托 1.4 的入口；验证：4.1 转绿
- [x] 4.3 在 `PostInteractionController` 增 `GET /api/posts/{id}/interactions`；验证：控制器用例的匿名读取与坏凭证按匿名两条转绿
- [x] 4.5（原 2.5）新建 `backend/src/main/java/com/learn/app/controller/PostInteractionController.java` 的 `POST /api/posts/{id}/vote`，只做绑定、`@Valid` 与委派；验证：新增的 `PostInteractionControllerTest` 投票用例转绿
- [x] 4.6（原 2.6）在 `backend/src/test/java/com/learn/app/controller/PostInteractionControllerTest.java` 补齐投票鉴权矩阵（无凭证 401、`type` 非法 400、他人草稿 404、本人草稿 40001、已删帖子 404）；验证：全部转绿
- [x] 4.7（原 3.4）在 `PostInteractionController` 增 `POST /api/posts/{id}/collect`；验证：控制器用例的收藏切换与 40001 / 404 / 401 全部转绿
- [x] 4.8（原 3.7）在 `PostInteractionController` 增 `GET /api/me/collections`（忽略任何账号标识参数，按凭证取）并复用 `PostPageResponse`；验证：匿名 401、带他人标识仍只返回本人收藏两条用例转绿
- [x] 4.4 在 `PostInteractionControllerTest` 增"写端点回传快照与紧接的 GET 逐字一致"用例（投票后收藏字段不变、收藏后投票字段不变）；验证：转绿

## 5. 评论

- [x] 5.1 新建 `backend/src/test/java/com/learn/app/support/FakeCommentStore.java` 与 `backend/src/test/java/com/learn/app/service/CommentServiceTest.java`，覆盖发顶层评论、回复成功、父评论指向回复 / 跨帖子 / 已删除三种拒绝、删除权限、展示名派生；验证：编译失败即 RED
- [x] 5.2 新建 `backend/src/main/java/com/learn/app/entity/PostCommentEntity.java`；验证：启动 `ddl-auto=validate` 通过
- [x] 5.3 新建 `backend/src/main/java/com/learn/app/repository/PostCommentStore.java`、`PostCommentJpaRepository.java`、`JpaCommentStore.java`，含批量查回复（`WHERE parent_comment_id IN (:ids) AND deleted_at IS NULL`）；验证：5.1 转绿
- [x] 5.4 新建 `backend/src/main/java/com/learn/app/dto/CommentCreateRequest.java`（`content` 1–2000、`parentCommentId` 可选）与 `backend/src/main/java/com/learn/app/dto/CommentResponse.java`（`id` / `parentCommentId` / `authorId` / `authorName` / `content` / `createdAt` / `deleted` / `replyCount` / `replies`）；验证：字段级校验用例先 RED 后 GREEN
- [x] 5.5 新建 `backend/src/main/java/com/learn/app/controller/CommentController.java` 的 `POST /api/posts/{id}/comments` 与 `DELETE /api/comments/{commentId}`；验证：新增 `CommentControllerTest` 的 200 / 400 / 401 / 40302 / 404 用例转绿
- [x] 5.6 在 `CommentControllerTest` 补"参数校验优先于鉴权"用例（无凭证且 `content` 为空返回 400 而非 401）；验证：转绿
- [x] 5.7 在 `CommentController` 增 `GET /api/posts/{id}/comments`（默认 20、上限 50、最新在前）；验证：分页默认值、越界 400、匿名可读三条用例转绿
- [x] 5.8 在 `CommentServiceTest` 与 `CommentControllerTest` 补占位规则用例：有回复的已删评论 `deleted=true` 且正文与作者全为 `null`，无回复的已删评论不出现且不计入 `total`；验证：转绿
- [x] 5.9 补齐"父评论不可见"的组合断言：他人草稿帖子的评论列表 404、已删帖子的评论列表 404；验证：转绿

## 6. 契约与门禁

- [x] 6.1 运行 `node .harness/scripts/sync-api-contract.mjs` 重写 `docs/api/openapi.json`，并同步 `ApiDocProbeTest` 的路径白名单；验证：`ApiContractSnapshotTest` 转绿且快照含七个新端点（proposal 的读 3 + 写 4，六个新路径键；原“九个”为规划笔误）
- [x] 6.2 运行 `npm --prefix frontend run api:types` 重新生成 `frontend/lib/api-schema.d.ts`；验证：`npm --prefix frontend run typecheck` 与 `lint` 全绿
- [x] 6.3 运行 `node .harness/gates/check.mjs`；验证：退出码 0，十项门禁全绿（`--fast` 为八项，完整模式另含前后端 test 两个阶段）
- [x] 6.4 运行 `openspec validate --all --strict`；验证：全部通过，无 delta 小节警告

## 7. 文档与规则同步

- [x] 7.1 修正 `.qoder/rules/api-conventions.md` 中“本项目还没有分页接口，不要预设分页参数名”的过期表述，改为指向帖子列表、评论列表与我的收藏三处的 `page` / `size` 口径；验证：该文件不再含“还没有分页接口”
- [x] 7.2 在 `.qoder/rules/database-conventions.md` 增“可撤销关系表”门类指针（投票/收藏取消即删行，评论仍软删除）；验证：该文件出现该门类与其 spec 指向
- [x] 7.3 新建 `docs/decisions/0011-post-interaction-storage.md` 并在 `docs/decisions/README.md` 建索引，记录 D1（物理删除例外）、D2（互动快照独立端点）、D11（计数不冗余）；验证：README 索引链接可点开

## Workflow follow-up

- [x] 按 `requesting-code-review` 做一次评审，确认无 Critical / High 问题。
  - 2026-12-09 评审：1 High（删除评论绕过帖子可见性）、2 Medium（发表响应 `createdAt` 为 null；分页偏移 `int` 溢出）。
  - 三项已按 RED→GREEN 修复，新增 4 条测试：`CommentServiceTest#deletingOnHiddenPostIsNotFound`、`CommentControllerTest#createsTopLevelComment`（时间断言）与 `#hugePageDoesNotWrapToFirstPage`、`PostInteractionControllerTest#myCollectionsHugePageDoesNotWrapToFirstPage`。
  - 修复后完整门禁 10/10：后端 330 tests、前端 401 tests 全绿；`openspec validate --all --strict` 27 passed。
- `git -C backend` 精确路径暂存后提交并推送到 `main`（提交信息说明为什么改）。
- 顶层 `git add backend` 更新子模块指针，并提交 `openspec/`、`docs/decisions/`、`.qoder/rules/` 的变化。
- 归档变更：`openspec archive add-post-interactions`，归档后复跑 `openspec validate --all --strict`。
- 前端详情页对接（评论框、投票与收藏按钮、收藏列表页）另立 `add-post-interactions-ui`。
- 用户昵称能力另立 change；接入时只替换 `authorName` 的取值规则，不改 DTO 形状。
