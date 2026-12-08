# Design

## Context

动机见 `proposal.md - Why`。影响实现方式的现状约束（均已读代码确认）：

- 后端**没有数据层**：`pom.xml` 只有 web / validation / security-crypto / nimbus-jose-jwt / springdoc；`application.yml` 无 `spring.datasource`；`entity/`、`repository/`、`service/`、`dto/` 四个包都不存在。
- 认证载体是 **httpOnly cookie** `auth_token`（`AuthCookies.ACCESS_NAME`），`TokenService.verify()` 只认 HS256，载荷只有 `sub` / `iat` / `exp`。全仓 `Bearer` / `Authorization` 关键字 0 处命中。
- 统一信封是 `common/ApiResponse<T>` **record** + 静态工厂；错误只从 `GlobalExceptionHandler` 一个出口出去。
- `GlobalExceptionHandler` 已覆盖 400（字段级）/ 404 / 405 / 415 / 423 / 500；`MethodArgumentNotValidException` 分支**未排序**，`ConstraintViolationException` 分支按字段名排序。
- `controller/PostSummaryDTO` 已被 `homepage-hot-posts` 占用，形状是 `{id,title,source,heatScore,url}`，与本单元实体无关。
- 用户已确认：**本单元完成后立刻进入 MySQL 迁移**。因此本设计的第一优先级是「迁移时改动只落在 repository 与 entity」。
- 分层归位遵循 ADR-0009（layer-first，`auth/` 冻结不再新增文件）。

## Goals / Non-Goals

**Goals:**

- 5 个端点的行为与 `specs/posts-api/spec.md` 逐条对应，且全部由 `PostControllerTest` 覆盖。
- 把「换存储」的改动边界压到 `repository/` 与 `entity/` 两处：`PostService` / `PostController` / `PostControllerTest` 在 MySQL 迁移时零改动。
- `BaseEntity` 提前承载 database-convention 的五列公共字段，使迁移时只需加注解。

**Non-Goals:**

- 不引入 JPA / Flyway / 数据源 / 雪花生成器（`pom.xml` 不变）。
- 不做乐观锁、不做冲突提示、不返回 `version`。
- 不做作者视角的「我的草稿」列表端点（见 Open Questions）。

## Decisions

### D1 `BaseEntity` 用无 JPA 注解的普通抽象类

`entity/BaseEntity.java` 是一个普通 `abstract class`，持有 `Long id`、`Instant createdAt`、`Instant updatedAt`、`Instant deletedAt`、`int version` 五列。MySQL 迁移时只加 `@MappedSuperclass` / `@Id` / `@Column(insertable=false, updatable=false)` / `@Version`，**字段名与类型不变**。

- 否决「本单元不建 BaseEntity，等有库再建」：那会让 `PostEntity` 下一步以 `record` 形状落地，迁移时整类重写；也无法满足 `database-conventions` 与新实体「继承 BaseEntity」的红线。
- 否决「现在就引 JPA 依赖只为了注解」：`pom.xml` 不变是本单元的技术约束验收项；空跑一个 ORM 会带来 `ddl-auto` / 数据源 / 启动校验等一连串无收益配置。

### D2 `PostEntity` 用 `class` 而非 `record`（与 `auth/store/AuthUser` 不一致）

JPA 实体必须可变、需无参构造与可代理性（`@Version` 依赖它）。`record` 三者皆不满足。

- 否决「跟 auth 一样用 `record`」：`auth/` 是 ADR-0009 的冻结区，复制它会把特例变惯例；且 MySQL 就在下一个 change，一次整类重写是纯浪费。
- 接受代价：posts 与 auth 的领域对象风格不一致。记入下方 Risks。

### D3 包结构按 layer-first：`controller` / `service` / `repository` / `entity` / `dto`

`PostStore` 放 `repository/` 而不是像 auth 那样 `store/`——ADR-0009 把 `repository/` 定义为「持久化接口（随数据层落地）」，本单元正是其落地时机。

- 否决「`posts/` 特性包」：与既有 `controller/`、`config/`、`common/` 的按层习惯冲突，且 ADR-0009 已裁定。

### D4 `PostStore` 的方法签名按「可翻译成 SQL」设计

```java
PostEntity insert(PostEntity post);                 // id / createdAt / updatedAt 由实现赋值
Optional<PostEntity> findReadable(long id);         // 已过滤 deletedAt
Optional<PostEntity> findByIdIncludingDeleted(long id);
PostEntity update(PostEntity post);                 // updatedAt 由实现推进
boolean markDeleted(long id, Instant deletedAt);    // 幂等：已删除返回 false
PostPageResult findPublished(int page, int size, String tag); // 同一次调用返回 items + total
```

- 否决「`List<PostEntity> all()` + service 里 stream 过滤分页」：翻译成 SQL 要么全表捞、要么重写接口，等于把改动推回 service。

### D5 认证沿用 cookie `auth_token`，不做 Bearer

controller 用 `@CookieValue(name = AuthCookies.ACCESS_NAME, required = false)` 取凭证，交给 `TokenService.verify()`；与 `AuthController.me()` 同一条链。

- 否决「Bearer 优先 + cookie 兜底的双通道」：refresh token 只存在于 `httpOnly` cookie 且路径限定 `/api/auth/refresh`，Bearer 调用方拿到 15 分钟有效期的 access 后**没有续期路径**，每 15 分钟断一次会话。真正的 Bearer 支持必须连同 refresh 一起改造，属 `auth-api` 议题，不塞进本单元。
- 否决「读端点也用 cookie 做可见性判定并返回 401」：spec 要求无效凭证按匿名处理，401 会误伤公开可读内容。

### D6 不引入 `BaseResponse` 基类，统一信封由 `ApiResponse` 承担

`ApiResponse<T>` 已是 record + 静态工厂，就是「响应基类」的等价物。record 不能 `extends` 类；要「继承」只能改成空 `interface`（零约束力）或改成抽象类（组件 schema 变 `allOf`，契约快照与前端类型一起重写）。

- 否决「加空 `interface BaseResponse`」：没有任何编译期或运行期约束，属于只增文件不增保证。
- 否决「DTO 改抽象类」：与「DTO 用 record」的约定冲突，且推翻 `AuthUserResponse` 等既有形状。

### D7 编辑用 `PATCH` 而非 `PUT`

`PUT` 是全量替换语义（省略即置空），与「省略的字段保持原值」和「`coverImage: null` 才是清空」两条验收要求互斥。

- 否决「`PUT` + 前端每次提交全量」：正文上限 50000 字符，每次保存全量传输与全量覆盖，且 `PATCH` 的空补丁拒绝与字段级错误语义都要重写。

### D8 `DELETE` 在本单元实现，采用软删除

删除置 `deletedAt`，不物理移除；`findReadable` 与列表查询一律排除 `deletedAt` 非空的行。`BaseEntity` 已带 `deletedAt`，与 MySQL 的 `deleted_at` 列一一对应，迁移零返工。

- 否决「硬删除」：`database-convention` 规定软删除，且硬删除在 MySQL 阶段要改行为。
- 否决「推迟到持久化 change」：既然本单元已经承载 `deletedAt`，`DELETE` 只是多一个端点与一组 Scenario，推迟反而让前端三个单元都无法排期。

### D9 标识生成只在 repository 实现里

`AtomicLong` 放 `InMemoryPostStore`（与 `AuthService.idSequence` 同样的形态），`PostService` 不得生成标识。MySQL 迁移时换成雪花生成器，service 不动。

- 否决「标识生成放 service」：迁移时必然要改 service，违反本设计的改动边界目标。

### D10 时间写入的权力划分

| 字段 | 谁写 | MySQL 迁移后 |
|---|---|---|
| `createdAt` / `updatedAt` / `version` | 仅 repository 实现 | 改由数据库写，实体标 `insertable=false` |
| `deletedAt` | 仅 repository 实现（`markDeleted`） | 不变 |
| `publishedAt` | service 用注入的 `Clock` 计算后写入实体 | **不变**（业务时间，始终由应用写） |

`PostService` 因此需要注入 `Clock`（复用 `config/ClockConfig`）。这样 `src/main` 里 `Instant.now()` 仍保持 0 处。

- 否决「service 也写 `createdAt`/`updatedAt`」：迁移时要把这些赋值全部删掉，改动会从 repository 泄漏到 service。

### D11 `tags` 在实体里是 `List<String>`，进出都做不可变拷贝

`PostEntity` 的 `tags` 用 `List.copyOf` 存取，避免 DTO 与实体共享可变引用（内存版尤其容易踩到）。MySQL 迁移时只换列映射（JSON 或 `@Convert`），service 与 DTO 不动。

- 否决「实体里直接暴露可变 `ArrayList`」：DTO 转换后仍可能被后续修改影响，且不利于以后 JPA 的脏检查。

### D12 字段级错误顺序由「记录组件声明顺序」决定

`authorize` 之后，`GlobalExceptionHandler.handleMethodArgumentNotValid` 增加排序：以目标 DTO 的 record 组件声明顺序为准，未匹配的字段排在末尾并保持原有相对顺序。

- 之所以需要改这个全局出口：`MethodArgumentNotValidException` 的 `FieldError` 顺序不保证，而 spec 要求 `data.fields` 顺序为 `title → content → coverImage → tags → status`。record 组件声明顺序天然就是我们要的顺序，且对既有 `AuthCredentialsRequest` 也保持稳定。
- 否决「`@GroupSequence`」：它会在第一个失败组短路，后续字段的错误全部丢失，与「列出所有失败字段」冲突。
- 否决「service 里手工收集 violations」：会把校验从 `@Valid` 挪进业务层，违反 controller「绑定 + `@Valid` + 委派」的红线。

### D13 分页与筛选参数用 `@Validated` + 参数约束

controller 标 `@Validated`，`@RequestParam @Min/@Max` 约束 `page` / `size`，`tag` 用 kebab-case `@Pattern`。失败走既有的 `ConstraintViolationException` 分支，已是 400 + `data.fields`。

- 否决「在 service 里手写范围判断」：会与既有 `HomeController` 的 400 映射分叉。

### D14 错误映射只用 `BusinessException`

| 场景 | 抛法 |
|---|---|
| 标识不存在 / 他人草稿 | `BusinessException(NOT_FOUND)` |
| 非作者操作已发布帖子 | `BusinessException(POST_FORBIDDEN)`（新增 `40301`） |
| 凭证缺失或无效 | `BusinessException(UNAUTHORIZED)` |
| 账号未验证 / 锁定 | 复用 auth 既有判定产生的 `FORBIDDEN` / `LOCKED` |

controller 不捕获、不自己拼 `code != 0` 的成功响应。

### D15 DTO 命名与契约组件名

`PostDetailResponse` / `PostListItemResponse` / `PostPageResponse` / `PostCreateRequest` / `PostUpdateRequest`。springdoc 用记录简单名生成组件，快照里会出现 `ApiResponsePostDetailResponse` 一类名字；前端 `lib/api-schema.d.ts` 由 `Payload<K>` / `Schema<K>` 派生，不手写形状。

- 否决「让 Java 记录名与 spec 里的 `PostDetail` 完全一致」：会与既有 `AuthUserResponse` 的 `*Response` 后缀不一致；spec 只约束键集合与取值，不约束类名。

**例外：`PostUpdateRequest` 是可变 `class` 而非 `record`。** PATCH 必须区分「字段省略」与「显式提交 `null`」——`coverImage: null` 是清空，省略是保持原值；record 经 Jackson 绑定后两者都是 `null`，无法表达差别。setter 只在 JSON 中出现该键时被调用，用它记录「出现过的字段」，`hasNoRecognizedField()` 与 `isPresent()` 都由这个集合驱动。

- 否决「用 `Optional` 组件」：Jackson 对「缺少」与「显式 `null`」都产出 `Optional.empty()`，同样分不开。
- 否决「引入 `JsonNullable` 依赖」：为一个字段引入新依赖，与「不引新依赖」约束冲突；创建请求仍保持 record。

### D16 可见性与作者判定只写一处

`PostService` 内两个私有方法：`requireReadable(long id, Optional<String> subject)`（他人草稿 → `NOT_FOUND`）、`requireAuthor(long id, long authorId)`（草稿 → `NOT_FOUND`；已发布且非作者 → `POST_FORBIDDEN`）。`PATCH`、`DELETE`、`GET /{id}` 共用。

- 否决「各端点各写一份」：MySQL 迁移时这个判断要下沉到查询条件，散在四处必然漏一处，而漏掉的那处就是草稿泄漏。

---

## 本单元不裁决的存储问题

以下六项**在 MySQL 迁移时必须重新裁决**，本单元只是给出一个可用但临时的答案。迁移 change 打开这份文件即可知道哪些结论可以推翻。

| 项 | 本单元的临时答案 | 迁移时必须重新决定的原因 |
|---|---|---|
| 标识生成 | `AtomicLong` 单调递增 | `database-convention` 要求雪花；对外始终是十进制字符串，形状不变 |
| `createdAt` / `updatedAt` 权威 | 应用用 `Clock` 写 | `database-convention` 要求由数据库 `DEFAULT` / `ON UPDATE` 写 |
| 并发写 | last-writer-wins，无冲突提示 | `database-convention` 要求 `version` + 乐观锁，冲突必须失败 —— 这是**契约变更**，要改 spec |
| `updatedAt` 严格前进 | `Clock` 可精确推进，断言稳定 | `DATETIME(3)` 下同毫秒两次更新会相等，「严格晚于」的口径要放宽或改用更高精度 |
| `tags` 存储与过滤 | `List<String>` 含等匹配，成本为零 | JSON 列上的 `JSON_CONTAINS` 走不了索引；需在 JSON 列、`post_tags` 关联表、多值索引之间选一个 |
| 软删除过滤位置 | 内存实现遍历时判断 | 需改为 `WHERE deleted_at IS NULL`，并确认每条查询都带上 |

## Risks / Trade-offs

- **[重启丢数据]** → 已在 spec 显式声明为过渡实现；迁移 change 替换，不算缺陷。
- **[与 auth 风格不一致（`class` vs `record`）]** → 由 D2 承担；迁移后一致性会自然收敛（实体都是 `class`）。若将来 `auth/` 解冻迁移，以实体风格为准。
- **[`updatedAt` 严格前进在迁移后可能失效]** → 已写入上表，迁移时同步改 spec，不在本单元提前弱化断言。
- **[`40301` 无既有测试覆盖]** → 本单元必须同时补 `GlobalExceptionHandlerTest` 用例，否则属新增缺口。
- **[D12 改了全局异常出口]** → 排序对所有 `MethodArgumentNotValidException` 生效；用既有 `AuthControllerConstraintTest` 回归确认 auth 端点的 `data.fields` 未变化。
- **[契约快照变更牵连前端类型]** → 同 change 内执行 `node .harness/scripts/sync-api-contract.mjs` + `npm --prefix frontend run api:types`，否则 `api-contract` 门禁为红、前端 `typecheck` 可能失败。
- **[`PostPage` 是首个对象形 `data`]** → 前端 `lib/api.ts` 的既有类型派生按数组假设写过，需确认 `Payload<K>` 对该端点仍能正确解析。
- **[内存实现的线程安全]** → `InMemoryPostStore` 的写入需保证 id 分配与插入的原子性；读取可容忍弱一致。做法与 `auth/store/InMemory*Store` 一致。

## Migration Plan

本单元不涉及数据迁移。上线方式为纯新增：

1. 在 `backend/` 子仓库提交代码与测试，推送 `main`。
2. 重新生成 `docs/api/openapi.json`（顶层）与 `frontend/lib/api-schema.d.ts`（`frontend/` 子仓库）。
3. 顶层提交子模块指针与 `openspec` 规划产物。

**回滚**：5 个端点均为新增，删除对应文件并重新生成契约快照即可回到当前状态；没有表、没有数据、没有存量调用方。

**交接给下一个 change**（`add-data-layer-foundation` → `add-posts-persistence`）的清单：

- 本文件的「本单元不裁决的存储问题」六项
- `PostStore` 接口签名（迁移时保持签名不变，只换实现）
- `PostControllerTest` 全套用例作为行为基线
- 迁移后必须复跑 `PostControllerTest`，全绿才算行为未漂移

## Open Questions

- **作者如何找回自己的草稿**：当前草稿只有创建响应带回的标识可达，离开编辑器即成死角。是否增加 `GET /api/posts/mine` 可留到前端编辑器单元决定；它只新增端点，不改变本单元任何既有行为。
