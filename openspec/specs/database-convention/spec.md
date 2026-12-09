# database-convention Specification

## Purpose

统一后端数据层的表结构、字段约束、索引与结构变更方式，使任何新增表在标识生成、空值语义、审计字段与查询性能上可预测，评审者不必逐表重新论证同类问题。

## Requirements

### Requirement: 业务表主键统一为应用生成的有序整数

系统 SHALL 使每张业务表的主键列为 `BIGINT NOT NULL`，取值由应用在写入前生成且随时间单调递增；结构 MUST NOT 依赖数据库自增或随机值生成主键。

#### Scenario: 新增业务表

- **WHEN** 新增一张业务表并提交其迁移脚本
- **THEN** 该表存在名为 `id` 的 `BIGINT NOT NULL` 主键，且脚本中不含 `AUTO_INCREMENT`

#### Scenario: 写入新记录

- **WHEN** 应用插入一条未指定主键的记录
- **THEN** 主键由应用生成后随插入语句一起写入，数据库不参与取值

### Requirement: 64 位标识对外以字符串呈现

系统 SHALL 在 HTTP 响应中把以 64 位整数存储的标识序列化为字符串，使调用方按双精度浮点解析时不丢失精度。

#### Scenario: 响应包含会话标识

- **WHEN** 接口返回包含会话标识或消息标识的响应
- **THEN** 该字段为字符串，值与库中 64 位标识逐位一致

### Requirement: 表间引用列命名一致且带索引

系统 SHALL 将对其他业务表的引用列命名为 `<实体单数>_id`，类型与目标表主键一致；非空的引用列 MUST 建有索引，且 MUST NOT 建立物理外键约束。

#### Scenario: 新增引用列

- **WHEN** 新增表引用会话表
- **THEN** 列名为 `conversation_id`、类型为 `BIGINT`，且存在以该列为最左列的索引

#### Scenario: 迁移包含物理外键

- **WHEN** 迁移脚本中出现 `FOREIGN KEY` 约束
- **THEN** 评审拒绝该脚本，引用一致性由应用层与测试保证

### Requirement: 标识生成在时钟回拨与并发下不产生重复

系统 SHALL 保证并发生成的标识互不相同；当系统时间回拨时 MUST 拒绝生成并返回受控错误，或等待时钟追平后再生成。

#### Scenario: 时钟回拨

- **WHEN** 生成标识时检测到当前时间早于上次生成时间
- **THEN** 不生成新标识，返回受控业务错误或等待至时钟追平

#### Scenario: 并发生成

- **WHEN** 同一毫秒内多个线程同时生成标识
- **THEN** 得到的标识互不相同且整体有序

### Requirement: 每张业务表包含固定审计字段

系统 SHALL 使每张业务表包含 `id`、`created_at`、`updated_at`、`deleted_at`、`version` 五列公共字段；其中除 `deleted_at` 外均为 NOT NULL，`deleted_at` 为 NULL 表示记录有效。

#### Scenario: 新增表

- **WHEN** 新增业务表的迁移脚本
- **THEN** 该表包含五列公共字段，`created_at` 与 `updated_at` 为 NOT NULL，`deleted_at` 可为 NULL

#### Scenario: 时间落库精度

- **WHEN** 记录在任意时区写入
- **THEN** 落库值为 UTC 时刻，保留毫秒精度，读取方按 UTC 还原

### Requirement: 审计时间由数据库写入

系统 SHALL 以数据库默认值作为 `created_at` 与 `updated_at` 的唯一权威，应用层 MUST NOT 覆盖这两个值。

#### Scenario: 插入记录

- **WHEN** 应用插入一条未显式提供时间的记录
- **THEN** 两个时间列由数据库填充，应用代码不参与赋值

#### Scenario: 更新记录

- **WHEN** 一行记录被更新
- **THEN** `updated_at` 自动推进，`created_at` 保持不变

### Requirement: 软删除且默认不可见

系统 SHALL 以 `deleted_at` 非 NULL 表示记录已删除；所有面向业务的读取 MUST 只返回 `deleted_at IS NULL` 的记录。

#### Scenario: 已删除会话

- **WHEN** 某会话被软删除后再次查询会话列表
- **THEN** 该会话不出现在结果中，其行仍保留在表中

#### Scenario: 读取路径漏过滤

- **WHEN** 某读取路径未排除已删除记录
- **THEN** 该缺陷由自动化测试发现，而不是依赖人工复核

### Requirement: 每张业务表包含版本号

系统 SHALL 使每张业务表包含 `version` 列（`INT NOT NULL DEFAULT 0`）；更新时版本不匹配 MUST 失败而非覆盖。

#### Scenario: 并发修改同一行

- **WHEN** 两个请求基于同一版本先后更新同一行
- **THEN** 后提交的一方失败并收到受控冲突错误，先提交的数据保持不变

#### Scenario: 新增表遗漏版本列

- **WHEN** 新增业务表的迁移脚本缺少 `version` 列
- **THEN** 评审拒绝该脚本

### Requirement: 列默认非空且空值语义显式

系统 SHALL 使新增列默认为 NOT NULL；仅当业务上未知或不适用时才允许 NULL，并在结构中记录该列 NULL 的含义；字符串列 MUST NOT 以空串代替"无值"。

#### Scenario: 新增列未声明可空

- **WHEN** 迁移脚本新增一列但未声明允许 NULL
- **THEN** 该列为 NOT NULL

#### Scenario: 必填字符串写入空串

- **WHEN** 必填字符串列收到空串
- **THEN** 写入前校验失败并返回字段级错误，空串不落库

#### Scenario: 可空列缺少语义说明

- **WHEN** 迁移脚本新增可空列但未在变更中说明 NULL 代表什么
- **THEN** 评审拒绝，要求补充语义或改为 NOT NULL

### Requirement: 唯一性与枚举取值由数据库约束保证

系统 SHALL 用 `UNIQUE` 约束表达业务唯一键，用可读字符串列加 `CHECK` 约束限制枚举取值；违反约束的写入 MUST 被数据库拒绝。

#### Scenario: 重复唯一键

- **WHEN** 写入与已有记录相同的业务唯一键
- **THEN** 数据库拒绝写入，应用返回冲突错误

#### Scenario: 未定义的枚举值

- **WHEN** 向枚举列写入约束之外的值
- **THEN** 数据库拒绝写入

### Requirement: 索引服务于具名查询且数量受限

系统 SHALL 为逻辑外键列、高频等值过滤列与分页排序列建立索引，并在变更中注明每个索引服务的查询；单表索引（含主键）MUST NOT 超过 5 个，MUST NOT 存在可被同表其他索引最左前缀覆盖的冗余索引，低区分度列 MUST NOT 单独建索引。

#### Scenario: 分页拉取会话消息

- **WHEN** 按会话分页查询消息并按时间排序
- **THEN** 该查询由单个联合索引支撑，不出现全表扫描

#### Scenario: 提交冗余索引

- **WHEN** 变更中的索引可被同表另一索引的最左前缀覆盖
- **THEN** 评审拒绝该索引

#### Scenario: 索引未对应任何查询

- **WHEN** 变更新增索引但未说明它服务的查询
- **THEN** 评审拒绝该索引

### Requirement: 长文本字段不进入普通索引

系统 SHALL 将消息正文等大文本存入独立的大文本列，该列 MUST NOT 设置默认值，MUST NOT 建立普通索引。

#### Scenario: 消息正文列

- **WHEN** 新增存储消息正文的列
- **THEN** 该列为大文本类型、无默认值，且不存在以它为列的索引

### Requirement: 结构变更只能通过版本化迁移

系统 SHALL 通过版本化迁移脚本变更表结构；应用启动时 MUST 校验实体映射与库表一致，不一致时启动失败，MUST NOT 自动修改表结构。

#### Scenario: 实体与库表不一致

- **WHEN** 实体新增字段而库中无对应列
- **THEN** 应用启动失败并指出不一致，而不是自动加列

#### Scenario: 已执行迁移被改动

- **WHEN** 已执行过的迁移脚本内容被修改
- **THEN** 迁移校验失败并阻止启动

### Requirement: 命名风格一致

系统 SHALL 使用复数 snake_case 表名与 snake_case 列名；索引名以 `idx_` 开头、唯一约束名以 `uq_` 开头，后接表名与被约束列。

#### Scenario: 新增表与索引

- **WHEN** 提交新表的迁移脚本
- **THEN** 表名与列名为 snake_case，表名为复数，索引与唯一约束符合前缀命名规则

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
