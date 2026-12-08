# AGENTS.md — AI Coding 协作契约

本文件是项目中所有 AI 编码代理的唯一入口。Qoder、Claude Code、Codex、Cursor、Gemini CLI 等工具在开始任何工作前，先读本文件。

**优先级**：用户当前指令 > 本文件 > 技能（skills）> 代理默认行为。

---

## 0. 会话启动协议（每次会话必做）

1. 读取 `.qoder/skills/using-superpowers/SKILL.md`，并按其「技能调度规则」工作：任何任务开始前先检查是否有匹配的技能。
2. 读取 `openspec/config.yaml` 的 `context` 与 `rules`，它们约束本次产出的所有规格与计划。
3. 运行 `git submodule status` 确认 `frontend/`、`backend/` 已初始化；出现 `-` 前缀时先执行 `git submodule update --init`。
4. 用三行说明你的理解，再开始动手：

   ```
   问题：<要解决什么>
   变更：<对应的 openspec/changes/<id>，或 proposal 名称>
   技能：<将使用哪些技能，例如 brainstorming → writing-plans → test-driven-development>
   ```

未完成上述四步就写代码，视为违规。

---

## 1. 三层架构

| 层 | 载体 | 职责 | 真源 |
| --- | --- | --- | --- |
| **意图层（Spec）** | `openspec/` | 系统应当具备什么能力、本次要改变什么 | `openspec/specs/` |
| **过程层（Skills）** | `.qoder/skills/` | 如何思考、如何计划、如何实现与验证 | 各 `SKILL.md` |
| **门禁层（Harness Gates）** | `.harness/` | 客观判定「做完了没有」，阻断不合格产出 | `.harness/config.json` |

代码（`backend/` 与 `frontend/` 两个子仓库）是这三层的产物，不是起点。

---

## 2. 五阶段工作流

| 阶段 | 触发方式 | 主要技能 | 产物 | 退出条件 |
| --- | --- | --- | --- | --- |
| **1. 探索** | `/openspec-explore` | `openspec-explore`、`brainstorming` | `docs/design/<change-id>.md` | 用户确认方向与范围 |
| **2. 提案** | `/openspec-propose <name>` | `openspec-propose` | `openspec/changes/<id>/` 下 `proposal.md`、`specs/`、`design.md`、`tasks.md` | `openspec status` 全部 ready |
| **3. 计划** | 设计已批准 | `writing-plans` | `docs/plans/<change-id>.md` | 每个任务 2–5 分钟、含文件路径与验证方式 |
| **4. 实施** | `/openspec-apply-change` | `test-driven-development`、`subagent-driven-development`、`systematic-debugging` | `backend/` / `frontend/` 代码与测试（在子仓库提交），`tasks.md` 勾选 | 每个任务走完 RED→GREEN→REFACTOR |
| **5. 验证归档** | 全部任务完成 | `verification-before-completion`、`requesting-code-review`、`openspec-archive-change` | 评审记录、归档变更 | 门禁通过 + 无 Critical 问题 + `tasks.md` 全勾选 |

**硬性规则**

- 阶段 2 只做计划，不改代码（OpenSpec 的 planning boundary）；实施必须在用户再次确认后开始。
- 阶段 4 必须先写失败测试，再写最小实现；「先写代码后补测试」等于返工。
- 阶段 4 实施前先读对应端约定：改 `backend/` 读 `.qoder/rules/backend-conventions.md`，改 `frontend/` 读 `frontend-conventions.md`（涉及样式再加 `styling-conventions.md`）；`database-conventions.md` 与 `api-conventions.md` 常驻。约定与本次 `design.md` 冲突时以 design 为准，并在 `tasks.md` 记录豁免理由。
- 规格与代码冲突时，先改规格（走 change），再改代码。
- 任何阶段都可以回退：发现设计不成立，回到阶段 1，而不是在代码里硬补。
- **测试资产例外**：仅新增或修改测试资产（含 E2E 用例、测试辅助代码与测试配置），且不改变产品可观察行为时，不需要 change；新模块的测试随该模块自身 change 的 `tasks.md` 走。下列情形仍需 change：改变验收标准（新增或修改断言口径）、把测试接入门禁或 CI、新模块行为本身尚无规格。

---

## 3. 目录地图

```
my-first-project/
├── AGENTS.md                # 本文件：协作契约（唯一入口）
├── CLAUDE.md                # 其他工具的入口，指向本文件
├── README.md                # 给人看的项目说明
├── openspec/                # 意图层
│   ├── config.yaml          # 项目上下文、语言、逐产物规则
│   ├── specs/               # 系统当前能力的真源（按 capability 分目录）
│   └── changes/             # 进行中的变更；archive/ 为已归档变更
├── .qoder/skills/           # 过程层：OpenSpec 6 个技能 + Superpowers 15 个技能
├── .qoder/rules/            # 规则层：流程提醒 + 按端约定（真源仍是 openspec/specs 与 ADR）
│   ├── workflow.md          # always_on   会话启动、TDD、收尾的常驻提醒
│   ├── backend-conventions.md   # always_on   后端分层、DTO、异常、时间源、提交前检查
│   ├── frontend-conventions.md  # always_on   目录归属、server/client 边界、取数单入口、类型派生
│   ├── styling-conventions.md   # always_on   设计令牌、cn()、响应式、可访问性
│   ├── database-conventions.md  # always_on   继承 BaseEntity、公共字段与命名红线
│   └── api-conventions.md       # always_on   统一响应体、错误码段位、ID 字符串化
├── .harness/                # 门禁层
│   ├── config.json          # 门禁命令配置
│   ├── gates/check.mjs      # 统一门禁执行器
│   ├── templates/           # 设计 / 计划 / ADR / 评审模板
│   └── scripts/             # 维护脚本
├── docs/                    # 人可读的过程文档
│   ├── product/             # 愿景、术语表、约束
│   ├── design/              # 探索阶段产出的设计文档
│   ├── plans/               # 计划阶段产出的实施计划
│   └── decisions/           # 架构决策记录（ADR）
├── .gitmodules              # 子仓库声明：frontend / backend（含 url 与 branch）
├── frontend/                # submodule：Next.js（App Router）+ React + TypeScript（远程 my-first-demo-front）
├── backend/                 # submodule：JDK 17 + Spring Boot 3.4.4 + Maven（远程 my-first-demo-back）
└── src/                     # 目录说明，不存放代码
```

### 子仓库（git submodule）

顶层仓库只保留治理文件，代码分别位于两个独立仓库，以 submodule 指针引用：

| 目录 | 远程仓库 | 技术栈 | 分支 |
| --- | --- | --- | --- |
| `frontend/` | `https://github.com/poppinej/my-first-demo-front.git` | Next.js（App Router）+ React + TypeScript（strict）+ Tailwind CSS，开发端口 5173 | `main` |
| `backend/` | `https://github.com/poppinej/my-first-demo-back.git` | JDK 17 + Spring Boot 3.4.4 + Maven，包根 `com.learn.app`，端口 8081 | `main` |

- **首次克隆**：`git clone --recurse-submodules <顶层仓库>`，或克隆后执行 `git submodule update --init --recursive`
- **顶层提交的是指针**：`git add frontend` 记录子仓库当前 commit SHA，不记录文件内容
- **代码改动先落在子仓库**：用 `git -C frontend ...` / `git -C backend ...` 提交并推送到各自 `main`，再回顶层提交指针
- **顶层不跟踪子仓库文件**：`git status` 里出现 `frontend` / `backend` 一行，表示子仓库有未提交改动或指针已变化
- **门禁路径不变**：仍用 `mvn -f backend/pom.xml` 与 `npm --prefix frontend`，`.harness/config.json` 不需要改

---

## 4. 常用命令

```powershell
# 规格相关
openspec list                            # 查看进行中的变更
openspec status --change <id>            # 变更的产物完成度
openspec validate --all --strict         # 校验所有规格与变更
openspec archive <id>                    # 归档变更并更新 specs

# 门禁（提交前必跑）
node .harness/gates/check.mjs            # 完整门禁
node .harness/gates/check.mjs --fast     # 跳过较慢的检查

# 接口契约（后端形状变了就跑这两条）
node .harness/scripts/sync-api-contract.mjs   # 重写契约快照 docs/api/openapi.json
npm --prefix frontend run api:types           # 重新生成前端派生类型

# 技能维护
openspec update                          # 刷新 OpenSpec 技能

# 子仓库（AIWorkSpace 结构）
git submodule update --init --recursive  # 首次克隆后初始化，或按需拉取
git submodule status                     # 查看指针与是否落后（- 前缀 = 未初始化）
git -C frontend status                   # 在子仓库内操作；backend 同理
git submodule update --remote frontend   # 拉取子仓库远端最新并改指针（谨慎）
```

---

## 5. 完成定义（DoD）

一个变更只有同时满足以下全部条件才算完成：

- [ ] `openspec validate --all --strict` 通过
- [ ] `node .harness/gates/check.mjs` 退出码为 0
- [ ] 新增/修改的行为有对应测试，且测试在实现之前失败过（保留 RED 证据）
- [ ] `tasks.md` 全部勾选，无「稍后处理」项
- [ ] 代码评审无 Critical / High 级问题
- [ ] `docs/` 中相关设计或计划已同步更新
- [ ] 代码变更已在对应子仓库（`frontend/` 或 `backend/`）提交并推送到 `main`
- [ ] 顶层子模块指针已更新并提交（`git add frontend backend`）
- [ ] 变更已归档到 `openspec/changes/archive/`

---

## 6. 门禁（Harness Gates）

- 门禁命令集中在 `.harness/config.json`，不要硬编码在文档或提示词里。
- 技术栈确定后，把 lint / typecheck / test 命令填进配置，并删掉 `"skip": true`。
- 常用预设：Node → `npm run lint` / `tsc --noEmit` / `npm test`；Python → `ruff check .` / `mypy .` / `pytest`。
- 门禁失败时，先读完整错误输出，再定位根因；**禁止**用 `--force`、跳过测试、注释断言的方式「通过」门禁。
- 连续两次修复同一处失败仍不通过，切换到 `systematic-debugging` 技能。

---

## 7. 约束与红线

**必须**

- 所有规格、计划、设计文档使用中文；OpenSpec 的 `SHALL` / `WHEN` / `THEN` 等结构词保留英文。
- 变更目录名使用 kebab-case（如 `add-user-auth`），一个变更只解决一个主题。
- 复用 `openspec/config.yaml` 中声明的技术栈与约定；引入新依赖前先说明理由。
- 提交前运行门禁；提交信息说明「为什么改」而非「改了什么」。
- 代码改动先在子仓库提交并推送，再回顶层提交子模块指针；不要把子仓库文件复制回顶层。
- 顶层提交只描述规格、文档、门禁与指针变化，不夹带业务代码。

**禁止**

- 未经用户确认直接进入实施阶段。
- 直接修改 `openspec/specs/` 绕过 change 流程（归档流程除外）。
- 删除或弱化既有测试来让流水线变绿。
- 在代码、文档、日志中写入密钥、令牌、个人凭据。
- 对用户数据执行不可逆操作（删除、覆盖、强制推送）而没有明确授权。

---

## 8. 上下文卫生

- 长会话中，每完成一个任务组，用 `openspec status` 重新对齐「当前在做什么」。
- 实施前清理无关上下文；上下文被压缩后，重新读本文件与当前 change 的 `proposal.md`、`tasks.md`。
- 关键决策写入 `docs/decisions/`，不要只留在对话里。
- 失败与踩坑记录到对应 change 的 `design.md` 或 ADR，便于下一次复用。

---

## 9. 扩展方式

- **新增技能**：在 `.qoder/skills/<name>/SKILL.md` 创建，遵循 Superpowers 的 `writing-skills` 技能格式（frontmatter：`name`、`description`）。
- **新增门禁**：在 `.harness/config.json` 的 `gates` 里加命令；若新增的是一个**阶段名**，还必须同步登记 `.harness/gates/check.mjs` 的 `ORDER` 常量，否则该阶段只会被打印成「忽略未知门禁阶段」。
- **新增规格能力**：走 change 流程创建 `openspec/changes/<id>/specs/<capability>/spec.md`，归档时自动合并进 `openspec/specs/`。
- **更换工具**：技能目录可整体复制到目标工具的约定路径（如 `.claude/skills/`、`.agents/skills/`）；本文件保持工具无关。

---

## 10. 参考

- OpenSpec：<https://github.com/Fission-AI/OpenSpec>
- Superpowers：<https://github.com/obra/superpowers>
- 本项目初始化决策：`docs/decisions/0001-adopt-harness-openspec-superpowers.md`
- AIWorkSpace 改造决策：`docs/decisions/0002-adopt-aiworkspace-submodules.md`
- 后端包结构约定：`docs/decisions/0009-layer-first-packages.md`（状态暂定，含重新评估条件）
- git submodule：<https://git-scm.com/book/zh/v2/Git-工具-子模块>
