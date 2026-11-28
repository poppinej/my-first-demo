# Tasks: add-database-convention

## 1. 决策记录

- [x] 1.1 创建 `docs/decisions/0004-database-conventions.md`，记录主键策略（雪花 vs 自增 vs UUID）、外键策略（不建物理外键）、删除策略（`deleted_at`）与时间语义（`DATETIME(3)` + UTC）的取舍及被否决方案；验证：文件含「背景 / 决策 / 备选方案与取舍 / 后果 / 关联」五节，且每个被否决方案都写明了否决理由
- [x] 1.2 在 `docs/decisions/README.md` 索引表中登记 0004；验证：表格新增一行，编号连续且链接可跳转到该文件

## 2. 工件一致性

- [x] 2.1 核对 `proposal.md`、`specs/database-convention/spec.md`、`design.md` 对公共字段的表述是否一致（五列、`deleted_at` 可为 NULL、`version` 全表必备）；验证：三份文件中不再出现「version 对存在并发更新的聚合根表必备」这类条件表述
- [x] 2.2 核对「64 位标识对外以字符串呈现」同时出现在 spec 的 requirement 与 design 的兼容性说明中；验证：`openspec show database-convention --type spec` 之外，在 `design.md` 的 Compatibility 节能找到对应条目
- [x] 2.3 对照 `design.md` 的样板 DDL 逐条检查规范是否可落地：无 `AUTO_INCREMENT`、五列公共字段齐全、每表索引（含主键）不超过 5 个、索引与唯一约束命名符合前缀规则；验证：逐表手工计数并在评审记录中写明每表索引数（users 2、conversations 2、messages 2）

## 3. 校验

- [x] 3.1 运行 `openspec validate --all --strict`；验证：退出码为 0，输出中没有 strict 级警告
- [x] 3.2 运行 `node .harness/gates/check.mjs`；验证：退出码为 0（本次无代码改动，用于确认既有门禁未被文档变更影响）

## Workflow follow-up

- 评审无 Critical / High 问题后执行 `openspec archive add-database-convention`，把 `database-convention` 合并进 `openspec/specs/`。
- 归档后另立 `add-conversation-data-layer` 变更，承接依赖引入、雪花生成器、首个 Flyway 基线、schema 契约测试与三张业务表。
- 该实施变更开始时，同步在 `openspec/config.yaml` 的 `context` 中补充数据库规范入口，避免后续代理绕过 spec。