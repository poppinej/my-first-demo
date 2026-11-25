# ADR-0001：采用 Harness + OpenSpec + Superpowers 三层架构

- 状态：已采纳
- 日期：2026-11-24
- 决策者：项目初始化

## 背景

用 AI 编码代理开发时，常见失效模式有三类：

1. **意图漂移**：需求只存在于聊天记录，代码与「说好的东西」对不上，事后无法审计。
2. **过程失控**：代理跳过设计与测试，直接产出一大坨代码，评审成本高于自己写。
3. **完成标准模糊**：「做好了」只能靠人肉感觉，没有可执行的判定。

单靠提示词无法解决这三个问题，需要把协作中的约束固化到仓库里。

## 决策

采用三层分工，各层只负责一件事：

| 层 | 采用方案 | 负责 |
| --- | --- | --- |
| 意图层 | [OpenSpec](https://github.com/Fission-AI/OpenSpec) 2.1.1 | 能力真源（`specs/`）+ 变更流程（`changes/`） |
| 过程层 | [Superpowers](https://github.com/obra/superpowers)（vendored 到 `.qoder/skills/`） | 探索、写计划、TDD、子代理实施、评审、验证 |
| 门禁层 | 自建 `.harness/` | 单一配置的检查流水线、文档模板、完成定义 |

配套约束：

- `AGENTS.md` 是唯一入口，负责把三层串成五阶段工作流（探索 → 提案 → 计划 → 实施 → 验证归档）。
- `CLAUDE.md` 等工具入口只做指针，避免多份规则漂移。
- 技能采用 vendored 复制而非运行时拉取，保证离线可用与版本可复现；升级走 `.harness/scripts/sync-superpowers.ps1`。

## 备选方案与取舍

| 方案 | 优点 | 为什么未采纳 |
| --- | --- | --- |
| 只用 OpenSpec | 轻量，规格与变更管理完整 | 有「写什么」没有「怎么写」；实施质量仍依赖模型自觉 |
| 只用 Superpowers | 过程纪律强（TDD、计划、评审） | 规格不落盘，归档与能力真源缺失，无法审计历史决策 |
| GitHub Spec Kit | 流程完备、生态成熟 | 阶段门禁偏重、Markdown 体量大，与「fluid not rigid」的轻量目标冲突 |
| 只写一份 AGENTS.md | 零成本 | 规则会随上下文压缩而失效；没有客观门禁，无法阻止「假完成」 |

## 后果

**正面**

- 需求、计划、代码、验证之间可追溯：每个变更都能从 proposal 追到归档。
- 代理行为有硬约束：计划阶段不得改代码，实施阶段必须先有失败测试。
- 门禁命令集中在一处，换技术栈只改 `.harness/config.json`。
- 技能与规则随仓库分发，换工具、换机器行为一致。

**负面 / 需要承担的代价**

- 前期成本更高：小改动也要走 change 流程，简单任务会显得繁琐。
- 双份过程文档：`docs/design|plans` 与 `openspec/changes/<id>` 需要人工保持同步。
- Qoder 没有 Superpowers 的 SessionStart 钩子，自动触发依赖 `AGENTS.md` 的启动协议；代理若跳过入口文件，纪律会退化。
- vendored 技能需要手动跟进上游更新。

**触发重新评估的条件**

- 小改动流程开销明显大于收益，且团队已稳定遵守规格纪律 → 考虑为 tiny change 设轻量通道。
- OpenSpec 或 Superpowers 出现破坏性变更，或项目改用完全不支持 skills 的工具链。
- 单仓库变更规模上升到跨仓协作 → 评估 OpenSpec Stores。

## 关联

- 入口契约：`AGENTS.md`
- 门禁说明：`.harness/README.md`
- 技能来源：`.qoder/skills/README.md`
