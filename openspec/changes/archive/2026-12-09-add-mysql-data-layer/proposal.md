# Proposal

## Why

后端至今没有数据层：`pom.xml` 只有 web / validation / security-crypto / nimbus / springdoc，`application.yml` 没有 `spring.datasource`，帖子与账号分别存在 `InMemoryPostStore`（`ConcurrentHashMap` + `AtomicLong`）与 `InMemoryUserStore` 中。这套形态有三条硬伤：

1. **数据不落盘**：后端重启后此前发布的帖子全部消失，这正是 `posts-api` 里「存储为进程内过渡实现」那条 Requirement 在描述的事实。
2. **发号器重启归零导致越权**：`AuthService` 用 `AtomicLong` 自增生成账号标识，重启后从 1 重新开始。一旦帖子已落库而账号仍在内存，新注册的账号会复用旧号码，从而取得他人帖子的编辑与删除权限（`PostService.requireAuthor` 通过 `post.authorId == authorId` 判定）。
3. **SQL 路径零覆盖**：迁移、列映射、软删除过滤、乐观锁都没有任何自动化验证，门禁只能验证内存实现。

现在做的代价最低：当前没有任何真实数据需要搬迁，切换只是一次性改造；推迟则要先写数据迁移脚本、安排停机窗口，并在此期间持续承担越权风险。

## What Changes

- **依赖**：新增 `spring-boot-starter-data-jpa`、`mysql-connector-j`、`flyway-core` 与 `flyway-mysql`（版本由 Spring Boot BOM 管理）。
- **配置**：`application.yml` 增加 `spring.datasource`（库 `wanderchina`，账号口令取自环境变量，仓库内只保留占位）与 `spring.jpa`（`ddl-auto=validate`、`open-in-view=false`）；JDBC URL 显式声明 `serverTimezone=UTC` 与 `utf8mb4` 连接参数。
- **标识生成**：新增雪花生成器（workerId 可配），替换 `InMemoryPostStore.idSequence` 与 `AuthService.idSequence` 两处自增，落实 ADR-0004 的主键口径。
- **实体映射**：`BaseEntity` 补 `@MappedSuperclass` / `@Id` / `@Version` / 时间列 `insertable=false, updatable=false`；`PostEntity` 补表映射（`tags` 列用 JSON，`status` 用可读值 + CHECK）；新增 `UserEntity`，与既有的 `AuthUser` record 做转换，`auth.*` 包不新增文件。
- **迁移脚本**：`V1__create_users.sql`、`V2__create_posts.sql`，含公共五列、`DATETIME(3)` 默认值与 `ON UPDATE`、唯一约束 `uq_users_email`、枚举 CHECK、按查询设计的索引；不建物理外键。
- **存储实现**：新增 `JpaPostStore` / `JpaUserStore` 替换两个 `InMemory*` 实现，`PostStore`、`UserStore` 接口与 `controller` / `service` 一行不改；`InMemoryPostStore` 与其测试删除。
- **BREAKING（开发环境）**：后端启动需要本地 MySQL 8 与已建好的 `wanderchina` 库，缺失时启动失败；重启后数据不再消失。
- **测试与门禁**：新增连 `wanderchina_test` 的集成测试（每次 `Flyway clean + migrate`），`.harness/config.json` 注释登记「本地 MySQL 8 + 测试库」为环境前提。

## Capabilities

### New Capabilities

- `data-layer`: 系统如何把业务数据持久化到 MySQL——连接与凭据来源、结构变更方式、主键生成、数据库权威时间、软删除可见性、并发更新冲突、测试库隔离与启动校验（新表与后续实体都复用这套行为）。

### Modified Capabilities

- `posts-api`: 删除「存储为进程内过渡实现」Requirement 及其「重启后数据不可见」Scenario——该行为由本次变更推翻，帖子改为落库并跨重启可见。
- `api-convention`: 扩展「错误码前三位与 HTTP 状态一致」的段位枚举，加入 `409` 对应 `40900`，用于乐观锁冲突这一新增的受控错误。

## Impact

- **代码**：`backend/pom.xml`、`backend/src/main/resources/application.yml`、`backend/src/main/java/com/learn/app/{entity,repository,config}/`、`backend/src/main/java/com/learn/app/auth/service/AuthService.java`（仅替换发号器）、`backend/src/main/resources/db/migration/`、`backend/src/test/**`。
- **接口**：响应体形状不变，帖子与账号标识仍以字符串返回（`PostDetailResponse.id` / `authorId` 已是 `String`），`docs/api/openapi.json` 无需重新生成。
- **前端**：零改动。
- **门禁**：`mvn -f backend/pom.xml test` 新增对本地 MySQL 8 与 `wanderchina_test` 库的依赖；环境不满足时该阶段失败，错误信息需指明缺少什么。
- **数据**：`wanderchina` 库当前不存在，无历史数据需要迁移；`users` 落库后，重启不再产生标识复用。
- **不做的部分**：`refresh_tokens`、`verification_codes`、`login_attempts` 三个短生命周期存储保持内存实现（重启即失效可接受）；不引入 Testcontainers（本机 Docker 守护进程未运行）；不做生产环境配置与连接池调优。
