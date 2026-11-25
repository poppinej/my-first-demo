# .qoder/skills — 技能库

技能是「怎么做」的可执行知识。代理在任务开始前检查是否有匹配技能，命中则按技能执行。

## 来源

| 技能 | 来源 | 维护方式 |
| --- | --- | --- |
| `openspec-explore`、`openspec-propose`、`openspec-apply-change`、`openspec-update-change`、`openspec-sync-specs`、`openspec-archive-change` | [OpenSpec](https://github.com/Fission-AI/OpenSpec) 2.1.1，由 `openspec init` 生成 | `openspec update` 刷新，不要手改 |
| `brainstorming`、`writing-plans`、`executing-plans`、`subagent-driven-development`、`test-driven-development`、`systematic-debugging`、`requesting-code-review`、`receiving-code-review`、`verification-before-completion`、`using-git-worktrees`、`finishing-a-development-branch`、`dispatching-parallel-agents`、`using-superpowers`、`writing-skills`、`diagnosing-superpowers` | [Superpowers](https://github.com/obra/superpowers)，vendored 复制 | `.harness/scripts/sync-superpowers.ps1` 升级 |

## 入口技能

`using-superpowers` 是调度器：它规定「任何响应或动作之前先检查技能」。Qoder 没有 SessionStart 钩子自动注入它，因此 `AGENTS.md` 第 0 节强制每次会话先读。

## 常用组合

| 场景 | 技能序列 |
| --- | --- |
| 不确定要做什么 | `openspec-explore` → `brainstorming` |
| 需求清晰 | `openspec-propose` → `writing-plans` → `openspec-apply-change` |
| 实现中 | `test-driven-development`（每个任务） |
| 踩坑 / 测试反复失败 | `systematic-debugging` |
| 任务完成 | `verification-before-completion` → `requesting-code-review` → `openspec-archive-change` |
| 大型变更 | `subagent-driven-development` + `dispatching-parallel-agents` |
| 收尾分支 | `finishing-a-development-branch` |

## 适配说明

- `subagent-driven-development`、`dispatching-parallel-agents` 依赖子代理（Task）能力；工具不支持时退化为 `executing-plans`。
- `using-git-worktrees` 需要 Git worktree 支持；单分支小项目可跳过。
- `using-superpowers` 的 `references/` 目录按 harness 区分（Claude Code、Codex 等）；接入新工具时补充对应说明。

## 新增技能

使用 `writing-skills` 技能的方法创建 `.qoder/skills/<name>/SKILL.md`：

```yaml
---
name: <kebab-case>
description: <何时使用，写清触发条件>
---
```

技能是行为代码，修改后应观察真实会话效果，不要只做措辞润色。
