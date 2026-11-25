# ADR-0002：升级为 AIWorkSpace，前端与后端拆为 git submodule

- 状态：已采纳
- 日期：2026-11-25
- 决策者：项目维护者 + AI 编码代理

## 背景

改造前，规格、文档、门禁、技能与业务代码全部混在同一个仓库，带来三个具体问题：

1. **历史混杂**：一次提交里可能同时包含产品行为变更与流程约束调整，评审时难以分辨「这条改动改变了什么契约」。
2. **节奏不同**：前端与后端技术栈、依赖、发布节奏完全不同，却共用一条分支与一套提交历史。
3. **无法复用**：前后端代码无法整体搬到其他项目，脚手架模板的价值被限制在单一仓库内。

同时，改造前仓库处于**零提交**状态，`frontend/`、`backend/` 只是普通目录，既没有独立 `.git`，也没有远程地址——这意味着拆分的代价处于最低点，越晚做成本越高。

## 决策

采用 AIWorkSpace 结构：**顶层仓库只保留治理文件，代码分别位于两个独立仓库，以 git submodule 指针引用**。

顶层保留：`AGENTS.md`、`CLAUDE.md`、`README.md`、`openspec/`、`docs/`、`.harness/`、`.qoder/`、`.agents/`、`src/README.md`、`.gitignore`、`.gitmodules`。

具体做法：

- `frontend/` → `https://github.com/poppinej/my-first-demo-front.git`，分支 `main`
- `backend/` → `https://github.com/poppinej/my-first-demo-back.git`，分支 `main`
- `.gitmodules` 记录 `path` / `url` / `branch`，顶层索引中两者为 gitlink（模式 `160000`）
- 子仓库各自维护 `.gitignore`，依赖（`node_modules/`）与构建产物（`dist/`、`target/`）不进入版本库
- 门禁命令继续使用 `mvn -f backend/pom.xml` 与 `npm --prefix frontend`，子仓库路径不变，`.harness/config.json` 无需修改
- 提交顺序固定为：**子仓库提交并推送 → 顶层 `git add frontend backend` 更新指针 → 顶层提交治理文件**
- 改造前的完整状态保存在顶层提交 `34d2c74`，可一次性回退

## 备选方案与取舍

| 方案 | 优点 | 代价 | 为什么未采纳 |
| --- | --- | --- | --- |
| 保持 monorepo | 一次 clone、原子提交、整体回滚 | 治理与代码历史混杂，无法单独复用前后端 | 与「脚手架模板可复用」的目标冲突 |
| git subtree | 克隆无额外步骤，内容在同一历史里 | 每次同步都产生合并提交，顶层无法一眼看出当前指向哪个版本 | 指针语义不明确，回退与审计更困难 |
| 各自独立、不要顶层 | 解耦最彻底 | 丢失规格、门禁、技能的单一入口 | 违反「AGENTS.md 是唯一入口」的三层架构 |
| submodule（本决策） | 指针明确、可独立演进、顶层仍保留治理 | 克隆需 `--recurse-submodules`，跨仓提交需遵守顺序 | — |

## 后果

**正面**

- 代码与治理分离，顶层历史只描述规格、文档、门禁与指针，评审成本下降
- 前后端可独立复用、独立配置权限与流水线
- 顶层仍是唯一入口：OpenSpec 规格、门禁与技能无需在子仓库重复

**负面 / 需要承担的代价**

- 克隆多一步（`git clone --recurse-submodules`），漏掉会导致 `frontend/`、`backend/` 为空目录
- 一次逻辑改动需要跨仓提交；顺序错误会让顶层指向子仓库尚未推送的 commit，其他人拉取时失败
- 子仓库需要各自的 CI 与门禁配置，顶层门禁只覆盖「当前检出的指针」
- Windows 下 IDE / 资源管理器持有 `frontend/` 句柄会导致目录无法整体移动；本次改造即遇到该问题，最终采用「就地登记为 submodule + `git submodule absorbgitdirs` 规范化」

**触发重新评估的条件**

- 团队需要跨端原子提交（则考虑 monorepo 或 subtree）
- 子仓库数量超过 5 个或互相依赖变复杂（引入 workspace 工具统一编排）
- 需要独立的部署与发布流水线

## 关联

- 规则：`AGENTS.md`（「子仓库（git submodule）」章节、DoD、约束与红线）
- 文档：`README.md`（快速开始与目录结构）、`src/README.md`、`openspec/config.yaml` → `context`
- 回退基线：顶层提交 `34d2c74`（改造前全量状态）
