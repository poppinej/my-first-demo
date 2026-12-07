# Design

## Context

见 `proposal.md` 的 Why。这里只记录影响实现方式的现状约束。

- 后端 5 个 controller、12 个端点，DTO 全部是 `record`，`ApiResponse<T>` 是泛型信封；`AuthController` 的 login / refresh / me 目前返回 `ApiResponse<Object>`。
- 前端代表后端形状的类型散落在 `lib/api.ts`、`lib/session.ts`、`components/auth/credential-form.tsx`、`components/auth/verify-form.tsx`；`lib/api.ts` 的 `request<T>()` 做无校验断言（`as ApiEnvelope<T>`）。
- `frontend/` 与 `backend/` 是 submodule，顶层的 `docs/` 不在任何子仓库内。
- 门禁执行器 `.harness/gates/check.mjs` 的阶段顺序是**硬编码常量** `ORDER = ["openspec","format","lint","typecheck","test","e2e"]`，配置中出现未列出的阶段名时只打印警告并忽略。这与 `AGENTS.md` 第 9 节「新增门禁：编辑 `.harness/config.json` 的 gates，无需改代码」的表述不一致。

## Goals / Non-Goals

**Goals**

- 字段改名在前端产生编译期错误，且这个错误不依赖某个人记得去重新生成。
- 契约快照只有一份，位置固定，可被人直接阅读。
- 生成链路的所有产物都能被提交、被 diff、被回退。

**Non-Goals（设计层，补充 proposal 的范围边界）**

- 不追求契约覆盖运行时错误分支的所有组合；`GlobalExceptionHandler` 的多形态错误响应不逐条建模。
- 不为契约引入版本号或 `/v2` 兼容策略：单一消费方（本项目前端），契约随实现演进。
- 不做 `api-schema.d.ts` 的按模块拆分；一期就是一个文件。

## Decisions

### D1 · 契约由后端测试生成，而非启动服务后抓取

用 `@SpringBootTest` + `@AutoConfigureMockMvc` 请求 `/v3/api-docs`，在同一个测试类里完成「生成 → 比对 / 写回」。

- 备选：`springdoc-openapi-maven-plugin` 在 `integration-test` 阶段起应用 —— 会真实监听 8081，本机端口占用史（8080 被 Steam 占用的同类问题）与更长的执行时间都不划算。
- 备选：手动 `curl` 运行中的服务 —— 依赖人肉纪律，正是要消灭的漂移来源。
- 写模式：`-DapiDoc.write=true` 时把文档写入快照路径；否则读取快照并逐字节比对，不一致时失败并打印「快照已落后，执行 `node .harness/scripts/sync-api-contract.mjs`」。
- 快照路径由系统属性 `apiDoc.snapshot` 指定，默认 `../docs/api/openapi.json`（相对 `backend/` 模块根）。
- 文件缺失时**失败**并提示路径；单仓库独立构建可用 `-DapiDoc.skip=true` 跳过比对（只验证生成成功）。

### D2 · 快照放在顶层 `docs/api/openapi.json`

即探索阶段选定的方案 X。

- 门禁本来就跑在顶层，漂移检查天然落脚于此；快照同时充当人可读的接口清单。
- 备选（方案 Y，快照放进前端仓库）：需要由顶层脚本跨仓库写入子仓库，多一次「搬运」环节，搬运漏掉就重新引入漂移。
- 备选（两份都提交）：两份之间可能互相不一致，等于把问题搬回来。
- 代价：前端子仓库单独执行 `npm run api:types` 会因为读不到 `../docs/api/openapi.json` 而失败。这是已知限制，写进 README，不通过复制副本绕过。

### D3 · 前端只用 `openapi-typescript` 派生类型，不生成 client

`openapi-typescript` 产出纯类型（`.d.ts`），零运行时依赖，与现有手写 fetch 封装（信封解包、`ApiError` 归一化、超时、`no-store`）不冲突。

- 备选：`openapi-generator` / `openapi-fetch` —— 会引入运行时依赖并与 `request<T>()` 的职责重叠，属于替换而非补充。
- 消费方式采用**别名层**：`export type OpsCard = Payload<'OpsCardDTO'>`，其中 `Payload<K> = Required<components['schemas'][K]>`。业务与组件继续使用领域名，后端类名不外泄到 UI，后端重命名类时只改一处别名。
- 为什么需要 `Required`：springdoc 无法从 `record` 推断必填，生成的属性一律带 `?`。若直接消费，`OpsCard.title` 变成 `string | undefined`，UI 层要为此到处补空值分支，属于把契约生成器的局限变成产品代码的噪音。`Required` 只去掉 `?`、不罗列字段，字段改名的检测力不受影响。
- 代价：契约里「可空」与「可选」的信息在别名层被抹平。若后端某天真的选择性下发某字段，前端需要显式放宽对应别名，而不是静默渲染空值。
- 生成物 `frontend/lib/api-schema.d.ts` 提交；在 `eslint.config.mjs` 与 `.prettierignore` 中排除，避免生成格式与格式化规则互斗。

### D4 · 漂移检查作为独立门禁阶段，需同时改 `check.mjs` 的 `ORDER`

新增阶段 `api-contract`，位置在 `typecheck` 之后、`test` 之前，执行两条命令：

1. `mvn -f backend/pom.xml -q -Dtest=ApiContractSnapshotTest test`（实现 vs 快照）
2. `node frontend/scripts/check-api-types.mjs`（快照 vs 派生物：生成到临时目录后逐字节比对）

- `ORDER` 硬编码意味着只改 `config.json` 会被静默忽略，必须在 `check.mjs` 里登记阶段名。这是本 change 的意外发现，处理方式：改 `ORDER`，并同步修正 `AGENTS.md` 第 9 节的表述（新增阶段时要登记 `ORDER`）。
- 该阶段进入 `--fast` 的执行范围（不在 `FAST_SKIPPED` 中），因为它比单元测试便宜，且漂移是本次要防的头号问题。
- `ApiContractSnapshotTest` 也会在 `test` 阶段跑一次，代价是一次额外的 JVM 启动；换取 `--fast` 下仍能拦住漂移，值得。

### D5 · 把 `ApiResponse<Object>` 换成具体类型

`AuthController` 的 login / refresh 返回 `ApiResponse<Void>`，me 返回 `ApiResponse<AuthUserResponse>`。

- 理由：`Object` 在契约里退化为无属性 schema，前端派生出的 `data` 等于 `unknown`，整个链路失去意义。
- 影响：JSON 序列化结果不变（login/refresh 的 `data` 仍是 `null`；me 的 `data` 本来就是 `AuthUserResponse`），但 6 个 `AuthController*Test` 中的泛型断言需要调整。

### D6 · 契约排除开发设施与容器兜底出口

`/api/dev/mailbox` 与 `/error` 用 springdoc 的 `@Hidden` 排除，并在快照测试中断言路径集合。

- 理由：前者是开发期设施，出现在对外契约里会诱导误用；后者由 `api-convention` 的「未知路径返回统一错误体」约束，不是可调用的业务接口。

### D7 · 不引入 swagger-ui

只依赖 `springdoc-openapi-starter-webmvc-api`。`springdoc-openapi-starter-webmvc-ui` 会额外提供静态资源与交互页面，与「只需 JSON」的目标不符，也会扩大暴露面。快照测试同时断言常见的 UI 路径不可访问。

## Risks / Trade-offs

- [后端单独构建时找不到顶层快照] → 文件缺失即失败并给出路径提示；单仓库构建用 `-DapiDoc.skip=true`。
- [springdoc 版本与 Spring Boot 3.4.4 不兼容] → 选用 2.8.x 线，tasks 第一步先用最小依赖验证 `/v3/api-docs` 可用，再往下做。
- [契约里出现 `cookie` 参数]（`@CookieValue` 的 `auth_token` / `refresh_token`）→ 接受：这是对调用方真实可见的输入，压制反而失真；在 design 与本条记录即可。
- [生成物造成 diff 噪音] → 只有形状真的变化时快照才变，属于期望信号；`api-schema.d.ts` 被 prettier / eslint 排除。
- [前端单跑生成命令失败] → 已知限制，写进 `frontend/README.md`；前端构建与类型检查只消费已提交的 `.d.ts`，不受影响。
- [契约声明可选而实现总是必填] → 别名层用 `Required` 复原必填语义（见 D3）；代价是前端看不到「后端可能不下发」这层信息。
- [依赖 peer 声明与项目 TypeScript 主版本不一致]（`openapi-typescript` 7.x 声明 `typescript@^5.x`，项目为 6.x）→ 前端加 `.npmrc` 固定 `legacy-peer-deps=true`，并把被该开关裁掉的必需 peer（`vite`、`@testing-library/dom`）显式写入 devDependencies。代价：该子仓库不再自动安装 peer 依赖，新增依赖时要留意 peer 提示。
- [无人执行门禁时漂移仍会漏过] → 结构性缺口，proposal 已列为 Out of Scope（后端 CI / pre-push 属另一 change）。这里不假装解决。
- [`request<T>()` 的无校验断言仍在] → 类型只保证编译期名字对得上；若后端返回结构合法但字段为空，前端仍会渲染空值。运行时校验被显式排除。
- [门禁阶段名登记不一致的同类问题会复发] → 通过修正 `AGENTS.md` 表述把「新增阶段要改 `ORDER`」写成明确规则。

## Migration Plan

1. 后端加依赖与 `@Hidden`，先把 `me` 的 `data` 具体化，生成首版快照并提交（此时门禁尚未接阶段，靠人工执行写模式）。
2. 前端加 `openapi-typescript`、生成 `api-schema.d.ts`、把 `lib/api.ts` / `lib/session.ts` / 认证表单组件改为别名层；`readUser()` 等运行期收窄保留。
3. `check.mjs` 登记 `api-contract` 阶段、`config.json` 补命令、新增 `check-api-types.mjs` 与 `sync-api-contract.mjs`。
4. 验证失败路径：手动改一个字段名，确认门禁先红在 `api-contract`，同步后红在 `typecheck`。
5. 补 ADR 与 `AGENTS.md` 命令说明。

回滚：移出 `config.json` 的 `api-contract` 命令即可让漂移检查失效；前端可回退到改造前的手写类型（在子仓库历史中）；后端依赖移除不影响运行时行为。

## Open Questions

无。契约的版本策略与错误分支建模已明确排除在本期之外。
