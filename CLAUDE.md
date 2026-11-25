# CLAUDE.md

本文件为 Claude Code 等工具的入口占位。协作规则只有一个真源：

**请完整阅读 [AGENTS.md](./AGENTS.md)，并遵循其中的会话启动协议、五阶段工作流与完成定义。**

要点速览（详细内容以 AGENTS.md 为准）：

1. 会话开始先读 `.qoder/skills/using-superpowers/SKILL.md`，再检查技能。
2. 先规格（`openspec/changes/<id>/`）后代码；计划阶段不改代码。
3. 实施遵循 TDD：RED → GREEN → REFACTOR。
4. 提交前运行 `node .harness/gates/check.mjs` 与 `openspec validate --all --strict`。
5. 完成时必须归档变更并更新 `openspec/specs/`。
