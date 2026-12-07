# Proposal

## Why

后端记录类（record DTO）改字段名或改可空性时，前端的类型是照着后端手抄的，编译器不会报错；页面上表现为某个字段突然渲染为空，而错误现场在浏览器里、根因在另一个子仓库。当前 12 个端点已经产生 8 处手写形状（`lib/api.ts` 5 处、`lib/session.ts` 1 处、两个 form 组件的 `AuthEnvelope` 2 处，同一信封被声明 4 次），`SessionUser` 还要靠 `readUser()` 逐字段 `typeof` 兜底。

现在做的理由：端点数量还在个位数，一次性建立「后端出契约 → 前端派生类型 → 漂移即失败」的链路成本最低。推迟的代价是每加一个模块就多一份手抄形状，且漂移只能等到有人恰好在浏览器里看见空值才被发现。历史两次提案（`add-spring-vue-scaffold`、`add-auth-session`）把接口文档列为 Out of Scope，但没有记录论证与触发条件，导致这个问题反复被重新提出。

## What Changes

- 后端引入 `springdoc-openapi-starter-webmvc-api`（只产出契约 JSON，**不引入 swagger-ui**），并新增契约快照测试：`mvn test` 内用 MockMvc 取 `/v3/api-docs`，与已提交的快照比对，不一致即失败；以 `-DapiDoc.write=true` 执行时改为重写快照。
- 提交契约快照到顶层 `docs/api/openapi.json`，作为前后端共享的机器可读契约（同时兼作人可读的接口清单）。
- 前端新增 devDependency `openapi-typescript`，从该快照派生 `frontend/lib/api-schema.d.ts` 并提交；新增 `npm run api:types`。
- 前端 API 层改为派生类型的别名层（`export type OpsCard = Payload<'OpsCardDTO'>`，`Payload` 在别名层复原必填语义），删除重复手写的后端形状；运行期收窄逻辑（如 `readUser()`）保留。
- **BREAKING**（对后端开发者）`AuthController` 中 login / refresh / me 的返回类型由 `ApiResponse<Object>` 改为具体类型，否则契约里 `data` 退化为空 schema，派生类型失去意义。
- `.harness/config.json` 新增 `api-contract` 门禁阶段：校验「快照落后于实现」与「派生物落后于快照」两种情况都会失败。
- 新增 ADR 记录「OpenAPI 只描述形状、OpenSpec spec 仍是行为真源」的分工。

### Out of Scope

- **不引入 swagger-ui**：目标是派生类型，不是可视化调试页；UI 会额外引入静态资源与一个对外可访问的端点。
- **不引入 openapi-generator / openapi-fetch**：项目已有手写 fetch 封装（统一信封解包、`ApiError` 归一化、超时、`no-store`），生成 client 会与之冲突并引入运行时依赖。
- **不做运行时响应校验**（zod 等）：本次把字段改名拦在编译期；运行时校验要逐响应写 schema，属另一主题。
- **不给后端仓库配 CI 或 pre-push**：门禁仍在顶层由人执行，见 design 的已知缺口。
- **不把 `/api/dev/mailbox` 与 `/error` 纳入契约**：前者是开发期设施，后者是容器兜底出口。
- **不改前端 mock 层**（`lib/auth-mock.ts` 的 `MockEnvelope`）：那是前端 route handler 自己的契约，不描述后端。
- **不描述 `Set-Cookie` 响应头**：cookie 的签发与清除口径已由 `auth-api`、`account-session` 规格约束，契约只描述 JSON 形状。

## Capabilities

### New Capabilities

- `api-contract`: 机器可读契约的产出、快照提交、前端类型派生与漂移拦截，以及「契约只描述形状、不裁决行为」的边界。

### Modified Capabilities

- `quality-gates`: 门禁新增契约漂移阶段，使「后端改了字段但契约或派生物未同步」成为可阻断的失败。

## Impact

- 后端（submodule）：`pom.xml` 新增 springdoc 依赖；新增契约相关配置类与快照测试；`AuthController` 三个方法的返回类型改动（连带 `AuthControllerLoginTest`、`AuthControllerRefreshTest`、`AuthControllerMeTest` 等断言）。
- 前端（submodule）：`package.json` 新增 `openapi-typescript` 与 `api:types` 脚本（并显式声明必需 peer `vite`、`@testing-library/dom`，新增 `.npmrc`）；新增 `lib/api-schema.d.ts`（提交）、`scripts/check-api-types.mjs`；改造 `lib/api.ts`、`lib/http.ts`、`lib/session.ts`、`lib/auth-form.ts`、`components/auth/credential-form.tsx`、`components/auth/verify-form.tsx` 的类型来源；`eslint.config.mjs` 与 `.prettierignore` 忽略生成物。
- 顶层：`docs/api/openapi.json`（新增，提交）、`.harness/config.json`（新增阶段）、`docs/decisions/` 新增 ADR、`AGENTS.md` 常用命令补一条生成命令。
- 运行时：`/v3/api-docs` 成为可用端点；契约与派生物的生成不占用 8081 端口（MockMvc 在测试上下文内完成）。
