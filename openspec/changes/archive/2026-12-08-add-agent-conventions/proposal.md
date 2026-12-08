# Proposal

## Why

进入业务模块开发（行程、景点、帖子）之前，接口形状已经被 `add-openapi-contract` 锁定，但「代码该怎么写」仍只存在于 30 多个后端文件与 40 多个前端文件的隐式模式里：统一响应体、错误码段位、`Clock` 注入、`'use client'` 的边界、Tailwind 令牌、DTO 与实体的边界、后端地址的唯一出口。Agent 每次开工都要重新读代码去猜，猜错一次就是一轮返工，而返工通常发生在「测试已按错误假设写完」之后，代价最高。

推迟的代价是每个新模块重复一次「猜约定 → 人纠正 → 重写测试」的循环；更隐蔽的代价是约定本身在漂移——后端 `controller/` 与 `auth/` 两套包结构并存，就是没有书面约定时长出来的。

## What Changes

- 新增 5 份项目规则文件（`.qoder/rules/`）：`backend-conventions.md`、`frontend-conventions.md`、`styling-conventions.md`、`database-conventions.md`、`api-conventions.md`，统一 `trigger: always_on`（`glob` 匹配语义官方未公开、无法自证生效，先保证注入）。
- 规则形态统一为「开工前 3 问 / 写代码时红线 / 提交前自检」，只保留指针与高频错误，不复制 spec 正文。
- 每份规则头部标注真源（对应 spec / ADR 编号）与冲突裁决顺序：与 spec 冲突时以 spec 为准，并提 change 修正规则。
- 后端包结构裁定为 layer-first（状态暂定）：新增业务逻辑进 `com.learn.app.service`，`auth.*` 冻结为历史结构。
- `openspec/config.yaml` 的 `operations.apply.guidance` 增加 2 条：实施前按改动端读对应规则；规则与本次 design 冲突时以 design 为准并在 `tasks.md` 记录豁免理由。
- 新增 `docs/decisions/0009-layer-first-packages.md`（状态：暂定），并在 `docs/decisions/README.md` 索引中登记。
- `AGENTS.md` 补导航：目录地图列出 5 份规则及其触发方式，「硬性规则」增加「实施前读对应端约定」一条，参考节登记 ADR-0009。
- 每条红线标注 `[门禁]`（已有测试或快照覆盖）或 `[自觉]`（无机器校验），便于后续把 `[自觉]` 逐步升级。

## Capabilities

### New Capabilities

（无）

### Modified Capabilities

（无）

本变更只改 Agent 治理层（规则文件、工作流配置、ADR），不改变任何运行时行为，因此没有 spec delta，`.openspec.yaml` 标记 `skip_specs: true`。规则声称的约束，凡是能被机器判定的，都已经落在既有能力里：接口形状归 `api-convention`，公共字段归 `database-convention`，品牌令牌归 `ui-foundation`。

## Impact

- `.qoder/rules/`：新增 5 份文件，与既有 `workflow.md` 并存；`workflow.md` 不动。
- `openspec/config.yaml`：`operations.apply.guidance` 增加 2 行，其他键不动。
- `docs/decisions/`：新增 ADR-0009，更新索引表一行。
- `AGENTS.md`：目录地图 `.qoder/rules/` 从 1 行展开为 6 行，「硬性规则」增加 1 条，第 10 节参考增加 1 条；五阶段流程表格不动。
- 不触碰 `backend/` 与 `frontend/` 任何文件，不需要子仓库提交与指针更新。
- 不改变 `.harness/config.json` 与门禁命令；`node .harness/gates/check.mjs` 应保持通过。
- 不改变 `openspec/specs/` 下任何既有能力。

## Out of Scope

- **不实现 `BaseEntity`**，不引入 JPA / Flyway / MySQL。数据层归 `add-conversation-data-layer`，规则文件里只留一句「实体继承 BaseEntity」。
- **不迁移 `com.learn.app.auth.*`** 到 layer-first 结构。`auth` 保留现状并冻结，迁移另立 change。
- **不迁移既有 DTO**：`controller/OpsCardDTO` 等留在原处，只有新增 DTO 才适用 `dto/` 约定。
- **不新增门禁阶段**。若今后要为规则加机器校验（如「新实体必须继承 BaseEntity」），需要同步 `.harness/gates/check.mjs` 的 `ORDER` 数组，属于另一个 change。
- **不重写 `AGENTS.md` 的五阶段流程**。只在目录地图与「硬性规则」补指针；流程条文、阶段表本身不改，也不把规则正文搬进去。
- **不写 spec delta**，理由见 Capabilities 一节。
