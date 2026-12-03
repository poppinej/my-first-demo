---
trigger: always_on
---

# AI Coding 常驻规则

规则真源是仓库根目录 `AGENTS.md`。本文件只做高频提醒，冲突时以 `AGENTS.md` 为准。

## 每次会话

1. 先读 `.qoder/skills/using-superpowers/SKILL.md`，再判断要用哪些技能。
2. 没有 `openspec/changes/<id>/` 的规格与任务，不写实现代码。例外：仅新增或修改测试资产（含 E2E 用例、测试辅助代码与测试配置），且不改变产品可观察行为时，不需要 change。新模块的测试随该模块自身 change 的 tasks 走。
3. 提案阶段只产出规划文档，不改 `src/`。

## 实施

- 先写失败测试（RED），再写最小实现（GREEN），最后重构。
- 规格与代码不一致时，先改规格。
- 一次只推进一个任务，完成即勾选 `tasks.md`。
- 下列情形仍需走 change：改变验收标准（新增或修改断言口径）、把测试接入门禁或 CI、新模块行为本身尚无规格。

## 收尾

- 运行 `node .harness/gates/check.mjs` 与 `openspec validate --all --strict`。
- 有阻塞级评审问题时不得归档。
- 决策写入 `docs/decisions/`，不要只留在对话里。

## 禁止

- 跳过或弱化测试来让门禁变绿。
- 未经确认直接实施、擅自扩大范围。
- 写入任何密钥或凭据。
