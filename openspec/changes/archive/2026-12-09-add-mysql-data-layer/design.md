# Design

## Context

动机见 `proposal.md - Why`。影响实现方式的现状（均已读代码确认）：

- `pom.xml` 无 JPA / JDBC 驱动 / Flyway；`application.yml` 无 `spring.datasource`、无 `spring.jpa`。
- `InMemoryPostStore`（`ConcurrentHashMap` + `AtomicLong`）实现 `PostStore`；`AuthService` 用 `AtomicLong` 发号（`idSequence.incrementAndGet()`）。
- `BaseEntity` 已是五列普通抽象类，注释写明"迁移到 MySQL 时只补注解，字段名与类型不变"；`AuthUser` 注释已把 `id` 描述为"雪花 id 的字符串形式"，但实现是自增。
- `PostStore` 的六个方法按"可翻译成一条 SQL"设计；`UserStore` 的四个方法要求写入原子性。
- 现有 `PostControllerTest`、`ApiContractSnapshotTest` 等为 `@SpringBootTest` 全量上下文，加 datasource 后启动即需要数据库。
- 环境实测：本机 MySQL 8.0.19 运行中，`utf8mb4` / `utf8mb4_0900_ai_ci`，无 `wanderchina` 库；`Docker` 客户端在但守护进程未运行；默认 `java` 为 1.8，构建须显式 `JAVA_HOME` 指向 JDK 17。
- 约束：ADR-0004（雪花主键、无物理外键、数据库写时间、每表 `version`）、`database-convention` 13 条、`api-convention`（ID 字符串、错误码段位）、ADR-0009（`auth.*` 不再新增文件）。

## Goals / Non-Goals

**Goals：**

- 帖子与账号落库；`PostStore` / `UserStore` 接口、`controller`、`service` 的公开行为不变。
- 结构变更可评审、可复现：迁移脚本入库，启动时只校验不建表。
- 门禁在"本机 MySQL 8 + `wanderchina_test`"这一环境前提下可重复通过。

**Non-Goals：**

- 不迁移 `refresh_tokens` / `verification_codes` / `login_attempts`（重启失效可接受）。
- 不引入 Testcontainers、不调连接池与事务隔离级别、不做生产 profile。
- 不改 `auth-api` / `posts-api` 的接口形状，不重新生成 `docs/api/openapi.json`。
- 不优化帖子列表的查询计划（现有分页与排序照搬到 SQL，不加缓存）。

## Decisions

### D1 依赖：JPA + MySQL 驱动 + Flyway（含 `flyway-mysql`）

新增 `spring-boot-starter-data-jpa`、`com.mysql:mysql-connector-j`、`org.flywaydb:flyway-core`、`org.flywaydb:flyway-mysql`，版本全部交给 Spring Boot BOM。

- 否决「MyBatis」：ADR-0004 的乐观锁押在 JPA `@Version` 上，换 ORM 要自己实现版本比对。
- 否决「`spring-boot-starter-jdbc` + 手写 SQL」：映射、脏检查、乐观锁全部手写，等于重造 JPA。
- `flyway-mysql` 必须显式引入：Flyway 10 起 MySQL 支持拆到独立模块，漏了会在启动时报"不支持的数据库"。

### D2 主键：应用生成雪花，替换两处 `AtomicLong`

41 位毫秒（纪元 `2024-01-01T00:00:00Z`）+ 10 位 workerId + 12 位序列；workerId 取 `app.id.worker-id`（默认 0）。时钟回拨 ≤ 5ms 自旋等待，超过则抛受控错误（满足 `database-convention` 的回拨要求）。

- 生成器放 `config/` 并注册为 Bean，由 `JpaPostStore`、`JpaUserStore` 所在构造链与 `AuthService` 注入。
- `AuthService` 构造器因此多一个参数，5 个测试文件需同步调整（属本 change 的测试资产改动）。
- 否决「保留 `AtomicLong`」：重启归零会让新账号复用旧标识，正是本 change 的动机之一。
- 否决「UUID」与「`AUTO_INCREMENT`」：ADR-0004 已否决，且与 `database-convention` 主键 requirement 直接冲突。

### D3 迁移：Flyway 为唯一 DDL 入口，`ddl-auto=validate`

脚本放 `backend/src/main/resources/db/migration`：`V1__create_users.sql`、`V2__create_posts.sql`。`spring.jpa.hibernate.ddl-auto=validate`；实体与库表不一致、已执行脚本被改动都由 Flyway/Hibernate 在启动阶段拦下。

- 否决「`ddl-auto=update`」：它生成的列不带 `DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)`，会让「审计时间以数据库为准」失效；且没有变更历史、没有可评审的 diff、回滚只能手工；与 `database-convention` 的迁移 requirement 正面冲突。
- 否决「`schema.sql` / `data.sql`」：无版本、无校验、无执行记录。
- 用户关心的"保留数据、只同步结构"由增量迁移满足——每个新结构变更是一个新版本脚本，Flyway 只执行未执行过的部分，已有数据不动。

### D4 时间列：`DATETIME(3)` + 数据库默认值，实体只读

```sql
created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
```

实体侧 `@Column(insertable = false, updatable = false)` + `@Generated(event = {INSERT, UPDATE})`，由 Hibernate 在写后回读，从而保持 `PostStore.insert` "回填 `createdAt` / `updatedAt`"的契约。连接串带 `connectionTimeZone=UTC`（Connector/J 8.0.23+ 的参数名，不用旧的 `serverTimezone`）。

- 风险见下：Hibernate 6 把 `Instant` 映射成 `datetime(6)`，与 `DATETIME(3)` 的精度差若被校验器拒绝，回退方案是把两列改成 `DATETIME(6)`——仍然满足"保留毫秒精度"，不算放宽规格。

### D5 `tags` 用 JSON 列 + `JSON_CONTAINS` 过滤

`tags JSON NOT NULL`，实体 `List<String>` 标 `@JdbcTypeCode(SqlTypes.JSON)`；列表的 tag 等值过滤走原生查询 `JSON_CONTAINS(tags, JSON_QUOTE(:tag))`，其余条件走 JPQL。

- 否决「`post_tags` 子表」：当前 tag 只用于等值过滤，子表要多一次联表与双写，收益是索引；等过滤真的成为瓶颈再换。
- 否决「逗号分隔字符串」：`LIKE '%tag%'` 会误命中，且无法表达空数组。

### D6 枚举列存小写契约值 + CHECK

`status` 列 `VARCHAR(32)`：帖子为 `draft` / `published`，账号为 `active` / `email_unverified` / `locked` / `deleted`，与 `PostStatus.code()`、`AuthUserResponse.status` 的对外取值一致；用 `AttributeConverter` 而非 `@Enumerated(EnumType.STRING)`，避免落到 `PUBLISHED` 这种大写名。CHECK 约束由迁移脚本声明（MySQL 8.0.16+ 强制）。

### D7 软删除：查询里显式过滤，不在基类挂全局过滤

- `posts`：`findReadable` / `findPublished` 的 JPQL 显式写 `deletedAt IS NULL`；`findByIdIncludingDeleted` 用 `findById`，是唯一能看到已删除行的入口。
- `users`：`AuthService` 需要读到 `status = DELETED` 的账号来决定"重建还是拒绝注册"（`register` 的既有分支），因此 `JpaUserStore.findByEmail` 保持"能读到已删除行"，可见性由服务层按 `status` 判定——与 `InMemoryUserStore` 现有行为一致。

### D8 乐观锁：`@Version` + 409 受控错误

`BaseEntity.version` 标 `@Version`；`update` 与 `markDeleted` 走"加载 → 修改 → flush"，冲突抛 `OptimisticLockingFailureException`。`GlobalExceptionHandler` 新增分支映射到 `ErrorCode.CONFLICT(40900, "数据已被修改，请刷新后重试", HttpStatus.CONFLICT)`，于是 `api-convention` 的段位枚举扩到 `409`（见该能力的 delta）。

- 否决「悲观锁 `SELECT ... FOR UPDATE`」：单条记录低频编辑，冲突罕见，锁会白白占住连接。
- 否决「复用 `40001`」：语义误导调用方，且掩盖"重试即可"的差别。

### D9 账号落库：`entity/UserEntity` + `repository/JpaUserStore`

`UserEntity extends BaseEntity` 持 `email`、`password_hash`、`nickname`、`status`、`password_changed_at`；`JpaUserStore implements auth.store.UserStore`，在实现内与 `AuthUser` record 互转——不在 `auth.*` 下新增文件（ADR-0009）。

- `createIfAbsent`：直接 `INSERT`，捕获唯一约束冲突（`DataIntegrityViolationException`）返回 `empty`，语义与内存版的 `compute` 一致。
- `replaceIf`：条件更新 `WHERE email = ? AND id = ? AND version = ?`，影响行数为 0 即返回 `false`。
- `save`：按 `id` 覆盖，`version` 自增。
- 唯一约束 `uq_users_email` 与软删除行的冲突是 ADR-0004 已记录代价：注销后同邮箱不可再注册；现有注册逻辑用 status 分支处理，落库后行为不变。

### D10 测试库：`wanderchina_test` + 每轮 `clean + migrate`

`src/test/resources/application.yml` 指向 `wanderchina_test` 并放开 `spring.flyway.clean-disabled`；`support/DatabaseReset.java` 在 `@BeforeAll` 阶段（早于 Spring 上下文加载）执行一次 `clean + migrate`，用静态标志保证每个 JVM 只做一次。各测试类负责清理自己写入的行。

- 否决「Testcontainers」：本机 Docker 守护进程未运行，且会让每次门禁多等一次容器启动。
- 否决「H2 兼容模式」：`CHECK` / `JSON` / `ON UPDATE` 语义与 MySQL 不同，测不出真问题。
- 否决「直接用 `wanderchina`」：测试数据会污染开发数据。

### D11 凭据缺失要指名缺项

`DB_USERNAME`、`DB_PASSWORD` 不给默认值，靠占位解析失败报出变量名（`Could not resolve placeholder 'DB_PASSWORD'`）；`DB_URL` 给默认 `jdbc:mysql://localhost:3306/wanderchina?...`，可用环境变量覆盖。

- 否决「给空默认值」：失败信息会变成 `Access denied` 或连到错误库，无法指明缺哪个配置项，违反 `data-layer` 的「连接凭据只来自环境」Scenario。

### D12 门禁只登记环境前提，不新增阶段

`.harness/config.json` 的 `$comment` 与 `.harness/README.md` 补一句"本地 MySQL 8 + `wanderchina_test` 库"；不新增门禁阶段（`check.mjs` 的 `ORDER` 是硬编码的，加阶段要同步改执行器，本 change 不做）。

## Risks / Trade-offs

- [Hibernate 校验与 `DATETIME(3)` 精度] → 先在实现阶段跑一次启动验证；若 `validate` 报类型不符，把两列改成 `DATETIME(6)`（仍满足毫秒精度），不改规格。
- [`JSON_CONTAINS` 走不了索引] → 帖子表规模小的时候可接受；帖子数超过十万或 tag 过滤成为主查询时，改 `post_tags` 子表 + 联合索引，并另立 change。
- [门禁从此依赖本机 MySQL] → 写进 `.harness/config.json` 注释与 README；换机器/CI 需要先建两个库，失败信息来自 Connector/J 的 `Unknown database`。
- [`users` 读路径不过滤 `deleted_at`] → 与 `database-convention` "所有业务读取过滤 `deleted_at`"的字面要求存在偏差；理由是注册流程必须看到已删除账号才能决定重建或拒绝，且 `auth-api` 的 status 语义本就承载可见性。若要收紧，需要另立 change 调整注册语义。
- [`AuthService` 构造器变更] → 5 个测试文件与 `DevSeedAccount` 相关装配需同步；漏改会在编译期暴露，不是静默风险。
- [账号标识由 `Long` 转 `String` 的往返] → `AuthUser.id` 是字符串、库列是 `BIGINT`，转换集中在 `JpaUserStore`；非十进制输入按解析失败处理，与现有 `Long.parseLong` 分支一致。
- [开发环境数据语义变化] → 重启后数据不再消失，与 `posts-api` 删除的 Requirement 一致；已按 `REMOVED` 处理，不存在"规格说要丢、实现说保留"的漂移。

## Migration Plan

1. **建库**（一次性，手工执行）：`CREATE DATABASE wanderchina CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;`，测试库同规格加 `CREATE DATABASE wanderchina_test ...`。
2. **配置环境**：`DB_USERNAME`、`DB_PASSWORD` 注入到运行环境（`DB_URL` 可选覆盖）；JDK 17 仍为既有前提。
3. **部署顺序**：代码与迁移脚本一起提交；应用启动时 Flyway 自动执行未执行的版本脚本，随后 Hibernate 校验实体与库表一致。
4. **验证**：启动后端 → 注册账号 → 发帖 → 重启后端 → 帖子与账号仍在；`node .harness/gates/check.mjs` 全绿。
5. **回滚**：回滚代码即可（`git revert`），旧版本不连接数据库、继续使用内存实现；MySQL 中已写入的数据不被读取也不丢失，恢复后可继续使用。不回滚迁移脚本——Flyway 社区版没有 undo，且旧代码不校验它。
