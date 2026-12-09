# Tasks

## 1. 分页上限与列表参数（RED → GREEN）

- [x] 1.1 在 `backend/src/test/java/com/learn/app/controller/PostControllerTest.java` 新增用例：`size=100` 返回 200、`size=101` 返回 400 且 `data.fields` 含 `field=size`；把原 `size=51` 断言改为 101，运行 `mvn -f backend/pom.xml -Dtest=PostControllerTest test` 确认 RED。
- [x] 1.2 在 `backend/src/main/java/com/learn/app/controller/PostController.java` 把 `size` 的 `@Max` 从 50 改为 100，重跑 1.1 转绿。
- [x] 1.3 在 `backend/src/test/java/com/learn/app/controller/CommentControllerTest.java` 新增 `size=100` 通过、`size=101` 返回 400 的用例，确认 RED。
- [x] 1.4 在 `backend/src/main/java/com/learn/app/controller/CommentController.java` 把 `@Max` 改为 100，重跑转绿。
- [x] 1.5 在 `backend/src/test/java/com/learn/app/controller/PostInteractionControllerTest.java` 与 `backend/src/main/java/com/learn/app/controller/PostInteractionController.java` 对「我的收藏」做同样的上限改动与用例，确认 RED → GREEN。
- [x] 1.6 在 `backend/src/test/java/com/learn/app/controller/PostControllerTest.java` 新增用例：`sort=hot` 返回 400 且 `data.fields` 含 `field=sort`；`sort=latest|upvotes|comments` 返回 200，确认 RED。
- [x] 1.7 在 `backend/src/main/java/com/learn/app/controller/PostController.java` 增加 `sort` 参数的 `@Pattern` 校验与 `cursor` 参数绑定（先不实现语义），重跑转绿。

## 2. 列表项互动统计（RED → GREEN）

- [x] 2.1 新建 `backend/src/test/java/com/learn/app/repository/PostStatsQueryTest.java`：断言未命中的帖子补 0、软删除评论不计、`down` 票不计入 `upCount`、取消投票后计数减少，运行确认 RED（类不存在）。
- [x] 2.2 新建 `backend/src/main/java/com/learn/app/repository/PostStatsQuery.java`：输入 `Collection<Long>` 返回 `Map<Long, PostStats>`，三条 `GROUP BY post_id` 原生查询，补齐零值；重跑 2.1 转绿。
- [x] 2.3 在 `backend/src/main/java/com/learn/app/repository/PostCommentJpaRepository.java`、`PostVoteJpaRepository.java`、`PostCollectJpaRepository.java` 加入按 `post_id IN (:ids)` 的聚合查询（前两者限定 `deleted_at IS NULL`，投票限定 `vote_type='up'`）。
- [x] 2.4 在 `backend/src/test/java/com/learn/app/service/PostServiceTest.java` 新增：`toPage` 产出的列表项含三个计数字段且与统计结果一致，确认 RED。
- [x] 2.5 在 `backend/src/main/java/com/learn/app/dto/PostListItemResponse.java` 追加 `commentCount`、`upCount`、`collectCount`（`long`），在 `backend/src/main/java/com/learn/app/service/PostService.java` 的 `toPage` 注入 `PostStatsQuery` 结果，重跑 2.4 转绿。
- [x] 2.6 在 `backend/src/test/java/com/learn/app/controller/PostControllerTest.java` 新增：列表项键集合恰为 9 键、计数为数字不为 `null`，确认 RED → GREEN。
- [x] 2.7 在 `backend/src/test/java/com/learn/app/service/CollectServiceTest.java` 与 `PostInteractionServiceTest.java` 补断言：收藏列表项同样含三个计数，跑通。

## 3. 排序（RED → GREEN）

- [x] 3.1 在 `backend/src/test/java/com/learn/app/repository/JpaPostStoreTest.java` 新增：`sort=upvotes` 按点赞数降序、并列时按发布时间降序再按 id 升序，确认 RED。
- [x] 3.2 在 `JpaPostStoreTest.java` 新增：`sort=comments` 按评论数降序，评论数相同的帖子次序稳定，确认 RED。
- [x] 3.3 新建 `backend/src/main/java/com/learn/app/repository/PostSort.java`（`LATEST` / `UP_VOTES` / `COMMENTS`）与 `backend/src/main/java/com/learn/app/repository/PostQuery.java`（`page`、`size`、`tag`、`sort`、`cursor`）。
- [x] 3.4 在 `backend/src/main/java/com/learn/app/repository/PostJpaRepository.java` 增加两条计数排序的取 id 原生查询（子查询聚合 + `ORDER BY 计数 DESC, published_at DESC, id ASC LIMIT/OFFSET`）。
- [x] 3.5 把 `backend/src/main/java/com/learn/app/repository/PostStore.java` 与 `JpaPostStore.java` 的 `findPublished` 改为接收 `PostQuery`，按 `PostSort` 分派查询；重跑 3.1 / 3.2 转绿。
- [x] 3.6 更新 `backend/src/main/java/com/learn/app/service/PostService.java` 与 `backend/src/test/java/com/learn/app/support/FakePostStore.java` 的调用签名，跑 `PostServiceTest` 与 `PostControllerTest` 确认未回归。

## 4. cursor 分页（RED → GREEN）

- [x] 4.1 新建 `backend/src/test/java/com/learn/app/repository/PostCursorCodecTest.java`：编码后可解码回 `(publishedAt, id)`、非法 Base64 与缺字段抛字段级错误，确认 RED。
- [x] 4.2 新建 `backend/src/main/java/com/learn/app/repository/PostCursorCodec.java`（`Base64URL(millis + ":" + id)`，无填充），重跑 4.1 转绿。
- [x] 4.3 在 `JpaPostStoreTest.java` 新增：首页 `hasMore=true` 且末条可编码成游标、用游标取第二页不重复、游标翻到末尾后返回空页，确认 RED。
- [x] 4.4 在 `PostJpaRepository.java` 增加游标条件查询（`published_at < :publishedAt` 或同时刻 `id > :id`）的取 id 语句；在 `JpaPostStore.java` 按 `size + 1` 取数判定 `hasMore`，重跑 4.3 转绿。
- [x] 4.5 在 `backend/src/main/java/com/learn/app/repository/PostPageResult.java` 增加 `hasMore` 字段，同步 `JpaCollectStore.java` 与 `JpaPostStore.java` 的构造处。
- [x] 4.6 在 `backend/src/main/java/com/learn/app/dto/PostPageResponse.java` 追加 `nextCursor`（`String`，可 `null`）与 `hasMore`（`boolean`），在 `PostService.toPage` 组装：`nextCursor` 仅在 `sort=latest` 且 `hasMore` 时由本页末条编码（未带游标的首页也返回），计数排序与收藏列表恒为 `null`（对齐 posts-api「首页返回游标」场景）。
- [x] 4.7 在 `backend/src/test/java/com/learn/app/controller/PostControllerTest.java` 新增：合法游标与 `page=2` 同时出现返回 400 `field=cursor`、合法游标与 `sort=upvotes` 同时出现返回 400、非法游标返回 400，确认 RED。
- [x] 4.8 在 `PostController.java` 方法体首行实现两条互斥判定（抛 `BusinessException(INVALID_PARAM, …, FieldViolationPayload)`），在 `PostService` 中处理游标解码失败，重跑 4.7 转绿。
- [x] 4.9 在 `PostControllerTest.java` 新增：`nextCursor` / `hasMore` 随游标翻页变化、末页与计数排序的 `nextCursor` 为 `null`；收藏列表响应 `nextCursor` 为 `null`、`hasMore` 与 `page*size < total` 一致，确认 RED → GREEN。

## 5. 契约与前端类型

- [x] 5.1 运行 `mvn -f backend/pom.xml test`，用 `backend/src/test/java/com/learn/app/contract/ApiContractSnapshotTest.java` 的失败输出确认契约快照需要更新。
- [x] 5.2 运行 `node .harness/scripts/sync-api-contract.mjs` 重写 `docs/api/openapi.json`，重跑快照测试转绿。
- [x] 5.3 运行 `npm --prefix frontend run api:types` 重生成 `frontend/lib/api-schema.d.ts`，确认 `check-api-types.mjs` 通过。
- [x] 5.4 在 `frontend/lib/api.test.ts` 的 `getPostList` 用例里补齐 `nextCursor` / `hasMore` 与列表项计数，确认 RED → GREEN。
- [x] 5.5 在 `frontend/components/posts/post-list-view.test.tsx`、`frontend/components/posts/post-card.test.tsx`、`frontend/app/posts/page.test.tsx` 的夹具里补齐 9 键列表项与 6 键分页字段。
- [x] 5.6 在 `frontend/lib/posts-client.test.ts` 与 `frontend/lib/interactions-client.test.ts` 中补齐受影响的响应夹具，跑 `npm --prefix frontend run test:unit` 全绿。
- [x] 5.7 运行 `npm --prefix frontend run typecheck`、`run lint`、`run format:check`，确认前端四项全绿。

## 6. 收尾

- [x] 6.1 运行 `mvn -f backend/pom.xml -q spotless:check` 与 `mvn -f backend/pom.xml test`（JDK 17），全绿。
- [x] 6.2 运行 `node .harness/gates/check.mjs`，退出码为 0。
- [x] 6.3 运行 `openspec validate --all --strict`，无警告、无失败。
- [x] 6.4 勾选本文件全部任务，确认无「稍后处理」项；把 RED 证据（失败用例输出）记录到变更目录。
- [x] 6.5 评审修复：`PostPageResponse.nextCursor` 在契约中声明可空（`@Schema(types = {"string", "null"})`）并修正过时注释；重生成 `docs/api/openapi.json` 与前端派生类型，重跑门禁。
