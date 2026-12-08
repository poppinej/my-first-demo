# ADR-0009：后端包结构采用分层（layer-first）

- 状态：暂定（provisional，可被后续 ADR 取代）
- 日期：2026-12-07
- 决策者：项目维护者 + AI 编码代理

## 背景

后端包结构目前是两套并存，没有任何书面约定：

```
com.learn.app
├── controller/AuthController.java            <- 按层：HTTP 入口集中在顶层包
├── controller/OpsCardDTO.java                <- 按层：首页 DTO 也在顶层包
├── auth/service/AuthService.java             <- 按特性：业务逻辑在 auth 包内
├── auth/dto/AuthCredentialsRequest.java      <- 按特性：DTO 跟着 auth 走
└── auth/store/  auth/security/  auth/mail/   <- 按特性：其余子域也在 auth 内
```

进入业务模块开发（行程、景点、帖子）后，每个新模块都要回答同一个问题：代码放哪个包？没有答案时，Agent 与人都只能参照最近一次改过的文件，结构会继续分叉——`controller/` 会变成多个业务域入口的混合抽屉，而每个新模块又各自长出一个 `xxx/` 包。

## 决策

我们决定：**新增业务代码按层归位（layer-first），`auth/` 冻结为历史结构。**

具体做法：

- `controller/`：HTTP 入口，只做「绑定 + `@Valid` + 委派」。
- `service/`：业务逻辑与事务边界；新增业务代码一律进这里。
- `repository/`：持久化接口（随数据层落地）。
- `entity/`：JPA 实体，全部继承 `BaseEntity`（随数据层落地）。
- `dto/`：请求 / 响应 `record`；既有 `controller/*DTO` 不迁移。
- `auth/`：**冻结**，不再新增文件；其迁移另立 change。
- 规则载体：`.qoder/rules/backend-conventions.md` 的「开工前 3 问」第 1 问。

## 备选方案与取舍

| 方案 | 优点 | 代价 | 为什么未采纳 |
| --- | --- | --- | --- |
| layer-first（本决策） | 与既有 `controller/`、`config/`、`common/` 一致；新增模块不需要新建包；评审时"这段逻辑属哪层"有唯一答案 | 单个业务域的文件分散在 6 个包；`service/` 会随业务域数量线性增长 | — |
| feature-first | 单业务域自洽，删除/迁移一个域只动一个包；`auth/` 已经是这个形状 | 与既有 `controller/` 冲突，需要立刻搬迁；跨域共享（如 `dto/`）反而要再开一个公共包 | 与存量结构冲突最大，搬迁 26 个文件 + 全部测试 import，超出当前阶段可承受范围 |
| 维持现状（不裁定） | 零成本 | 每新增一个模块都要重新猜；结构继续分叉 | 本次的目的就是消除这个空白 |
| 立即把 `auth/` 迁到 layer-first | 结构彻底统一 | 26 个文件 + 全部测试 import 改动，与"写规则"这件事不成比例 | 收益低于成本；用「冻结」替代迁移，可随时在后续 change 中执行 |

## 后果

**正面**

- 新模块的第一个文件放哪里不再是问题，规则文件可以给出唯一答案。
- 与既有 `controller/` / `config/` / `common/` 的按层习惯一致，不需要解释两套体系。
- `auth/` 冻结后结构停止继续分叉，迁移范围被固定住（不会越拖越大）。

**负面 / 需要承担的代价**

- 「业务逻辑放哪」短期内存在 **3 个归属地**：`auth/service/`（历史）、`service/`（新）、`controller/`（入口）。Agent 必须读到「`auth.*` 是豁免区」那一行，否则会往 `auth/` 里加东西。
- 单业务域被拆散在 `controller/`、`service/`、`dto/`、`entity/`、`repository/` 五处，定位一个功能的完整调用链需要跳包。
- `service/` 与 `dto/` 会随业务域数量增长，将来可能在单包内出现明显的域分组需求。

**触发重新评估的条件**

- `service/` 单包文件数超过 20（说明按层切分已经开始掩盖业务边界）。
- 出现第三个业务域（当前为 `auth` 与首页/内容），且三个域之间共享实体或服务出现循环依赖。
- 数据层落地后，`repository/` 或 `entity/` 出现明显的跨域耦合（例如多个域共用同一实体）。

触发后另立 ADR 评估切回 feature-first；迁移成本由 `auth/` 冻结策略控制，不会随时间线性放大。

## 关联

- 规格：`openspec/specs/database-convention/spec.md`（公共字段，与包结构正交）
- 变更：`openspec/changes/add-agent-conventions/`
- 规则：`.qoder/rules/backend-conventions.md`
- 后续实施：`add-conversation-data-layer`（`repository/`、`entity/`、`dto/` 的实际启用时机）
