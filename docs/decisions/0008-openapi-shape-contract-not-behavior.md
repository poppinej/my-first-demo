# ADR-0008：OpenAPI 契约只描述形状，行为仍由 OpenSpec 裁决

- 状态：已采纳
- 日期：2026-12-07
- 决策者：项目维护者

## 背景

前端此前手抄后端 DTO：`lib/api.ts`、`lib/session.ts`、认证表单组件各自声明一份「后端的形状」。后端把 `nickname` 改名后，前端不会报错，只会在页面上渲染空值——错误发现得比写错更晚，且没有任何工具能拦住它。

仓库已有两层治理：`openspec/specs/` 裁决「系统应当具备什么行为」，`.harness/` 裁决「做完了没有」。OpenAPI 若被当成第三份真源，三份文档迟早互相矛盾；若完全不引入，形状漂移只能靠人眼。

## 决策

我们决定：引入 springdoc 生成 OpenAPI 文档，但**它只描述请求与响应的形状**；错误语义、状态码口径、凭证处理等行为仍由 `openspec/specs/` 裁决。两者冲突时判定为契约缺陷，按规格修正契约。

具体做法：

- 后端加 `springdoc-openapi-starter-webmvc-api`（不含 swagger-ui），由 `ApiContractSnapshotTest` 在 MockMvc 内取 `/v3/api-docs`，不启动服务、不占用 8081。
- 快照提交在顶层 `docs/api/openapi.json`，由 `node .harness/scripts/sync-api-contract.mjs` 写回；实现与快照不一致即门禁失败。
- 前端用 `openapi-typescript` 从快照派生 `frontend/lib/api-schema.d.ts` 并提交；业务侧只保留别名（`Payload<K> = Required<Schema<K>>`），不手写字段列表。
- 门禁新增 `api-contract` 阶段，串起「实现 vs 快照」与「快照 vs 派生物」两道比对；`check.mjs` 的 `ORDER` 同时登记该阶段（否则配置里的新阶段会被静默忽略）。
- 生成属性全可选：springdoc 无法从 `record` 推断必填，故别名层用 `Required` 复原必填语义，避免 UI 层到处补空值分支。

## 备选方案与取舍

| 方案 | 优点 | 代价 | 为什么未采纳 |
| --- | --- | --- | --- |
| 继续手抄 DTO | 零额外依赖 | 漂移只能靠人记得同步，正是本次要消灭的问题 | 不解决根因 |
| 契约即真源，行为也写进 OpenAPI | 单一文档 | 错误码语义、cookie 口径用 schema 表达不了，会退化成注释 | 与既有的 OpenSpec 能力规格重复且更弱 |
| `openapi-generator` / `openapi-fetch` 生成 client | 调用侧代码也免写 | 引入运行时依赖，与现有 `request<T>()`（信封解包、`ApiError` 归一化、超时）职责重叠 | 属于替换而非补充，收益不足以覆盖迁移成本 |
| 引入 swagger-ui 交互页面 | 可手动调试 | 额外静态资源与暴露面 | 本期只需要机器可读的 JSON |
| 快照放在前端子仓库（方案 Y） | 前端单仓库可自洽 | 需要由顶层跨仓库写入，多一次搬运环节，搬运漏掉就重新引入漂移 | 漂移防线必须落在门禁所在的顶层 |

## 后果

**正面**

- 后端字段改名后，前端在 `npm run typecheck` 阶段即失败并定位到具体文件与行（已在 change 验证：改 `email` 为 `mail` 时 `lib/session.ts` 直接报错）。
- 契约快照可被人直接阅读，成为对外接口清单；派生物可 diff、可回退。
- 契约与行为的分工写进规格，后续新增端点时不必再讨论「这条要不要写进 OpenAPI」。

**负面 / 需要承担的代价**

- 没有 CI 也没有 pre-push 钩子，门禁仍要靠人主动执行；漂移防线只在「有人跑门禁」时生效。
- 契约里「可空/可选」的信息在别名层被 `Required` 抹平；若后端真开始选择性下发字段，前端需要显式放宽别名。
- `frontend/` 单独克隆时执行 `api:types` 会因读不到 `../docs/api/openapi.json` 失败；这是已知限制，已写入 `frontend/README.md`。
- `openapi-typescript` 7.x 声明 `typescript@^5.x`，项目用 6.x，前端因此固定 `legacy-peer-deps=true`，新增依赖时要留意 peer 提示。

**触发重新评估的条件**

- 出现第二个消费方（移动端、第三方集成），需要契约版本化或兼容策略时
- 需要运行时校验（字段合法但为空也要拦住）时，届时考虑在 `request<T>()` 上叠加 schema 校验
- 后端 CI 落地，可把 `api-contract` 阶段搬进流水线，届时重新评估是否需要 pre-push 钩子

## 关联

- 规格：`openspec/specs/api-contract/spec.md`（归档后生成）
- 变更：`openspec/changes/add-openapi-contract/`
- 设计：`openspec/changes/add-openapi-contract/design.md`
- 快照：`docs/api/openapi.json`
