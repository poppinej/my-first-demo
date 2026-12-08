# Design

## Context

治理层的现状（`See proposal.md - Why` 说明动机，这里只讲约束）：

- `.qoder/rules/` 只有一个 `workflow.md`（`trigger: always_on`，33 行），内容全部围绕流程（会话启动、TDD、收尾），**没有一条关于"代码该长什么样"**。
- `openspec/config.yaml` 已有 `operations.apply.guidance` 两条：重读 tasks/design、每组任务跑门禁。
- 规则引擎的能力边界（来自 Qoder CLI 文档）：`trigger` 取值 `always_on` / `manual` / `model_decision` / `glob`；`model_decision` 必须带非空 `description`，`glob` 必须带有效 `glob`，缺字段时**正文不会注入**。

代码层的既有事实（本次取证，全部来自当前仓库）：

| 事实 | 位置 |
| --- | --- |
| 统一响应体是 `ApiResponse<T>` 的 record + `ok()` / `error(ErrorCode)` 静态工厂 | `backend/../common/ApiResponse.java` |
| 错误码是枚举，前三位必须等于对应 HTTP 状态 | `common/ErrorCode.java` |
| 所有异常从 `GlobalExceptionHandler` 出口，参数错误转 `data.fields` | `common/GlobalExceptionHandler.java` |
| 时间统一注入 `Clock`（`ClockConfig`），`main` 里 `Instant.now()` 为 **0 处** | `config/ClockConfig.java` |
| 后端包结构**两套并存**：`controller/`（按层）与 `auth/{dto,service,store,...}`（按特性） | `backend/src/main/java/com/learn/app/` |
| 无 JPA、无实体、无 `BaseResponse`、无 `@PrePersist`；账号是 `AuthUser` record + 内存 map | `pom.xml`、`auth/store/` |
| 前端后端地址唯一出口是 `lib/api.ts` 的 `BACKEND_URL` | `frontend/lib/api.ts` |
| 后端形状只从 `api-schema.d.ts` 派生（`Schema<>` / `Payload<>`） | 同上 |
| `'use client'` 只出现在交互组件（14 个文件，全是表单/筛选/轮播） | `frontend/components/**` |
| 颜色走 `globals.css` 的 oklch 令牌 + `@theme inline`，类名合并用 `cn()` | `app/globals.css`、`lib/utils.ts` |
| 公共字段规范已定稿：雪花 `BIGINT` 主键、DB 写时间、软删除、`version` | `openspec/specs/database-convention/spec.md`、ADR-0004 |

## Goals / Non-Goals

**Goals:**

- 让"实施阶段该遵守什么"在**编辑文件的那一刻**就进入上下文，而不是靠 Agent 每次重新读代码。
- 让规则成为 spec 的**指针而非副本**：spec 变，规则不需要跟着抄一遍。
- 把唯一一处"无书面答案"的裁定（后端包结构）成文，并标明它是暂定的。
- 让每条规则可被审计：它是被门禁守着的，还是纯靠自觉。

**Non-Goals:**

- 不建立"规则 = 规范真源"的第二权威（真源仍是 `openspec/specs/` 与 `docs/decisions/`）。
- 不覆盖跨工具场景（Cursor / Claude Code 的规则格式不同），本次只做 Qoder 项目规则。
- 不做规则内容的机器校验（那需要新增门禁阶段并改 `check.mjs` 的 `ORDER`，超出本 change）。

## Decisions

### D1：规则写成"自检清单"，不写成规范副本

每份文件三段：**开工前 3 问 / 写代码时红线 / 提交前自检**，头部一行声明真源与裁决顺序。规范细节留在 spec，规则里只留"最容易犯的那 5 条"。

- 否决 **搬迁型**（把 spec 正文搬进规则、让规则当权威）：`openspec validate --all --strict` 校验的是 spec，规则没有任何校验器；规则成为权威等于拆掉门禁。
- 否决 **生成型**（脚本从 spec 生成规则）：WHEN/THEN 是陈述句，适合裁决不适合指导动作；生成器本身也要维护，收益为负。
- 代价：Agent 需要愿意读指针指向的 spec。缓解：规则里的每条红线都自带足够信息即可动手，指向 spec 只是为了"为什么"和"边界情况"。

### D2：触发机制双保险（规则常驻 + apply guidance）

「spec 写完、准备开发」是**流程事件**，规则引擎只认 `always_on` / `model_decision` / 文件路径匹配，看不见流程。所以必须两段接：

| 接点 | 载体 | 覆盖什么 | 失效方式 |
| --- | --- | --- | --- |
| 规则常驻 | `trigger: always_on`（5 份） | 正文始终在上下文里，写任何文件都能对照 | 上下文压缩或预算不足时可能被截断/去重 |
| 流程钩子 | `openspec/config.yaml` → `operations.apply.guidance` 2 行 | 开工前显式对照，含"放哪个包"这类还没有文件的决策 | 依赖 Agent 遵守文字约定 |

- 否决 **只靠 glob（路径匹配）**：新模块第一个文件的路径决策发生在匹配之前；且 `glob` 的匹配语义官方未公开，无法在会话内自证生效（本 change 落地时即因此放弃）。
- 否决 **只靠 always_on**：5 份文件常驻，每轮都占上下文；规则与当前任务无关时会被忽略（注意稀释）。→ 但这只是**成本**问题，不是**正确性**问题；在"能否生效"无法验证时，成本让位于确定性。
- 否决 **只靠 tasks.md 第一条任务**：每个 change 都多一条样板任务，噪音大且容易演变成走过场。

实施结果：原定 `backend/frontend/styling` 用 `trigger: glob`、`database/api` 用 `always_on`。落地时 `glob` 无法在会话内验证（D7-4），按回退方案**统一改为 `always_on`**，正文零改动，代价是每轮多约 94 行。`config.yaml` 的 apply guidance 仍保留：`always_on` 只保证"正文在上下文里"，guidance 管的是"开工前逐条对照"。

### D3：切 5 份，`frontend` 与 `styling` 内容相邻但保留拆分

两者都作用在 `.tsx` 上（改用 `always_on` 后不再靠触发区区分），被否决的替代是合并成一份 `frontend-conventions.md`。保留拆分的理由：受众和变更频率不同（目录/数据流 vs 视觉/令牌/对比度），且 `styling` 将来会被设计侧单独修改。代价是两份文件都要各写一遍"这是前端"的上下文，接受。

若后续规则总量的上下文占用成为问题，合并是第一个应当考虑的削减——这一点写进本 change 的 `tasks.md` 收尾项，而不是记在对话里。

### D4：冲突裁决顺序：spec > ADR > rule，且规则不复述流程

规则头部统一声明：

```
真源：openspec/specs/<capability>/spec.md、ADR-xxxx。本文件与 spec 冲突以 spec 为准，并提 change 修正本文件。
流程问题以 AGENTS.md 为准，本文件不复述流程。
```

最后一句是规避一个平台级歧义：Qoder 文档称 AGENTS.md 与 rules 冲突时 **rules 优先**，而仓库约定 AGENTS.md 是唯一入口。**用设计避免冲突**比事后裁决便宜——规则只写"代码怎么写"，不写"什么时候做什么"，两者职责不重叠自然不冲突。

例外通道：本次 change 的 `design.md` 可以显式豁免某条规则，但必须在 `tasks.md` 记录豁免理由。没有豁免通道的硬规则会被整体绕过。

导航：`AGENTS.md` 是唯一入口，5 份规则必须出现在它的目录地图里并标出触发方式。只靠注入不够——注入让 Agent 读得到正文，但看目录地图的人（和写文档的 Agent）不知道它们存在。分工是：`AGENTS.md` 负责“有这些规则、何时读”，`openspec/config.yaml` 负责“apply 阶段真的去读”，规则文件负责“读到什么”。

### D5：后端包结构定为 layer-first，状态"暂定"

```
com.learn.app
├── common/  config/  controller/          [已有]
├── service/   业务逻辑 + 事务边界          [新增，本裁定]
├── repository/  持久化接口                [新增，随数据层]
├── entity/    JPA 实体，全部继承 BaseEntity [新增，随数据层]
├── dto/      请求/响应 record              [新增]
└── auth/     [冻结] 历史结构，不新增
```

- 否决 **feature-first**：用户本轮明确选择先集中放 `service`，不再复议；只记录代价——`auth/` 冻结后，"业务逻辑放哪"出现 **3 个归属地**（`auth/service`、`service/`、`controller/`），必须靠规则里的"`auth.*` 是豁免区，不再新增"来约束。
- 否决 **立即把 `auth/` 搬到 layer-first**：26 个文件 + 全部测试 import，与本 change 的主题（写规则）不成比例，列入 Out of Scope。
- "暂定"必须落成可逆结构：ADR-0009 的 `status` 写暂定，并给出**重新评估触发条件**——`service/` 单包文件数超过 20，或出现第三个业务域。规则文件头部同步标注"包结构为暂定，见 ADR-0009"，让下一个 Agent 知道这里可以改。

### D6：每条红线标注 `[门禁]` 或 `[自觉]`

规则没有校验器，三个月后必然有违规不会被发现。标注的作用是把"哪些其实是愿望"暴露出来：

- `[门禁]`：已有测试/快照会红。例：ID 字符串化 → `ApiContractSnapshotTest`；参数错误形状 → `GlobalExceptionHandlerTest`；后端地址字面量 → `BACKEND_URL` 单点。
- `[自觉]`：无机器校验。例：新模块放哪个包、何时才加 `'use client'`。
- 后续把 `[自觉]` 下沉为测试（如"新实体必须继承 BaseEntity"可以写成包扫描测试），规则就减少一条，直到只剩真正需要判断力的部分。

### D7：验证方式（因为规则是 Markdown，没有 RED 可写）

本 change 无运行时行为，TDD 的 RED 阶段不适用。替代验证：

1. `openspec validate --all --strict` 全绿（含 `skip_specs: true` 被正确识别）。
2. `node .harness/gates/check.mjs` 退出码 0（规则文件不得影响 format/lint/test）。
3. 交叉引用检查：`grep` 确认 `config.yaml` 提到的每个文件名都在 `.qoder/rules/` 中存在，且每份规则的头部都写了自己的真源。
4. 注入确认：最终 5 份均为 `always_on`，不再依赖 glob 匹配。本会话观察到 `always_on` 的三份在部分轮次被注入、部分轮次未重复注入（疑似按上下文去重），因此"常驻"是**高概率**而非**每轮必现**——这正是 `config.yaml` 的 apply guidance 仍然必要的原因。

## Risks / Trade-offs

- **`glob` 的匹配语义未在官方 IDE 文档公开**（只在 CLI 文档提到 `trigger: glob` 必须带有效 `glob`）→ 已按预案回落 `trigger: always_on`，内容零改动；副作用仅为每轮多约 94 行上下文。
- **规则与 spec 漂移** → 缓解：规则不复制正文；头部标真源；后续在归档流程里加一句"若改了 spec 的约束，同一 change 内更新对应规则"（本 change 不实现，只登记）。
- **规则膨胀** → 缓解：全仓规则上限 100,000 字符（平台限制），本 change 目标 ≤ 250 行；超预算时优先合并 `styling` 到 `frontend`。
- **"读过就忘"** → 缓解：`[门禁]` 标注 + D7 的交叉引用检查；可判定的尽量下沉为测试。
- **layer-first 三个归属地** → 缓解：`auth` 冻结 + ADR 触发条件；代价是短期内 Agent 需要读到"豁免区"那一行，否则会往 `auth/` 里加东西。

## Migration Plan

- 纯增量：新增 5 份规则 + 1 份 ADR，改 `config.yaml` 两行、`docs/decisions/README.md` 一行、`AGENTS.md` 三处（目录地图、硬性规则、参考）。
- 回滚：删除 5 份规则文件、还原 `config.yaml` 两行；ADR-0009 补"已被取代/作废"标注（不删历史）。
- 兼容性：不影响 `backend/`、`frontend/`、`.harness/config.json`、任何既有 spec；`workflow.md` 不动。

## Open Questions

- `dto/` 包何时真正启用：当前没有任何 DTO 需要迁移，且数据层尚未落地。可安全推迟到 `add-conversation-data-layer` 时一并确认，不影响本 change 的任务拆分。
- `glob` 是否真的生效仍未确认。若后续确认可用，把 `backend/frontend/styling` 三份的 frontmatter 改回 `trigger: glob` 即可收窄上下文（正文不动）；这是本 change 唯一待验证项。
