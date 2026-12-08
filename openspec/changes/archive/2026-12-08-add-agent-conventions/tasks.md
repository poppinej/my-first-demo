# Tasks

## 1. 包结构裁定成文

- [x] 1.1 新增 `docs/decisions/0009-layer-first-packages.md`，状态写「暂定」，含「重新评估触发条件」一节；验证：文件存在，且 `Select-String -Pattern "暂定|重新评估"` 两处均有命中
- [x] 1.2 在 `docs/decisions/README.md` 索引表登记 0009；验证：README 出现 0009 一行，相对链接指向 1.1 的文件

## 2. 后端与数据规则

- [x] 2.1 新增 `.qoder/rules/backend-conventions.md`（最终 `trigger: always_on`，原定 glob，见 5.3）；验证：头部声明真源、含「开工前 / 红线 / 提交前」三段，每条红线都带 `[门禁]` 或 `[自觉]`
- [x] 2.2 新增 `.qoder/rules/database-conventions.md`（`trigger: always_on`）；验证：只写指针与红线，不复制 `database-convention` 的字段表，行数 ≤ 35
- [x] 2.3 新增 `.qoder/rules/api-conventions.md`（`trigger: always_on`）；验证：覆盖统一响应体、`data.fields`、错误码段位、ID 字符串化四项，行数 ≤ 35

## 3. 前端与样式规则

- [x] 3.1 新增 `.qoder/rules/frontend-conventions.md`（最终 `trigger: always_on`，原定 glob，见 5.3）；验证：覆盖 server/client 边界、取数单入口、类型派生、目录归属、测试位置
- [x] 3.2 新增 `.qoder/rules/styling-conventions.md`（最终 `trigger: always_on`，原定 glob，见 5.3）；验证：覆盖令牌优先、`cn()`、响应式断点、可访问性、`next/image`

## 4. 工作流接入

- [x] 4.1 在 `openspec/config.yaml` 的 `operations.apply.guidance` 追加 2 条（实施前读对应端规则；与 design 冲突时以 design 为准并记录豁免）；验证：`openspec list --json` 仍能正常解析该文件
- [x] 4.2 交叉引用检查：`config.yaml` 里提到的每个规则文件名都真实存在于 `.qoder/rules/`；验证：`Select-String -Path openspec/config.yaml -Pattern "conventions.md"` 的文件名逐个 `Test-Path` 为 True
- [x] 4.3 确认 `.qoder/rules/workflow.md` 未被修改；验证：`git status --short .qoder/rules` 不出现 `workflow.md`
- [x] 4.4 `AGENTS.md` 补导航：目录地图展开 5 份规则与触发方式，「硬性规则」增加“实施前读对应端约定”，第 10 节登记 ADR-0009；验证：`Select-String -Path AGENTS.md -Pattern "backend-conventions|frontend-conventions"` 命中，且五阶段表格与第 1/2 节其余条文未变

## 5. 收尾验证

- [x] 5.1 `openspec validate --all --strict` 全绿（含本 change 因 `skip_specs: true` 被正确跳过 specs）；验证：命令退出码 0 且 failed 为 0
- [x] 5.2 `node .harness/gates/check.mjs` 退出码 0（本机 `JAVA_HOME` 默认指向 JDK 1.8，首次运行在 format 阶段失败：spotless 需要 55.0 字节码；临时改为 `D:\coder\jdk\graalvm17` 后 10/10 通过）；验证：门禁输出无失败阶段
- [x] 5.3 触发方式回退：`glob` 的匹配语义官方未公开、无法在会话内自证生效，按 design 预案把 `backend` / `frontend` / `styling` 三份改为 `trigger: always_on`（正文零改动）；验证：`Select-String -Path .qoder/rules/*.md -Pattern "trigger: always_on"` 命中 5 份，`glob:` 键已全部移除

## Workflow follow-up

- 归档本 change（`openspec archive add-agent-conventions`）后复查 `validate --all --strict`。
- `glob` 一旦被确认可用，把 `backend/frontend/styling` 三份改回 `trigger: glob`，可省每轮约 94 行上下文（只改 frontmatter，正文不动）；未确认前保持 `always_on`。
- 若今后要把某条 `[自觉]` 红线下沉为机器校验，需新增门禁阶段，并同步 `.harness/gates/check.mjs` 的 `ORDER` 数组（否则会被静默忽略），另立 change。
- 本 change 未实现 `BaseEntity`；数据层落地时在 `add-conversation-data-layer` 中一并确定 `entity/`、`repository/`、`dto/` 的实际启用时机。
