# Tasks

> 顺序原则：先写失败测试再写实现；每完成一组运行一次 `node .harness/gates/check.mjs --fast`（第 5 组之前该阶段尚未接入，用组内给出的验证命令）。

## 1. 后端：让契约可被测试读取

- [x] 1.1 `backend/src/test/java/com/learn/app/contract/ApiDocProbeTest.java`：新增 `@SpringBootTest` + `@AutoConfigureMockMvc` 测试，断言 `GET /v3/api-docs` 返回 200 且 `Content-Type` 为 `application/json`；此时应失败（404）。验证：`mvn -f backend/pom.xml -Dtest=ApiDocProbeTest test` 为红。
- [x] 1.2 `backend/pom.xml`：加入 `springdoc-openapi-starter-webmvc-api`（2.8.x 线）；验证：1.1 转绿。若与 Boot 3.4.4 不兼容，先在此停下并回报，不要改其它代码。
- [x] 1.3 `ApiDocProbeTest` 追加断言：`/swagger-ui/index.html` 与 `/swagger-ui.html` 返回非 2xx，且响应体为统一错误信封（`code` 非 0）。
- [x] 1.4 `ApiDocProbeTest` 追加断言：契约路径集合恰为 11 条业务路径，不含 `/api/dev/mailbox` 与 `/error`；此时应失败。验证：`mvn -f backend/pom.xml -Dtest=ApiDocProbeTest test` 为红。
- [x] 1.5 `backend/src/main/java/com/learn/app/controller/DevMailboxController.java`：类上加 `@Hidden`；`ApiErrorController.java` 同样加 `@Hidden`。验证：1.4 转绿。（另：测试夹具 `support/ProbeController.java` 也加 `@Hidden`，其 `/api/probe/*` 曾被扫进契约）
- [x] 1.6 `ApiDocProbeTest` 追加断言：`/api/auth/me` 成功响应的 `data` 含 `id`、`email`、`nickname`、`status`、`createdAt` 五个属性；此时应失败（`data` 为空对象）。
- [x] 1.7 `backend/src/main/java/com/learn/app/controller/AuthController.java`：`me` 返回类型改为 `ApiResponse<AuthUserResponse>`，同步 `AuthControllerMeTest` 的泛型断言；验证：1.6 转绿。（实测：控制器未声明 `produces`，契约内容类型为 `*/*`；`AuthControllerMeTest` 断言的是 JSON，无需改动）
- [x] 1.8 `AuthController`：`login` 与 `refresh` 返回类型改为 `ApiResponse<Void>`，`session()` 私有方法同步收窄；修正 `AuthControllerLoginTest`、`AuthControllerRefreshTest` 中受影响的断言。验证：`mvn -f backend/pom.xml test` 全绿。（实测：174 个测试全绿，两个测试类无需修改；错误分支新增 `errorEnvelope()` 原始类型出口，保证 423 的 `retryAfterSeconds` 原样序列化）

## 2. 后端：快照比对与写回

- [x] 2.1 `backend/src/test/java/com/learn/app/contract/ApiContractSnapshotTest.java`：读取系统属性 `apiDoc.snapshot`（默认 `../docs/api/openapi.json`），文件缺失时以「快照缺失 + 期望路径」信息失败。验证：无快照时该测试为红且信息可读。
- [x] 2.2 同文件：比对模式实现——把 MockMvc 拿到的文档与快照逐字节比较，不一致时失败并打印「快照已落后，执行 `node .harness/scripts/sync-api-contract.mjs`」。（实测：直接逐字节会因 springdoc 内部 Map 顺序抖动，故先经 `ContractJson` 规范化：键递归排序 + 缩进 + 末尾换行，再逐字节比对；两次连续运行均绿）
- [x] 2.3 同文件：`-DapiDoc.write=true` 时改为写入快照（覆盖），并跳过比对；`-DapiDoc.skip=true` 时只验证生成成功。验证：写模式后立刻跑比对模式为绿。
- [x] 2.4 `ApiContractSnapshotTest` 追加断言：比对模式运行前后快照文件字节不变（防止误写入）。
- [x] 2.5 顶层 `docs/api/openapi.json`：先手工创建空文件占位并用写模式生成首版；验证：`mvn -f backend/pom.xml -Dtest=ApiContractSnapshotTest test` 为绿，且文件含 11 条路径。（实测：14760 字节，路径恰为 11 条，`AuthUserResponse` 含五个属性，`login` 指向 `ApiResponseVoid`）
- [x] 2.6 顶层 `.harness/scripts/sync-api-contract.mjs`：以顶层为工作目录执行 `mvn -f backend/pom.xml -q -Dtest=ApiContractSnapshotTest -DapiDoc.write=true -DapiDoc.snapshot=<绝对路径> test`；失败时透传退出码与错误输出。验证：`node .harness/scripts/sync-api-contract.mjs` 后 `git status` 中快照无变化。

## 3. 前端：派生类型

- [x] 3.1 `frontend/package.json`：新增 devDependency `openapi-typescript`，安装并锁定。验证：`npm --prefix frontend ls openapi-typescript` 有输出。（实测：7.13.0 的 peer 声明为 `typescript@^5.x`，项目为 6.0.3，npm 直接安装报 ERESOLVE；改用 `legacy-peer-deps` 后又裁掉了 peer-only 依赖 `vite`、`@testing-library/dom`，导致 `typecheck`/`test:unit` 崩溃。遂新增 `frontend/.npmrc` 固定 `legacy-peer-deps=true`，并把这两个必需 peer 显式写入 devDependencies：`@testing-library/dom@10.4.2`、`vite@8.3.8`）
- [x] 3.2 `frontend/package.json`：新增脚本 `"api:types": "openapi-typescript ../docs/api/openapi.json -o lib/api-schema.d.ts"`；验证：在仓库根执行 `npm --prefix frontend run api:types` 生成成功。
- [x] 3.3 `frontend/eslint.config.mjs` 与 `frontend/.prettierignore`：忽略 `lib/api-schema.d.ts`；验证：`npm --prefix frontend run format:check` 与 `run lint` 不因生成文件失败。
- [x] 3.4 提交 `frontend/lib/api-schema.d.ts`；验证：`npm --prefix frontend run typecheck` 在未改动业务代码时仍为绿。（实测：14220 字节 / 565 行；schema 名 `ApiResponseAuthUserResponse`、`ApiResponseHealthStatus`、`ApiResponseListAttractionSummaryDTO`、`ApiResponseListOpsCardDTO`、`ApiResponseListPostSummaryDTO`、`ApiResponseVoid`、`AuthUserResponse`、`HealthStatus`、`OpsCardDTO`、`PostSummaryDTO`）
- [x] 3.5 `frontend/scripts/check-api-types.mjs`：生成到临时文件后与 `lib/api-schema.d.ts` 逐字节比对，不一致时打印「派生物已过期，执行 `npm --prefix frontend run api:types`」并非 0 退出；验证：手工改一行 d.ts 后该脚本为红，还原后为绿。（实测：把 `nickname` 改为 `displayName` 后 EXIT=1 且提示可读；`api:types` 重生成后 EXIT=0）

## 4. 前端：改为别名层

- [x] 4.1 `frontend/lib/api.ts`：`HealthStatus`、`OpsCard`、`HotPostSummary`、`AttractionSummary`、`ApiEnvelope` 改为 `api-schema.d.ts` 的类型别名，删除手写字段列表，保留 `BACKEND_URL`、`ApiError`、`request<T>()` 实现不变。验证：`npm --prefix frontend run typecheck` 为绿。（实测：生成属性全可选，直接消费型有 9 处 typecheck 报错；改为 `Payload<K> = Required<Schema<K>>` 复原必填，已在 design D3 记录；`HotPostSummary.source` 由前端手写联合降为契约的 `string`，`Record<string, string>` 仍可编译；同时把 `lib/http.ts` 的 `ApiEnvelope` 改为派生别名，以满足「lib 内不手写后端形状」）
- [x] 4.2 `frontend/lib/api.test.ts`：若断言依赖类型结构，调整为断言运行时行为（信封解包、错误归一化），不改弱任何既有断言。（实测：无需改动，11 个用例全绿）
- [x] 4.3 `frontend/lib/session.ts`：`SessionUser` 改为派生别名；`readUser()` 的逐字段收窄保留（生成类型管编译期，管不了 `unknown` 数据）；验证：`npm --prefix frontend run test:unit` 中 session 相关用例为绿。（实测：`SessionUser = Required<Pick<AuthUserResponse, 'id' | 'email'>>`；`account-bar` 等消费方无需改）
- [x] 4.4 `frontend/components/auth/credential-form.tsx` 与 `verify-form.tsx`：局部 `AuthEnvelope` 删除，改用 `lib/http.ts` 或 `lib/api.ts` 中的派生别名；验证：`run typecheck` 与 `run lint` 为绿。
- [x] 4.5 `frontend/lib/auth-form.ts`：`AuthCredentials` 改为派生的请求体别名；`auth-form.test.ts` 的校验行为断言保持不变。验证：`npm --prefix frontend run test:unit` 全绿。（实测：`Schema<'AuthCredentialsRequest'>`；280 个单测全绿）

## 5. 门禁接入

- [x] 5.1 `.harness/gates/check.mjs`：`ORDER` 增加 `"api-contract"`，位置在 `typecheck` 与 `test` 之间；验证：`node .harness/gates/check.mjs --only api-contract` 能识别该阶段而不是打印「忽略未知门禁阶段」。
- [x] 5.2 `.harness/config.json`：新增 `"api-contract": ["mvn -f backend/pom.xml -q -Dtest=ApiContractSnapshotTest test", "node frontend/scripts/check-api-types.mjs"]`。（实测：两条命令均通过，`--only api-contract` 为 2/2。注：本机默认 `JAVA_HOME` 指向 JDK 8，需先设为 JDK 17，否则 enforcer 直接拦住）
- [x] 5.3 验证 `--fast` 仍执行该阶段：`node .harness/gates/check.mjs --fast` 的输出中包含 `api-contract`。（实测：结果汇总 8/8，`api-contract` 两条命令均列出）
- [x] 5.4 验证失败路径一（实现 vs 快照）：临时把 `AuthUserResponse.nickname` 改名为 `displayName` 后执行 `node .harness/gates/check.mjs`，确认失败在 `api-contract` 且提示同步命令；随后还原。（实测：改为对 `email` 加 `@JsonProperty("mail")` 一次性改名——`nickname` 在前端无任何引用，5.6 无法验证「报出具体文件」；门禁在 `api-contract` 失败并输出「契约快照已落后于实现，执行 node .harness/scripts/sync-api-contract.mjs 重新生成」，后续阶段未执行）
- [x] 5.5 验证失败路径二（快照 vs 派生物）：用写模式重写快照后（不重新生成 d.ts）执行门禁，确认失败在 `api-contract` 且提示 `api:types`。（实测：`sync-api-contract.mjs` 后快照含 `mail`；`--only api-contract` 中后端比对通过、`check-api-types` 失败并指出「派生物：frontend\lib\api-schema.d.ts」）
- [x] 5.6 验证失败路径三（编译期感应）：在 5.5 基础上执行 `npm --prefix frontend run api:types`，确认 `run typecheck` 报出引用 `nickname` 的具体文件；修好后全绿。（实测：重新生成后 `typecheck` 报 `lib/session.ts(10,59): Type '"email"' does not satisfy the constraint ...  Did you mean '"mail"'?`，并连带报出 `components/auth/account-bar.tsx(33,62)`；随后移除注解 + 重写快照 + 重新生成，d.ts 回到 14220 字节、`check-api-types` 与 `typecheck` 均绿）
- [x] 5.7 `node .harness/gates/check.mjs` 完整跑一次；验证：退出码 0，结果汇总包含 `api-contract`。（实测：10/10 通过，EXIT=0）

## 6. 文档与收尾

- [x] 6.1 `docs/decisions/0008-openapi-shape-contract-not-behavior.md`：记录「OpenAPI 只描述形状、OpenSpec spec 仍裁决行为」，含被否决的方案与触发重评条件。（另：`docs/decisions/README.md` 索引补一行）
- [x] 6.2 `AGENTS.md`：第 9 节「新增门禁无需改代码」更正为「新增阶段需同时登记 `check.mjs` 的 `ORDER`」；第 4 节常用命令补 `node .harness/scripts/sync-api-contract.mjs` 与 `npm --prefix frontend run api:types`。
- [x] 6.3 `frontend/README.md`：注明 `api:types` 需在仓库根（或 AIWorkSpace 顶层）执行，单仓库内会因缺少 `../docs/api/openapi.json` 失败。
- [x] 6.4 提交：先在 `frontend` 与 `backend` 子仓库提交并推送到 `main`，再回顶层提交指针、`docs/api/openapi.json`、`.harness/`、`AGENTS.md` 与 `openspec/changes/add-openapi-contract/`。（实测：backend `773f356..98ab87f`、frontend `e464a33..b0953d8` 均已推送 main；顶层按精确路径暂存，未用 `git add -A`）
- [x] 6.5 收尾校验：`openspec validate --all --strict` 与 `node .harness/gates/check.mjs` 均通过，`tasks.md` 全部勾选。（实测：门禁 10/10、EXIT=0）
