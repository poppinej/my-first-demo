# Proposal: add-database-convention

## Why

后端当前只有 Web 骨架，尚未引入 JPA、MySQL 驱动与 Flyway，数据层是一张白纸。AI 对话应用的首批表（用户、会话、消息）一旦落地，主键类型、约束风格与索引取舍会被复制到此后每一张表：等发现主键可枚举、随机主键拖慢聚簇索引、软删除查询漏过滤时，修改成本是重写全部实体与全部迁移脚本。现在用一次变更把规范定死，成本最低；推迟的代价是规范由第一张表的事实实现决定，届时只能追认而非设计。

## What Changes

- 新增 `database-convention` 能力规格，约束后续所有表、实体与迁移脚本：

- **主键**：全表统一 `id BIGINT NOT NULL`，取值由应用层雪花算法生成，禁用 `AUTO_INCREMENT`；引用列命名 `<单数实体>_id`。
- **公共字段**：`id`、`created_at`、`updated_at`、`deleted_at`、`version` 五列必备；时间列统一 `DATETIME(3)` 且按 UTC 存储，以数据库默认值为权威。标识在 HTTP 响应中以字符串呈现，避免前端按双精度浮点解析时失真。
- **约束原则**：默认 NOT NULL，NULL 仅表达业务上的未知或不适用；字符串不设空串默认值；枚举用 `VARCHAR(32)` + `CHECK`；金额用 `DECIMAL`；唯一性必须由 `UNIQUE` 约束表达。
- **索引策略**：逻辑外键列、高频等值条件、分页排序列必须建索引；等值列在前、范围列在后；单表索引（含主键）不超过 5 个；每个索引必须在变更中写出它服务的查询。
- **命名与迁移**：表名、列名 snake_case，表名用复数；DDL 全部由 Flyway 管理，`spring.jpa.hibernate.ddl-auto` 固定为 `validate`。

- 不改变现有 `api-convention`、`quality-gates`、`service-skeleton`、`frontend-shell` 的任何需求。

## Capabilities

### New Capabilities

- `database-convention`: 约束后端数据层的表结构、字段约束、索引与迁移方式，使所有业务表在主键、审计字段、空值语义与索引选择上保持一致且可预测。

### Modified Capabilities

无。现有四个能力的行为不变。

## Impact

- **依赖（实施阶段）**：`backend/pom.xml` 增加 `spring-boot-starter-data-jpa`、MySQL 驱动、`flyway-core` 与 `flyway-mysql`。
- **配置（实施阶段）**：`application.yml` 增加 datasource、连接时区、Flyway 与 JPA 校验配置。
- **代码**：后续所有 `@Entity`、Repository、Flyway 迁移脚本受本规范约束；本次变更不写任何代码。
- **门禁**：数据层测试需在真实 MySQL 语义下运行（方言差异会导致规范不可信），引入方式与首个迁移由后续实现变更决定。
- **其余系统**：本次不改前端与接口；标识以字符串呈现的约定在首个对话接口落地时生效，届时前端类型必须使用 `string`。

## Out of Scope

- 不实现实体类、Repository、Flyway 迁移脚本，不引入数据层依赖。
- 不定义 AI 对话业务模型本身（用户、会话、消息的字段集合），另立变更。
- 不做分库分表、读写分离、多租户隔离与数据脱敏。
- 不建物理外键，不使用自增主键与 UUID 主键。
- 不引入 `created_by` / `updated_by` 审计列（当前无鉴权体系）。