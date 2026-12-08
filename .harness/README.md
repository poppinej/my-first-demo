# .harness — 外层支架（Harness）

Harness 解决的是「AI 说得对，但做不做得成」的问题：把协作中真正起作用的东西固化下来，让代理的行为**可约束、可验证、可复现**。

## 组成

| 路径 | 作用 |
| --- | --- |
| `config.json` | 门禁清单。所有检查命令的唯一配置处，改这里不改代码 |
| `gates/check.mjs` | 门禁执行器：按阶段顺序执行，汇总耗时与结果，失败即退出非 0 |
| `gates/check.ps1` | Windows 包装脚本，等价于 `node .harness/gates/check.mjs` |
| `templates/` | 设计、计划、ADR、评审的统一结构，避免每次从零发挥 |
| `scripts/` | 维护脚本（如从上游同步技能） |

## 设计原则

1. **单一配置**：命令只写在 `config.json`，文档与提示词只引用，不复制。
2. **快速失败**：默认遇到失败停止后续阶段；排查全貌时加 `--keep-going`。
3. **禁止绕过**：修根因，不修流水线。跳过测试、注释断言、`--force` 都属于违规。
4. **可演进**：技术栈变化时改配置即可；门禁阶段固定为
   `openspec → format → lint → typecheck → test → e2e`。

## 常用命令

```powershell
node .harness/gates/check.mjs                # 全部
node .harness/gates/check.mjs --fast         # 跳过 test / e2e
node .harness/gates/check.mjs --only lint    # 单阶段
node .harness/gates/check.mjs --keep-going   # 收集全部问题
.\harness\gates\check.ps1                    # PowerShell 包装
```

## 环境前提

门禁不替项目准备环境，下列条件不满足时对应阶段会直接失败：

| 前提 | 用途 | 不满足时的表现 |
| --- | --- | --- |
| JDK 17 | `mvn` 构建与测试（`maven-enforcer` 校验） | `Detected JDK version ... is not in the allowed range [17,)` |
| 本地 MySQL 8 运行中 | 后端启动与集成测试 | Connector/J 报连接失败 |
| 已建库 `wanderchina`、`wanderchina_test` | 开发库与测试库（`utf8mb4` / `utf8mb4_0900_ai_ci`） | `Unknown database 'wanderchina'` |
| 环境变量 `DB_USERNAME`、`DB_PASSWORD` | 数据库凭据只从环境读，仓库内无真实凭据 | `Could not resolve placeholder 'DB_PASSWORD'` |

建库语句（一次性）：

```sql
CREATE DATABASE wanderchina CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE DATABASE wanderchina_test CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
```

## 接入新项目时的三步

1. 把真实命令写入 `config.json` 的 `gates`（参考 `presets.node` / `presets.python`）。
2. 运行 `node .harness/gates/check.mjs`，确认基线为绿。
3. 把门禁命令写进 CI（如 `.github/workflows/ci.yml`），保持本地与远端一致。

## 门禁与工作流的关系

门禁不替代评审，只回答「机器能判断的部分过没过」。`AGENTS.md` 第 5 节的完成定义（DoD）同时要求测试证据、评审结论与规格归档。
