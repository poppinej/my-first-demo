# Spec Delta

## ADDED Requirements

### Requirement: 可撤销关系表允许物理删除行

以"行存在即关系成立、取消即关系不存在"表达状态的业务表 SHALL 在关系取消时物理删除该行；这类表 MUST 用 `UNIQUE` 约束表达"一人一条"，且唯一键 MUST NOT 包含 `deleted_at`。

#### Scenario: 取消关系后行消失

- **WHEN** 取消一条投票或收藏关系后直接查询该表
- **THEN** 对应行已不在表中，相关计数减一

#### Scenario: 重新建立关系

- **WHEN** 取消关系后再次建立同一对账号与帖子的关系
- **THEN** 新行写入成功，不触发唯一键冲突

#### Scenario: 公共字段仍然齐备

- **WHEN** 提交这类表的迁移脚本
- **THEN** 表仍含 `id`、`created_at`、`updated_at`、`deleted_at`、`version` 五列
- **AND** `deleted_at` 恒为 `NULL`，读取时附加的 `deleted_at IS NULL` 过滤恒真，不与既有软删除要求冲突

#### Scenario: 需要保留历史的表不适用

- **WHEN** 新表的删除需要保留内容供回看、审计或恢复（如评论）
- **THEN** 该表 MUST 采用软删除，删除后行仍保留在表中

#### Scenario: 唯一性由数据库拒绝重复

- **WHEN** 绕过应用逻辑直接向这类表写入已存在的账号与帖子组合
- **THEN** 数据库拒绝写入
