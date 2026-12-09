# RED 证据

本变更按「先写失败测试（RED）→ 最小实现（GREEN）」推进，每组任务完成后才勾选 `tasks.md`。
原始日志保存在 `.tmp-verify/red-group*.log`（临时目录，不提交），下面是关键失败行的摘录。

后端命令统一使用 JDK 17（`JAVA_HOME=D:\coder\jdk\graalvm17`）与本地 MySQL 凭据；前端命令为 `npm --prefix frontend run typecheck`。

## 组 1：分页上限与列表参数

测试：`PostControllerTest`、`CommentControllerTest`、`PostInteractionControllerTest`（新增用例，实现仍为 `@Max(50)`、无 `sort` 模式校验）。

```
[ERROR] Tests run: 22, Failures: 1 -- in com.learn.app.controller.CommentControllerTest
[ERROR] Tests run: 17, Failures: 2 -- in com.learn.app.controller.PostControllerTest
[ERROR] Tests run: 19, Failures: 1 -- in com.learn.app.controller.PostInteractionControllerTest
[ERROR] Tests run: 58, Failures: 4
[ERROR]   CommentControllerTest.acceptsSizeUpToHundred:374
[ERROR]   PostControllerTest.acceptsSizeUpToHundred:246
[ERROR]   PostControllerTest.sortOnlyAcceptsKnownValues:257
[ERROR]   PostInteractionControllerTest.myCollectionsAcceptsSizeUpToHundred:354
```

实现 `@Max(100)` 与 `sort` 的 `@Pattern` 后转绿。

## 组 2：列表项互动统计

测试：新建 `PostStatsQueryTest`（类尚不存在）。

```
[ERROR] COMPILATION ERROR :
[ERROR] .../repository/PostStatsQueryTest.java:[26,24] 找不到符号
[ERROR] .../support/FakePostStatsQuery.java:[3,32] 找不到符号
```

实现 `PostStatsQuery` 与三条 `GROUP BY post_id` 聚合查询后转绿。

## 组 3：排序

测试：`JpaPostStoreTest` 新增 `sort=upvotes` / `sort=comments` 用例（引用尚不存在的 `PostSort` 与新 `findPublished(PostQuery)` 签名）。

```
[ERROR] TestEngine with ID 'junit-jupiter' failed to discover tests
[ERROR] Failed to execute goal ...maven-surefire-plugin:3.5.2:test ... There was an error in the forked process
```

测试编译不过导致 surefire 无法发现用例；实现 `PostSort`、`PostQuery` 与两条计数排序原生查询后转绿。

## 组 4：cursor 分页

### 4.1 → 4.2 编解码

测试：新建 `PostCursorCodecTest`（`PostCursorCodec` / `PostCursor` 尚不存在）。

```
[ERROR] COMPILATION ERROR :
[ERROR] .../repository/PostCursorCodecTest.java:[23,9] 找不到符号
[ERROR] .../repository/PostCursorCodecTest.java:[24,21] 找不到符号
```

### 4.3 → 4.5 存储层游标分页

测试：`JpaPostStoreTest` 新增 `cursorPaginatesWithoutOverlap` 与 `hasMore` 断言；`PostServiceTest` 新增 `cursorModeEncodesNextCursor`、`rejectsMalformedCursor`。

```
[ERROR] Tests run: 8, Failures: 0, Errors: 2 -- in com.learn.app.repository.JpaPostStoreTest
[ERROR] Tests run: 28, Failures: 1, Errors: 1 -- in com.learn.app.service.PostServiceTest
[ERROR] Tests run: 36, Failures: 1, Errors: 3
[ERROR]   PostServiceTest.rejectsMalformedCursor:452
[ERROR]   JpaPostStoreTest.cursorPaginatesWithoutOverlap:120  Unresolved compilation problems:
[ERROR]   JpaPostStoreTest.findPublishedPaginatesNewestFirst:84  Unresolved compilation problems:
[ERROR]   PostServiceTest.cursorModeEncodesNextCursor:433  Unresolved compilation problems:
```

补充说明：首次转绿时 `cursorModeEncodesNextCursor` 在「不带游标的首页」用例上失败，暴露出 `tasks.md` 原措辞（offset 模式 `nextCursor` 恒为 `null`）与 `posts-api` 规格「首页在 `hasMore` 时返回游标」冲突。按规格优先修正实现与 `tasks.md` 4.6 / 4.9 的措辞后转绿。

### 4.7 → 4.8 互斥校验

第一次尝试用 `cursor=abc` 构造用例，结果**假绿**：非法 Base64 先被 service 解码拦截，400 的 `field=cursor` 与互斥逻辑无关，因此互斥缺失时用例仍通过。改为用 `PostCursorCodec.encode(new PostCursor(Instant.parse("2026-01-01T00:00:00Z"), 1L))` 生成合法游标后得到真实 RED：

```
[ERROR] Tests run: 19, Failures: 1 -- in com.learn.app.controller.PostControllerTest
[ERROR]   PostControllerTest.cursorMisuseIs400:283
```

实现 `requireCursorCombination` / `cursorRejected` 后转绿。

## 组 5：契约与前端类型

### 后端契约快照

```
[ERROR] Tests run: 1, Failures: 1 -- in com.learn.app.contract.ApiContractSnapshotTest
[ERROR]   ApiContractSnapshotTest.committedSnapshotMatchesImplementation:64 契约快照已落后于实现，执行 node .harness/scripts/sync-api-contract.mjs 重新生成
```

执行 `node .harness/scripts/sync-api-contract.mjs` 更新 `docs/api/openapi.json` 后转绿。

### 前端类型

用 `git archive HEAD` 导出的变更前测试夹具（`lib/api.test.ts`、`app/posts/page.test.tsx`、`components/posts/post-card.test.tsx`、`components/posts/post-list-view.test.tsx`）与新生成的 `lib/api.ts` 类型组合，`npm --prefix frontend run typecheck` 退出码 2：

```
app/posts/page.test.tsx(21,5): error TS2739: ... is missing the following properties ... : collectCount, commentCount, upCount
components/posts/post-card.test.tsx(8,7): error TS2739: ... : collectCount, commentCount, upCount
components/posts/post-list-view.test.tsx(8,7): error TS2739: ... : collectCount, commentCount, upCount
components/posts/post-list-view.test.tsx(18,3): error TS2322: Type '{ hasMore?: boolean | undefined; ... nextCursor?: string | null | undefined; }' is not assignable to type 'PostPage'.
```

补齐 9 键列表项、6 键分页字段与 `nextCursor` 断言后 `typecheck` 退出码 0。复现过程只替换上述四个测试文件，随后从备份恢复并逐个校验 SHA-256 一致（4/4 恢复成功）。

## 收尾验证（GREEN 汇总）

- `mvn -f backend/pom.xml -q spotless:check`：退出码 0（先执行 `spotless:apply` 修正格式）
- `mvn -f backend/pom.xml test`（JDK 17）：退出码 0
- `node .harness/gates/check.mjs`（`--full` 等价）：10/10 门禁通过
  - openspec / format / lint / typecheck / api-contract / test 全部 ✅
- `openspec validate --all --strict`：30 项通过，0 失败

## 评审修复（6.5）

代码评审发现契约把 `nextCursor` 声明为纯 `string`，与实际返回的 `null`（收藏列表、计数排序、末页）不符。在 `PostPageResponse.nextCursor` 上加 `@Schema(types = {"string", "null"})` 并修正过时注释后，先得到快照 RED：

```
[ERROR] Tests run: 1, Failures: 1 -- in com.learn.app.contract.ApiContractSnapshotTest
[ERROR]   ApiContractSnapshotTest.committedSnapshotMatchesImplementation:64 契约快照已落后于实现，执行 node .harness/scripts/sync-api-contract.mjs 重新生成
```

重新生成后：`docs/api/openapi.json` 为 `"type": ["string", "null"]`，`frontend/lib/api-schema.d.ts` 为 `nextCursor?: string | null`；重跑全量门禁 10/10 通过。
