# Tasks

## 1. 错误码与全局异常出口

- [x] 1.1 在 `backend/src/test/java/com/learn/app/common/GlobalExceptionHandlerTest.java` 追加用例：`BusinessException(POST_FORBIDDEN)` 返回 403 / `40301` / `data` 为 `null`；运行 `mvn -f backend/pom.xml test -Dtest=GlobalExceptionHandlerTest` 确认编译失败，并把输出记入 `red-evidence.md`
- [x] 1.2 在 `backend/src/main/java/com/learn/app/common/ErrorCode.java` 新增 `POST_FORBIDDEN(40301, "无权操作该帖子", HttpStatus.FORBIDDEN)`；1.1 用例转绿
- [x] 1.3 在 `GlobalExceptionHandlerTest` 追加用例：一个字段声明顺序为 `a → b → c` 的测试用 record 在 `b` 与 `c` 同时失败时，`data.fields` 顺序为 `b → c`；确认失败并记入 `red-evidence.md`
- [x] 1.4 在 `backend/src/main/java/com/learn/app/common/GlobalExceptionHandler.java` 让 `handleMethodArgumentNotValid` 按目标 record 的组件声明顺序对 `data.fields` 排序，未匹配字段排末尾且保持原相对顺序；1.3 用例转绿
- [x] 1.5 运行 `mvn -f backend/pom.xml test -Dtest="GlobalExceptionHandlerTest,AuthControllerConstraintTest"` 确认既有 auth 端点的字段级错误未回归

## 2. 实体与存储

- [x] 2.1 新建 `backend/src/test/java/com/learn/app/repository/InMemoryPostStoreTest.java`，覆盖：`insert` 分配的标识单调递增、`createdAt`/`updatedAt` 来自注入 `Clock`、`findReadable` 排除已删除、`update` 推进 `updatedAt`、`markDeleted` 幂等（二次返回 `false`）、`findPublished` 的发布排序（`publishedAt` 降序 + 标识升序）、tag 全等过滤、排除草稿与已删除、超出末页返回空 `items` 且 `total` 为真实总数；运行确认编译失败并记录 RED 证据
- [x] 2.2 新建 `backend/src/main/java/com/learn/app/entity/BaseEntity.java`：`abstract class`，持有 `Long id`、`Instant createdAt`、`Instant updatedAt`、`Instant deletedAt`、`int version` 及访问器，**不加任何 JPA 注解**；`mvn -f backend/pom.xml -q compile` 通过
- [x] 2.3 新建 `backend/src/main/java/com/learn/app/entity/PostStatus.java`（`DRAFT` / `PUBLISHED`，`code()` 返回小写值）与 `entity/PostEntity.java`（`extends BaseEntity`，业务字段 `authorId`、`title`、`content`、`coverImage`、`tags`、`status`、`publishedAt`，`tags` 进出均 `List.copyOf`）；`compile` 通过
- [x] 2.4 新建 `backend/src/main/java/com/learn/app/repository/PostStore.java` 与同包的 `PostPageResult.java`（`record(List<PostEntity> items, long total)`），方法签名按 `design.md` D4 落地；`compile` 通过
- [x] 2.5 新建 `backend/src/main/java/com/learn/app/repository/InMemoryPostStore.java`（`@Repository`，`ConcurrentHashMap` + `AtomicLong` 标识序列，`Clock` 构造注入）；2.1 全绿
- [x] 2.6 运行 `mvn -f backend/pom.xml test`，确认后端既有套件无回归

## 3. 请求 DTO 与字段约束

- [x] 3.1 新建 `backend/src/main/java/com/learn/app/dto/PostCreateRequest.java`（`record`，组件顺序固定为 `title` → `content` → `coverImage` → `tags` → `status`），带 `@NotBlank`/`@Size`/自定义 `@Pattern` 约束；`compile` 通过
- [x] 3.2 新建 `backend/src/main/java/com/learn/app/dto/PostUpdateRequest.java`（同序全可选）并提供「是否至少包含一个可识别字段」的判定方法，供空补丁拒绝使用；`compile` 通过
- [x] 3.3 新建 `backend/src/test/java/com/learn/app/dto/PostRequestValidationTest.java`，用注入的 `Validator` 直接校验：纯空格 `title`、201 字符 `title`、50001 字符 `content`、`coverImage` 为相对路径/`data:`/`javascript:`、9 个标签、非 kebab-case 标签、`status` 非法值均产生对应 `field`；运行确认失败并记录 RED 证据
- [x] 3.4 补齐 3.1 / 3.2 的约束注解使 3.3 全绿；同时确认标签去重保序与 `content` 不做任何变换的行为不落在 DTO 层（留待 4.x 由服务层断言）

> **豁免记录（3.2）**：`PostUpdateRequest` 用可变 `class` 而非 `record`。PATCH 必须区分「字段省略」与「显式 `null`」——`coverImage: null` 是清空，省略是保持原值；record 在 Jackson 里两者都落成 `null`。setter 只在 JSON 中出现该键时被调用，因此用它记录「出现过的字段」。创建请求仍是 record。理由已同步到 `design.md` D15 追加段。

## 4. 服务层

- [x] 4.1 新建 `backend/src/test/java/com/learn/app/service/PostServiceTest.java`，先写创建用例：缺省 `draft` 且 `publishedAt` 为 `null`、`status=published` 时 `publishedAt` 非空、`authorId` 取自凭证 `sub`；运行确认失败并记录 RED 证据
- [x] 4.2 新建 `backend/src/main/java/com/learn/app/dto/PostDetailResponse.java`、`PostListItemResponse.java`、`PostPageResponse.java`（`record`，键集合分别 10 / 6 / 4）与 `service/PostService.java` 的创建路径；4.1 全绿
- [x] 4.3 在 `PostServiceTest` 追加编辑用例：部分更新保持其余字段、`coverImage: null` 与 `tags: []` 清空、发布后再撤回使 `publishedAt` 回到 `null`、仅改 `content` 不刷新 `publishedAt`、重复发布不刷新 `publishedAt`、空补丁抛 `INVALID_PARAM`；确认失败
- [x] 4.4 在 `PostService` 实现 `update` 的状态迁移与空补丁拒绝；4.3 全绿
- [x] 4.5 在 `PostServiceTest` 追加删除用例：作者删自己的已发布与草稿成功、重复删除返回 `NOT_FOUND`、非作者删他人草稿返回 `NOT_FOUND`、非作者删他人已发布抛 `POST_FORBIDDEN`；确认失败
- [x] 4.6 在 `PostService` 实现 `delete`（调用 `markDeleted`），复用 4.4 的 `requireAuthor`；4.5 全绿
- [x] 4.7 在 `PostServiceTest` 追加详情用例：匿名可读已发布、作者可读自己草稿、他人读草稿抛 `NOT_FOUND`、凭证无效时按匿名处理、标识不存在抛 `NOT_FOUND`；确认失败
- [x] 4.8 在 `PostService` 实现 `read`（`requireReadable`）；4.7 全绿
- [x] 4.9 在 `PostServiceTest` 追加列表用例：默认 `page=1`/`size=20`、`publishedAt` 降序 + 标识升序稳定、tag 过滤后 `total` 同步、未知 tag 返回空集、草稿与已删除不出现；确认失败
- [x] 4.10 在 `PostService` 实现 `list` 并转换为 `PostPageResponse`；4.9 全绿
- [x] 4.11 运行 `mvn -f backend/pom.xml test -Dtest=PostServiceTest` 确认整组全绿

## 5. 控制器与契约

- [x] 5.1 新建 `backend/src/test/java/com/learn/app/controller/PostControllerTest.java` 骨架：`@SpringBootTest` + `@AutoConfigureMockMvc`，用 `@TestConfiguration` 固定 `Clock`，复用 `support/AuthCookieHeaders` 与 `support/MutableClock` 构造带凭证请求；先请求 `GET /api/posts` 确认 404 并记录 RED 证据
- [x] 5.2 新建 `backend/src/main/java/com/learn/app/controller/PostController.java`：`@RestController` + `@RequestMapping("/api/posts")` + `@Validated`，5 个端点分别用 `@CookieValue(name = AuthCookies.ACCESS_NAME, required = false)` 取凭证、`@Valid @RequestBody` 绑定、`ApiResponse.ok(...)` 返回；5.1 转为 200
- [x] 5.3 在 `PostControllerTest` 补齐状态码矩阵：无凭证写操作 401 / `40100`、参数校验先于鉴权（缺 `title` 且无凭证）400 / `40000`、锁定账号 423 / `42300` 且 `data` 仅含 `retryAfterSeconds`、未验证账号 403 / `40300` 且 `data` 为 `null`、非作者编辑或删除他人已发布帖子 403 / `40301`、他人草稿与不存在 404 / `40400`、路径标识非数字 400 且 `data.fields` 含 `id`、以 `PUT` 或 `DELETE` 请求集合端点 405 / `40500`、写端点非 JSON 415 / `41500`；全部通过
- [x] 5.4 在 `PostControllerTest` 补齐形状断言：成功响应顶层键集合恰为 `code`/`message`/`data`、`id` 与 `authorId` 为 JSON 字符串、三个时间字段以 `Z` 结尾且三位毫秒、列表项恰 6 键且无 `content`、分页恰 4 键、响应不含 `source`/`heatScore`/`url`；全部通过
- [x] 5.5 在 `PostControllerTest` 补齐多字段同时失败的顺序断言（`title → content → coverImage → tags → status`），确认 1.4 的排序实现对 posts DTO 生效

> **豁免记录（5.3）**：`GlobalExceptionHandler` 新增 `MethodArgumentTypeMismatchException` 分支。原实现把路径变量类型不匹配落到通用 4xx 映射（`data` 为 `null`），不满足 spec「标识格式非法时 `data.fields` 含 `id`」。新分支与 `@Valid` 失败同形，仍然只在全局出口一处成形；既有端点无类型化路径变量，无回归面。
- [x] 5.6 运行 `node .harness/scripts/sync-api-contract.mjs` 重新生成 `docs/api/openapi.json`，随后 `mvn -f backend/pom.xml test -Dtest=ApiContractSnapshotTest` 通过
- [x] 5.7 运行 `npm --prefix frontend run api:types` 重新生成 `frontend/lib/api-schema.d.ts`，再运行 `npm --prefix frontend run typecheck` 与 `npm --prefix frontend run test:unit` 确认无回归（`PostPage` 是首个对象形 `data`，重点确认 `Payload<K>` 派生仍成立）

> **验证记录（5.7）**：`typecheck` 通过（`tsc --noEmit` 无输出），`test:unit` 为 `46 passed / 280 tests`。`Payload<K> = Required<Schema<K>>` 只改变可选修饰，不假定 `data` 是数组，对象形 `PostPageResponse` 可直接派生。

## 6. 收尾与门禁

- [x] 6.1 运行 `mvn -f backend/pom.xml -q spotless:check`，失败则 `spotless:apply` 后复跑通过
- [x] 6.2 运行 `mvn -f backend/pom.xml test`，确认后端全量套件通过且无回归
- [x] 6.3 运行 `npm --prefix frontend run lint` 与 `npm --prefix frontend run format:check`，确认前端门禁未因类型重生成而变红
- [x] 6.4 在 `openspec/changes/add-posts-api/` 下补齐 `red-evidence.md`，逐组记录 1.1 / 1.3 / 2.1 / 3.3 / 4.1 / 4.3 / 4.5 / 4.7 / 4.9 / 5.1 的失败输出

> **补充记录（6.2）**：`ApiDocProbeTest.contractListsOnlyBusinessPaths` 用白名单断言契约路径，新增 `/api/posts` 与 `/api/posts/{id}` 后该用例失败；已把两个路径加入清单。该修改属于契约新增的必然结果，不降低任何既有断言。全量套件现为 `Tests run: 230, Failures: 0, Errors: 0`。
- [x] 6.5 运行 `node .harness/gates/check.mjs`，确认退出码为 0
- [x] 6.6 运行 `openspec validate --all --strict`，确认全部通过
- [x] 6.7 在 `backend/` 子仓库提交代码与测试并推送到 `main`，提交信息说明「为什么改」；确认 `git -C backend status` 干净
- [x] 6.8 在顶层更新 `frontend/` 与 `backend/` 子模块指针并提交 `openspec` 规划产物，确认 `git status` 无遗留未跟踪文件

## Workflow follow-up

- 评审无 Critical / High 后归档；归档时同步生成 `openspec/specs/posts-api/spec.md` 并确认其 `## Purpose` 不是 TBD 占位句。
- 归档后删除 `docs/specs/posts/api.md`，内容已迁入主规格，避免两处真源漂移。
- 归档后复跑 `openspec validate --all --strict` 与 `node .harness/gates/check.mjs`。
- 归档完成后开立 `add-data-layer-foundation`，并把 `design.md` 的「本单元不裁决的存储问题」六项作为其输入。
