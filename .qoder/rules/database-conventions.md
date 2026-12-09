---
trigger: always_on
---

# 数据模型约定（指针，实施时按此写）

真源：`openspec/specs/database-convention/spec.md`（含「可撤销关系表允许物理删除行」门类）、`docs/decisions/0004-database-conventions.md`、`docs/decisions/0011-post-interaction-storage.md`。
与 spec 冲突时以 spec 为准，并提 change 修正本文件。**本文件不复制字段表**——需要列定义、索引规则、迁移流程时读 spec，避免两处漂移。

当前状态：数据层已落地（JPA 实体 + Flyway 迁移，`ddl-auto=validate`）。本文件约束新增与既有实体。

## 红线

- `[自觉]` 新实体 `extends BaseEntity`，不自己声明 `id` / `created_at` / `updated_at` / `deleted_at` / `version`。
- `[自觉]` 主键是应用生成的雪花 `BIGINT`；禁止 UUID 主键，禁止 `AUTO_INCREMENT`（ADR-0004 有否决记录）。
- `[自觉]` 时间列由数据库写入：实体上标 `insertable=false, updatable=false`；禁止用 `@PrePersist` / `@PreUpdate` 写时间——那会用应用值覆盖数据库默认值。
- `[自觉]` 软删除用 `deleted_at`，业务读取必须过滤 `deleted_at IS NULL`；**不要**在基类挂全局过滤（会让归档、审计、恢复查询失效）。
- `[自觉]` 表间引用不建物理外键；引用列名为 `<实体单数>_id`，非空引用列必须带索引。
- `[自觉]` 枚举以 `VARCHAR + CHECK` 存可读值，不用数字魔法值。
- `[自觉]` **可撤销关系表**（行存在即关系成立）取消时物理删行，用 `UNIQUE` 表达“一人一条”，且唯一键不含 `deleted_at`（`NULL` 会让唯一索引失效）；需要保留内容供回看、审计或恢复的表（如评论）仍走软删除。判据与场景见 `openspec/specs/database-convention/spec.md` 的「可撤销关系表允许物理删除行」，实例见 `post_votes` / `post_collects`（物理删行）与 `post_comments`（软删除）。
- `[门禁]` 64 位标识在 HTTP 响应里是字符串（`ApiContractSnapshotTest` 覆盖）；前端拿到的是 `string`，不要 `Number(id)`。

## 什么时候读 spec

- 要写迁移脚本、定索引、定唯一约束、判断列可空性时。
- 实体与库表不一致导致启动失败时（`ddl-auto=validate`，不会自动改表）。
