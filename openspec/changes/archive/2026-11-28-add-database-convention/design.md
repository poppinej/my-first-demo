# Design: add-database-convention

## Context

- 后端是 Spring Boot 3.4.4 / JDK 17 单模块，`pom.xml` 现有依赖只有 web 与 validation，`application.yml` 尚无 datasource。数据层为空，规范此时定稿成本最低（动机见 proposal.md）。
- 目标数据库为 MySQL 8.0：`CHECK` 自 8.0.16 起真正强制，`DATETIME(3)` 与 InnoDB 聚簇主键可用。若实际目标是 5.7，`CHECK` 一条会退化为装饰，需重新评估。
- 应用以单实例开发为主，但主键一旦上线无法回退，必须为多实例与将来分片留余地。
- 前端是 TypeScript：JSON 数字精度上限为 2^53-1，64 位标识若以数字返回会在浏览器端静默失真。
- 门禁从仓库根执行 `mvn -f backend/pom.xml`，后端改动先落 `backend/` 子仓库再回顶层提交指针。

## Goals / Non-Goals

**Goals:**

- 让"新增一张表"成为不需要讨论的动作：公共字段、时间语义、索引规则、迁移方式各自只有一个答案。
- 规范可以被机械校验：公共字段、索引数量、无自增、无物理外键都能写成对库结构的断言测试。

**Non-Goals:**

- 不定义对话业务模型（用户、会话、消息的字段集合）；样板 DDL 只用于证明规范可落地。
- 不解决分库分表路由、读写分离、多租户隔离。
- 除软删除过滤外，不规定 Repository 层的查询写法。

## Decisions

### D1 主键：`BIGINT` + 应用生成的雪花标识

- 位分配：1 位符号 + 41 位毫秒（纪元 `2024-01-01T00:00:00Z`，可用至 2093 年）+ 10 位 workerId + 12 位序列（4096/毫秒）。
- workerId 由配置 `app.id.worker-id` 注入，默认 0，保留 1024 个槽位。
- 被否决：
  - `AUTO_INCREMENT`：ID 连续可枚举，会话 ID 一旦进入前端 URL 就能被遍历；分片迁移时主键必须重建。
  - UUIDv4 存 `BINARY(16)`：随机值使 InnoDB 聚簇索引频繁页分裂，消息表这类高频写入最先受影响。
  - UUIDv7：有序性解决了写入问题，但 16 字节主键让每个二级索引膨胀一倍，且 ID 不可读、排查困难，收益不抵代价。
  - 数据库端生成：MySQL 没有原生雪花，自建序列表会引入额外往返与锁竞争。

### D2 对外标识：字符串序列化

雪花值超过 JS 安全整数范围。约定 HTTP 层 DTO 的标识字段用 `String`，不使用 `Long`；不使用全局 Jackson 数字转字符串配置，避免把计数、金额一并改写。

被否决：全局 Long 转字符串（副作用不可控）；前端接收后用字符串处理（JSON 解析阶段精度已丢失，事后转换救不回来）。

### D3 外键：不建物理外键

- 被否决：物理外键。父行上的共享锁会让消息批量插入与用户删除互相阻塞；归档与大批量删除无法分批；分片后跨库外键无法维持。
- 代价与补偿：引用完整性由应用层与测试保证，必须覆盖"插入不存在的父标识被拒绝"与"父行删除后子行如何处理"两类用例。

### D4 删除：`deleted_at` 时间戳

- 被否决：`is_deleted` 布尔（丢失删除时刻，无法做"删除 N 天后清理"，审计价值低）；物理删除（对话数据误删不可恢复）。
- 索引影响：软删除列作为等值条件进入联合索引，位置在排序列之前。

### D5 时间：`DATETIME(3)` + UTC + 数据库为权威

- 选 `DATETIME(3)` 而非 `TIMESTAMP`：后者有 2038 上限，且随会话时区做隐式转换，跨环境部署极易出现整体偏移。
- 存 UTC 要求 JDBC 连接显式声明时区（Connector/J 8 使用 `connectionTimeZone=UTC`），否则服务器默认时区会污染写入值。
- JPA 侧映射为 `insertable=false, updatable=false`，取自由 `DEFAULT CURRENT_TIMESTAMP(3)` 与 `ON UPDATE` 维护的列。
- 被否决：`@CreatedDate` / `@LastModifiedDate` 审计。JVM 时钟与数据库时钟成为两套来源，迁移脚本与批量写入绕开应用时数值不一致。

### D6 版本号：全表必备（对初稿的修正）

初稿写的是"存在并发更新的聚合根才需要"。改为全表必备，原因是 Spring Data JPA 的 `save()` 依赖 `@Version` 判断实体是新还是已存在：没有 version 属性的实体，主键在插入前已被赋值，会被判定为已存在而走 `merge`，多出一次 SELECT，并且并发语义难以解释。

- 实体字段必须是包装类型 `Integer version` 且不初始化；写成原始类型 `int` 会让新实体永远被判定为已存在。
- 被否决：无 version 的表实现 `Persistable` + 瞬态标记（每个实体重复一遍，且标记回填存在窗口期）；用 `EntityManager.persist` 绕开 `save`（团队约定会分裂成两套写法）。

### D7 枚举：`VARCHAR(32)` + `CHECK`

- 被否决：`TINYINT` 码值（排查要查字典，可读性差）；MySQL 原生 `ENUM`（增删取值要 `ALTER TABLE` 重建表）。
- 该决策依赖 MySQL 8.0.16+ 才真正拒绝非法值。

### D8 命名与迁移

- 表名复数 snake_case：`user`、`order` 这类单数名会与函数名和关键字产生摩擦，复数避开一批坑。
- Java 字段保持 camelCase，靠 Spring Boot 默认的 camelCase→snake_case 物理命名策略映射，与项目既有的前端驼峰约定一致。
- DDL 只走 Flyway，`spring.jpa.hibernate.ddl-auto=validate`。被否决：`ddl-auto=update`，生产事故高发，且会让迁移脚本与库结构脱节。

### D9 索引：写进变更、上限 5 个

- 上限 5 个（含主键）是给"随手加索引"设的刹车：单表索引超过 5 个，通常说明这张表承担了过多职责。
- 被否决：不设上限、按需添加。写入放大的代价没有一个角色负责。

### D10 数据层测试：Testcontainers MySQL

- 被否决：H2。`CHECK` 强制、`ON UPDATE CURRENT_TIMESTAMP(3)`、`utf8mb4` 排序规则、`ALTER TABLE` 语义都与 MySQL 不同，用 H2 断言"规范被遵守"等于自欺。
- 代价：需要 Docker。该风险见下节。

## 样板表结构

用于验证规范能落到具体表上，这些表不属于本变更的实现范围：

```sql
CREATE TABLE users (
    id           BIGINT       NOT NULL,
    email        VARCHAR(255) NOT NULL,
    display_name VARCHAR(64)  NOT NULL,
    created_at   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    deleted_at   DATETIME(3)  NULL     DEFAULT NULL,
    version      INT          NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    UNIQUE KEY uq_users_email (email)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE conversations (
    id         BIGINT       NOT NULL,
    user_id    BIGINT       NOT NULL,
    title      VARCHAR(255) NOT NULL,
    status     VARCHAR(32)  NOT NULL DEFAULT 'ACTIVE',
    created_at DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    deleted_at DATETIME(3)  NULL     DEFAULT NULL,
    version    INT          NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    KEY idx_conversations_user_updated (user_id, deleted_at, updated_at),
    CONSTRAINT ck_conversations_status CHECK (status IN ('ACTIVE', 'ARCHIVED'))
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE messages (
    id              BIGINT      NOT NULL,
    conversation_id BIGINT      NOT NULL,
    role            VARCHAR(16) NOT NULL,
    content         MEDIUMTEXT  NOT NULL,
    created_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    deleted_at      DATETIME(3) NULL     DEFAULT NULL,
    version         INT         NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    KEY idx_messages_conversation_created (conversation_id, deleted_at, created_at),
    CONSTRAINT ck_messages_role CHECK (role IN ('USER', 'ASSISTANT', 'SYSTEM'))
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;
```

每个索引对应的查询（规范要求"索引必须服务具体查询"）：

| 索引 | 服务的查询 |
| --- | --- |
| `uq_users_email` | 注册与登录时的邮箱唯一性 |
| `idx_conversations_user_updated` | `WHERE user_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC` |
| `idx_messages_conversation_created` | `WHERE conversation_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT ?` |

## Risks / Trade-offs

- [软删除行仍占用唯一键] `uq_users_email` 对已注销用户同样生效，同一邮箱无法重新注册 → 约定：需要复用的唯一键在业务上改为物理删除，或在删除时改写唯一列；不引入哨兵值方案，具体在对应变更中说明。
- [雪花依赖主机时钟] NTP 跳变可能造成回退 → 偏移 ≤ 5ms 自旋等待，超过则抛受控错误；workerId 冲突由启动配置暴露，不在代码里自动探测。
- [全表 version 对追加型表无意义] `messages.version` 恒为 0 → 接受，换取 `save()` 语义统一。
- [Testcontainers 依赖 Docker] 无 Docker 的环境跑不了数据层测试 → 引入数据层时必须同时保证该测试可运行，不允许以"环境没有 Docker"为由让它自动跳过。
- [UTC 依赖连接串配置] 漏配时区参数会让时间整体偏移 → 连接串在实现变更中显式写死，并补一条"写入后读回值不变"的测试。
- [索引上限 5 个可能不够] 报表类表会撞上限 → 撞上限时先拆表或拆职责，而不是提高上限；确需例外时在同一变更中给出查询与实测依据。

## Migration Plan

本变更只产出规范，不产生数据库结构变化，无回滚对象；若规范需要作废，再走一次 change 删除对应 requirement。规范自归档起对立项之后的表生效，当前库中没有既存表，不存在追溯改造。

后续实施变更（`add-conversation-data-layer`）的顺序：依赖 → 连接与迁移配置 → 雪花生成器与时钟回拨测试 → 首个 Flyway 基线 → schema 契约测试 → 三张业务表。

## Compatibility

- 对现有 `api-convention`、`quality-gates`、`service-skeleton`、`frontend-shell` 无影响。
- 对前端：标识由数字变字符串，前端类型必须用 `string`。该影响在首个对话接口落地时兑现，本次不改前端。

## Open Questions

- 首个数据层变更用 Testcontainers 还是本机 MySQL 实例，取决于 CI 是否具备 Docker；不影响本规范内容。
- 消息表是否需要按会话或按月分区，留到真实数据量出现后再评估。