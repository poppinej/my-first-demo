# Tasks

## 1. 环境与建库（一次性）

- [x] 1.1 用 root 连接本机 MySQL，建 `wanderchina` 与 `wanderchina_test` 两个库（`CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`），验证：`SHOW CREATE DATABASE wanderchina;` 与 `... wanderchina_test;` 的字符集与排序规则均为上述取值
- [x] 1.2 在 `.harness/config.json` 的 `$comment` 与 `.harness/README.md` 登记「本地 MySQL 8 已建 `wanderchina` / `wanderchina_test`，`DB_USERNAME` / `DB_PASSWORD` 由环境注入」，验证：`node .harness/gates/check.mjs --fast` 仍退出 0

## 2. 依赖与配置接线

- [x] 2.1 在 `backend/pom.xml` 加 `spring-boot-starter-data-jpa`、`com.mysql:mysql-connector-j`、`flyway-core`、`flyway-mysql`（版本交 BOM），验证：`mvn -f backend/pom.xml -q -DskipTests clean compile` 通过
- [x] 2.2 在 `backend/src/main/resources/application.yml` 加 `spring.datasource`（`${DB_URL:jdbc:mysql://localhost:3306/wanderchina?...}`、`${DB_USERNAME}`、`${DB_PASSWORD}`，无默认值）与 `spring.jpa`（`ddl-auto=validate`、`open-in-view=false`），验证：清空 `DB_PASSWORD` 启动后端时报出含 `DB_PASSWORD` 的占位解析失败
  - 验证记录：沙箱 shell 会复用此前注入的环境变量，`DB_PASSWORD` 无法真正置空（java 进程仍收到非空口令，MySQL 回 `Access denied ... using password: YES`），未能复现占位符解析失败这条路径。改以同一 Requirement 的另两条路径取证：① 口令错误 → `Access denied`，进程以非 0 退出，未退化为进程内存储；② 库缺失（`DB_URL` 指向 `wanderchina_missing`）→ `Unknown database 'wanderchina_missing'`，启动中止并指名缺失项。证据存于 `.tmp-verify/nodb-out.log` 与 `.tmp-verify/nodb5.log`
- [x] 2.3 新建 `backend/src/test/resources/config/application.yml` 指向 `wanderchina_test` 并设 `spring.flyway.clean-disabled=false`，验证：`mvn -f backend/pom.xml -q -Dtest=HealthControllerTest test` 通过（上下文能带 datasource 启动）
  - 路径偏离说明：原计划 `src/test/resources/application.yml` 会整体遮蔽主配置（同名文件只取第一份），导致 `app.*` 与 `server.*` 丢失；改放 `config/` 子目录利用「`classpath:/config/` 优先级高于 `classpath:/`」实现覆盖而非替换
- [x] 2.4 新建 `backend/src/test/java/com/learn/app/support/DatabaseReset.java`（`@BeforeAll` 阶段 `clean + migrate`，静态标志保证每 JVM 一次），在 `HealthControllerTest` 挂上，验证：连续执行两次同一命令都通过

## 3. 雪花标识生成器

- [x] 3.1 先写 `backend/src/test/java/com/learn/app/config/SnowflakeIdGeneratorTest.java`：并发 1 万个标识互不相同、相邻调用单调递增、时钟回拨超阈值抛受控错误，验证：`mvn -f backend/pom.xml -q -Dtest=SnowflakeIdGeneratorTest test` 失败（RED），保留输出作为证据
- [x] 3.2 实现 `backend/src/main/java/com/learn/app/config/SnowflakeIdGenerator.java`（41/10/12 位，纪元 `2024-01-01T00:00:00Z`，回拨 ≤5ms 自旋）并在 `application.yml` 加 `app.id.worker-id`（默认 0），验证：同一命令转绿

## 4. 表结构与实体映射

- [x] 4.1 新建 `backend/src/main/resources/db/migration/V1__create_users.sql`：公共五列、`email` 唯一约束 `uq_users_email`、`status` CHECK 取 `active/email_unverified/locked/deleted`、无物理外键，验证：`SHOW CREATE TABLE users;` 含五列与唯一约束，且不含 `FOREIGN KEY`
  - 缺陷修正：`nickname` 从 `NOT NULL` 改为可空。注册路径的 `AuthUser.nickname` 本来就写 null，原脚本会在真实库插入时报 `Column 'nickname' cannot be null`（实测 `AuthController*Test` 29 个用例连锁失败）
- [x] 4.2 新建 `backend/src/main/resources/db/migration/V2__create_posts.sql`：公共五列、`author_id BIGINT NOT NULL` 带索引 `idx_posts_author_id`、`content LONGTEXT`、`tags JSON`、`status` CHECK 取 `draft/published`、按列表查询建 `idx_posts_list (status, deleted_at, published_at)`，验证：`SHOW CREATE TABLE posts;` 与上述一致且索引不超过 5 个
- [x] 4.3 给 `backend/src/main/java/com/learn/app/entity/BaseEntity.java` 补 `@MappedSuperclass` / `@Id` / `@Version` / 时间列 `insertable=false, updatable=false` + `@Generated`，验证：`mvn -f backend/pom.xml -q -Dtest=HealthControllerTest test` 启动校验通过
- [x] 4.4 给 `backend/src/main/java/com/learn/app/entity/PostEntity.java` 补表映射与 `tags` 的 `@JdbcTypeCode(SqlTypes.JSON)`，新建 `entity/PostStatusConverter.java`，验证：启动校验通过且 `-Dtest=PostServiceTest` 仍绿
- [x] 4.5 新建 `backend/src/main/java/com/learn/app/entity/UserEntity.java` 与 `entity/UserStatusConverter.java`，验证：启动校验通过（三张表映射与迁移脚本一致）

## 5. 帖子存储换成 JPA

- [x] 5.1 先写 `backend/src/test/java/com/learn/app/repository/JpaPostStoreTest.java` 的第一组用例：`insert` 回填雪花 `id` 与非空 `createdAt` / `updatedAt`，验证：该测试文件跑起来失败（RED），保留输出
- [x] 5.2 追加用例：`markDeleted` 后 `findReadable` 为空、`findByIdIncludingDeleted` 仍返回该行且 `deletedAt` 非空，验证：RED
- [x] 5.3 追加用例：`findPublished` 的分页、`publishedAt` 倒序、`tag` 过滤（含数组空与不命中），验证：RED
- [x] 5.4 追加用例：两个线程基于同一版本更新，后者抛 `OptimisticLockingFailureException`，验证：RED
- [x] 5.5 实现 `backend/src/main/java/com/learn/app/repository/JpaPostStore.java`，验证：`mvn -f backend/pom.xml -q -Dtest=JpaPostStoreTest test` 转绿
- [x] 5.6 删除 `repository/InMemoryPostStore.java` 与 `src/test/java/com/learn/app/repository/InMemoryPostStoreTest.java`，验证：`-Dtest=PostControllerTest` 全绿且该文件断言未被修改（`git -C backend diff --stat src/test/java/com/learn/app/controller/PostControllerTest.java` 为空）
  - 配套调整：旧内存实现搬到 `src/test/java/com/learn/app/support/FakePostStore.java`，`PostServiceTest` 改两行（import 与构造参数），断言未动

## 6. 账号存储换成 JPA

- [x] 6.1 先写 `backend/src/test/java/com/learn/app/repository/JpaUserStoreTest.java`：并发 `createIfAbsent` 同一邮箱只建出一个账号、重复调用返回 `empty`，验证：RED
- [x] 6.2 追加用例：`replaceIf` 在 `id` 或 `version` 不符时返回 `false`；`save` 覆盖后 `version` 递增；`status = deleted` 的账号仍可按邮箱读到，验证：RED
- [x] 6.3 实现 `backend/src/main/java/com/learn/app/repository/JpaUserStore.java`（实现 `auth.store.UserStore`，`AuthUser` 互转在本类内完成），验证：`-Dtest=JpaUserStoreTest` 转绿
- [x] 6.4 在 `auth/service/AuthService.java` 注入雪花生成器替换 `idSequence`，同步调整 5 个测试文件的构造器调用（`AuthService*Test`），验证：`mvn -f backend/pom.xml -q -Dtest="AuthService*Test" test` 全绿
- [x] 6.5 删除 `auth/store/InMemoryUserStore.java` 与其测试 `InMemoryUserStoreTest.java`，验证：`-Dtest="AuthController*Test,Verification*Test,DevSeed*Test"` 全绿且既有断言未改
  - 配套调整：八个单测类（`AuthService*Test`、`VerificationServiceTest`、`DevSeed*Test`）改用 `support/FakeUserStore`（旧内存实现搬到测试域），断言未动
  - 修正两处测试基础设施缺陷：① `junit-platform.properties` 补 `junit.jupiter.extensions.autodetection.enabled=true`，否则 `META-INF/services` 注册的 `DatabaseResetExtension` 形同虚设、`@SpringBootTest` 类之间会读到上一类的残留行（实测 `Duplicate entry 'pending@example.com'`）；② 连接串补 `forceConnectionTimeZoneToSession=true`，否则会话时区 +08:00 让 `CURRENT_TIMESTAMP(3)` 写入本地墙钟、却按 UTC 读回（实测 8 小时偏差）
  - 另：`AuthUserFixtures` 把样本时间截到毫秒（列是 `DATETIME(3)`），`AuthControllerConstraintTest` 的 seed 改为插入后回读，因为 `created_at` 由数据库写入、不可能等于调用方传入值

## 7. 并发冲突的受控错误

- [x] 7.1 先写 `backend/src/test/java/com/learn/app/common/GlobalExceptionHandlerTest.java` 的新用例：乐观锁失败返回 HTTP 409、`code=40900`、`message` 可直接展示，验证：该用例失败（RED）
- [x] 7.2 在 `common/ErrorCode.java` 加 `CONFLICT(40900, ...)` 并在 `common/GlobalExceptionHandler.java` 增加 `OptimisticLockingFailureException` 分支，验证：`-Dtest=GlobalExceptionHandlerTest` 转绿

## 8. 集成验收

- [x] 8.1 `mvn -f backend/pom.xml test` 全绿；确认 `ApiContractSnapshotTest` 未要求更新契约快照（`git -C backend status docs` 无改动）
  - 实测：`234 tests, 0 failures, 0 errors`；`git -C backend status --short docs` 无输出，`ApiContractSnapshotTest` 1 绿
- [x] 8.2 `mvn -f backend/pom.xml -q spotless:apply` 后 `mvn -f backend/pom.xml -q spotless:check` 通过        
  - 实测：`spotless:check` 退出码 0
- [x] 8.3 真机验证：以 `DB_USERNAME=root`、`DB_PASSWORD=***` 启动后端 → 注册账号 → 发帖 → 重启后端 → `GET /api/posts` 仍返回该帖子且账号仍可登录（截图或响应体存到 `.tmp-verify/`），同时确认响应中 `id` / `authorId` 仍是字符串
  - 实测：`persist-92362@example.com` 注册 → 验证邮箱 → 登录 → 发帖 `Post survives restart`；`Stop-Process` 结束 pid 35192 后以相同环境变量重启（新 pid 31148，仅 Hikari 新建池、无新迁移），`GET /api/posts` 仍含 postId `388632297458368512`，`id` / `authorId` 均为 String，重新登录后 accountId 仍是 `388632289912815616`
  - 响应体留证：`.tmp-verify/mysql-persist/{01-register,02-confirm,03-login,04-me,05-create-post,06-list-after-restart,07-login-after-restart,08-me-after-restart}.json`；`mysql` 直查 `wanderchina.users` / `wanderchina.posts` 确认行走的是数据库而非内存
  - 脚本：`.tmp-verify/mysql-persist-check.ps1 -Phase 1|2`（用 `curl.exe` + cookie jar；PS 5.1 会丢弃 `-Headers @{Cookie=...}`，且会吃掉内联 JSON 的双引号，故 JSON 落文件后 `--data-binary`）
- [x] 8.4 `node .harness/gates/check.mjs` 退出 0，且 `openspec validate --all --strict` 通过
  - 实测：门禁 `通过 10/10`、`EXIT=0`（openspec / format / lint / typecheck / api-contract / test 全绿：后端 234 tests、前端 393 tests）
  - 实测：`openspec validate --all --strict` → `Totals: 26 passed, 0 failed`，`VALIDATE_EXIT=0`
  - 完整门禁日志：`.tmp-verify/gate-full.log`

## Workflow follow-up

- 后端改动在 `backend/` 子仓库提交并推送到 `main`，再回顶层提交子模块指针。
- 全部任务勾选、门禁通过、评审无 Critical 后，用 `openspec archive add-mysql-data-layer` 归档并更新 `openspec/specs/`。
