---
trigger: always_on
---

# AI Coding 常驻规则

规则真源是仓库根目录 `AGENTS.md`。本文件只做高频提醒，冲突时以 `AGENTS.md` 为准。

## 每次会话

1. 先读 `.qoder/skills/using-superpowers/SKILL.md`，再判断要用哪些技能。
2. 没有 `openspec/changes/<id>/` 的规格与任务，不写实现代码。
3. 提案阶段只产出规划文档，不改 `src/`。

## 实施

- 先写失败测试（RED），再写最小实现（GREEN），最后重构。
- 规格与代码不一致时，先改规格。
- 一次只推进一个任务，完成即勾选 `tasks.md`。

## 收尾

- 运行 `node .harness/gates/check.mjs` 与 `openspec validate --all --strict`。
- 有阻塞级评审问题时不得归档。
- 决策写入 `docs/decisions/`，不要只留在对话里。

## 禁止

- 跳过或弱化测试来让门禁变绿。
- 未经确认直接实施、擅自扩大范围。
- 写入任何密钥或凭据。
