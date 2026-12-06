# Tasks

## 1. 错误信封与错误码

- [x] 1.1 在 `backend/src/test/java/com/learn/app/common/GlobalExceptionHandlerTest.java` 增补两条用例：405 响应 `code=40500`、415 响应 `code=41500`；运行 `mvn -f backend/pom.xml test -Dtest=GlobalExceptionHandlerTest` 确认失败（RED）
- [x] 1.2 在同一测试类增补「400 的 `data` 是对象、唯一键为 `fields`、每项只含 `field` 与 `message`」的断言；运行同一命令确认失败（RED）
- [x] 1.3 在 `backend/src/main/java/com/learn/app/common/ErrorCode.java` 新增 `UNAUTHORIZED(40100)`、`FORBIDDEN(40300)`、`LOCKED(42300)`、`METHOD_NOT_ALLOWED(40500)`、`UNSUPPORTED_MEDIA_TYPE(41500)`，并让 `toErrorCode` 按状态精确映射；运行 `-Dtest=GlobalExceptionHandlerTest` 确认 405/415 两条转绿
- [x] 1.4 新增 `backend/src/main/java/com/learn/app/common/FieldViolationPayload.java`（`record FieldViolationPayload(List<FieldViolation> fields)`），并让 `GlobalExceptionHandler` 的 `MethodArgumentNotValidException` 与 `ConstraintViolationException` 两条分支都输出该形状；运行测试确认 1.2 转绿
- [x] 1.5 运行 `mvn -f backend/pom.xml test` 确认全量 40 条用例绿；`HomeControllerTest` 四处参数名断言由 `$.message` 改指 `$.data.fields[0].field`（明细换了位置，不是消失）

## 2. 依赖与配置

- [x] 2.1 在 `backend/pom.xml` 新增 `spring-security-crypto` 与 `com.nimbusds:nimbus-jose-jwt`（后者未被 Spring Boot BOM 管理，显式锁到 `9.47` 并注释用途）；运行 `mvn -f backend/pom.xml compile` 确认依赖解析成功
- [x] 2.2 写 `backend/src/test/java/com/learn/app/auth/AuthPropertiesTest.java`：`AUTH_JWT_SECRET` 缺失时绑定抛异常、存在时 TTL 与锁定阈值按默认值生效；运行 `-Dtest=AuthPropertiesTest` 确认编译失败（RED）
- [x] 2.3 新增 `backend/src/main/java/com/learn/app/auth/AuthProperties.java`、`AuthConfig.java` 与 `application.yml` 的 `app.auth.*`（`jwt-secret: ${AUTH_JWT_SECRET:}`、access 15m、refresh 7d、未验证宽限 7d、锁定 5 次/15m）；另加 `backend/src/test/resources/application.properties` 只放占位密钥，让既有 `@SpringBootTest` 仍能启动（`ApplicationContextRunner` 不加载它，fail-fast 断言不受影响）；运行 `-Dtest=AuthPropertiesTest` 确认转绿

## 3. 领域对象与内存存储

- [x] 3.1 在 `backend/src/main/java/com/learn/app/auth/store/` 定义 `AuthUser`、`UserStatus`、`RefreshTokenRecord`、`LoginAttempt` 与 `UserStore`/`RefreshTokenStore`/`LoginAttemptStore` 三个接口（`UserStore` 为 `createIfAbsent`/`replaceIf`，`RefreshTokenStore` 为 `store`/`findByHash`/`rotate`/`revokeFamily`）；运行 `mvn -f backend/pom.xml compile` 确认编译通过（接口不暴露 `Map`）
- [x] 3.2 写 `InMemoryUserStoreTest` 五条：同邮箱二次创建返回空、八线程并发只成功一次、键精确匹配（规范化归上层服务）、`replaceIf` 需 id 一致、状态迁移后按 id 可查新状态；运行确认 RED
- [x] 3.3 实现 `backend/src/main/java/com/learn/app/auth/store/InMemoryUserStore.java`（`ConcurrentHashMap` + `compute`）；运行 `-Dtest=InMemoryUserStoreTest` 确认转绿
- [x] 3.4 写 `InMemoryLoginAttemptStoreTest` 四条：连续 4 次不锁、第 5 次失败后置锁（端点级的「第 6 次返回 423」与 `retryAfterSeconds` 归 5.5）、时钟推进 16 分钟后解锁且从 0 重计、`reset` 清零；同时新增测试工具 `MutableClock`；运行确认 RED
- [x] 3.5 实现 `InMemoryLoginAttemptStore.java`（注入 `Clock` 与 `AuthProperties`，`compute` 内累加并设 `lockedUntil`）；时间源直接复用既有 `com.learn.app.config.ClockConfig`，不在 `AuthConfig` 里重复声明（重复会触发 `BeanDefinitionOverrideException`）；运行 `-Dtest=InMemoryLoginAttemptStoreTest` 确认转绿
- [x] 3.6 写 `InMemoryRefreshTokenStoreTest` 四条：只认哈希键（原文查不到）、轮换后旧串不可再用且记录 `replacedBy`、过期令牌不能轮换、整族撤销只影响同族且不覆盖已有撤销时刻；运行确认 RED
- [x] 3.7 实现 `InMemoryRefreshTokenStore.java`（键为 `SHA-256` 十六进制、`rotate` 用 `compute` 保证并发只有一次成功）；运行 `-Dtest=InMemoryRefreshTokenStoreTest` 确认转绿，全量 55 条用例绿

## 4. 密码与令牌

- [x] 4.1 写 `PasswordServiceTest` 五条：正确密码通过且存储值非明文、错误密码失败、首尾空格参与校验（不 trim）、同一明文两次哈希不同但都能校验、哑哈希永不通过；运行 `test-compile` 确认 RED
- [x] 4.2 实现 `backend/src/main/java/com/learn/app/auth/security/PasswordService.java`（`BCryptPasswordEncoder` + 构造期预生成的哑哈希，`verifyDummy` 供账号不存在分支用）；运行确认转绿
- [x] 4.3 写 `TokenServiceTest` 六条：载荷恰为 `sub`/`iat`/`exp` 且 `exp-iat` 等于 access TTL、有效令牌返回主体与签发时刻、过期、签名篡改、`alg=none`、空串/null/残缺 六种输入均判非法；运行确认 RED
- [x] 4.4 实现 `backend/src/main/java/com/learn/app/auth/security/TokenService.java` 与 `AccessTokenClaims.java`（nimbus HS256，算法头显式限定）；运行确认转绿。构造函数发现短密钥会在启动期抛 `IllegalStateException`，因此把「至少 32 字节」下限前移到 `AuthProperties` 的 `@Size(min = 32)`（先写 `failsFastWithShortJwtSecret` 看红再改），并把 `backend/src/test/resources/application.properties` 的占位密钥补到 32 字节以上，全量 67 条用例绿

## 5. 注册与登录

- [x] 5.1 写 `AuthControllerRegisterTest`（`MockMvc`）：成功响应 `200`/`code=0`/`data=null` 且无任何 `Set-Cookie`；邮箱格式错误、255 长度邮箱与 7 位密码均返回 `400` 且 `data.fields` 指明字段；运行确认 RED
- [x] 5.2 实现 `com.learn.app.controller.AuthController` 的注册端点与 `com.learn.app.auth.service.AuthService`（含 email 归一、密码长度、沉默响应）。实现时发现「先 trim 再校验格式」的必要性：` user@example.com ` 会被 `@Pattern` 误拒，所以邮箱格式与 254 长度改为在服务层按归一后的值校验（`data.fields` 形状不变）；运行 `-Dtest=AuthControllerRegisterTest` 确认转绿
- [x] 5.3 写 `AuthServiceRegisterTest`：全新/已注册/已注销与「大小写 + 空白归一后同账号」四条；三类响应逐字节一致由 `AuthControllerRegisterTest.threeKindsOfEmailShareIdenticalResponse` 断言（服务层没有响应对象，可见口径只能在端点层比对）；确认 RED 后实现到转绿
- [x] 5.4 写 `AuthServiceGraceTest`：8 天前的未验证账号被同位换新（旧 id 消失、新 id 不同、密码为新值），并补「宽限期内不被替换」的反向用例；确认 RED 后实现到转绿
- [x] 5.5 写 `AuthControllerLoginTest`：参数缺失优先返回 400、连续 5 次失败后第 6 次 423 且 `data` 仅含 1–900 的 `retryAfterSeconds`、两枚 cookie 属性与 Path、`X-Forwarded-Proto: https` 带 `Secure`、不存在邮箱与密码错误响应一致、未验证账号 403；运行确认 RED
- [x] 5.6 实现登录端点与 `AuthService.login`，配套 `AuthCookies`（属性唯一来源、`Secure` 优先读转发头）与 `BusinessException.data` 扩展（423 需要载荷）；运行 `-Dtest=AuthControllerLoginTest` 确认转绿
- [x] 5.7 写 `AuthServiceLoginTest`：账号不存在只执行一次哑校验、密码错误只执行一次真实校验、失败计数各加一、成功登录清零、锁定时不执行任何密码校验；确认 RED 后实现到转绿，全量 88 条用例绿

## 6. 续期与当前用户

- [x] 6.1 写 `AuthControllerRefreshTest`：轮换后旧 refresh 失效、新对下发两枚 cookie、五种失败响应逐字节一致且清除两枚 cookie；运行确认失败（RED）
- [x] 6.2 实现 `AuthController` 的续期端点与 `AuthService.refresh`（重放检测触发 `revokeFamily` 整族撤销，续期成功忽略账号状态）；运行 `-Dtest=AuthControllerRefreshTest` 确认 5 条转绿
- [x] 6.3 写 `AuthControllerMeTest`：合法 token 返回 `id`/`email`/`nickname`/`status`/`createdAt` 五项且 `id` 为字符串；过期、篡改、算法不符、缺失四种情况响应同形 `401` 且只清 `auth_token`；另覆盖 403/423/注销映射与改密后旧 token 失效；运行确认失败（RED）
- [x] 6.4 实现当前用户端点与 `AuthUserResponse` 白名单序列化（`createdAt` 用 UTC 毫秒 ISO-8601，`iat` 与 `passwordChangedAt` 比较前截断到秒）；运行 `-Dtest=AuthControllerMeTest` 确认 5 条转绿，全量 98 条用例绿

## 7. 媒体类型与方法约束

- [x] 7.1 写 `AuthControllerConstraintTest`（4 条）：表单编码 415/41500、`text/plain; profile=application/json` 415、`application/json;charset=UTF-8` 正常处理、非法 JSON 400/40000、GET/PUT/DELETE 405/40500，并断言均不下发 cookie、不计数、不建号；4 条首跑即通过——`consumes` 自 5.6 已随端点声明、405/415/400 由组 1 的全局出口映射，本组只锁定契约，无可补的 RED（未伪造红阶段）
- [x] 7.2 核对 `AuthController`：`consumes = MediaType.APPLICATION_JSON_VALUE` 已在 5.6 声明（分号前比较由 Spring 完成），非法 JSON 走 `handleExceptionInternal` 映射 400/40000；无需新增实现，`-Dtest=AuthControllerConstraintTest` 4 条全绿，全量 102 条绿

## 8. 前端转发层

- [x] 8.1 在 `frontend/app/api/auth/login/route.test.ts` 增补用例：`AUTH_MOCK` 关闭时请求被转发到 `BACKEND_URL` 且携带浏览器 `Cookie`；运行 `npm --prefix frontend run test:unit -- app/api/auth` 确认失败（RED）——实跑报 `expected "fetch" to be called 1 times, but got 0`；同组「未开启 mock 返回 404」的旧用例按新 delta 改写为转发用例（旧断言 404 与 `auth-pages` 修改后的需求冲突）
- [x] 8.2 新增 `frontend/lib/auth-proxy.ts`（转发、Cookie 搬运、错误信封归一）并接入 `frontend/app/api/auth/{login,register}/route.ts`，保留 `isMockEnabled()` 分支；运行确认 8.1 转绿（17 条）——转发同时搬运 `content-type`（否则后端无法对非 JSON 回 415）与 `X-Forwarded-Proto`（否则生产丢 `Secure`）；`mockDisabled` 随 404 语义一并移除
- [x] 8.3 在 `frontend/lib/auth-proxy.test.ts` 覆盖：上游返回两枚 `Set-Cookie` 时两条都被回传（`getSetCookie()`）；上游不可达时返回 `502`/`50200`、`message` 为固定可展示文案、且无 `Set-Cookie`；另加「业务失败原样回传（423 不被改写）」与「`content-type`/`X-Forwarded-Proto`/`Cookie` 搬运」两条——4 条首跑即绿（8.2 已按 `getSetCookie()` 实现），未伪造红阶段
- [x] 8.4 在 `frontend/lib/auth-mock.test.ts`（新建）增补：`X-Forwarded-Proto: https` 时两枚 cookie 带 `Secure`；协议为 http 且无转发头时不带；另加「无转发头时按请求协议」「转发头优先且多跳只看第一段」「路径与有效期不受影响」——首跑 2 条红（`expected ... not to contain 'Secure'`），与 8.5 构成 RED
- [x] 8.5 改 `frontend/lib/auth-mock.ts` 的 `buildAuthCookies` 判定顺序为 `X-Forwarded-Proto` → 请求协议 → 默认 http，并把转发头从两个 `route.ts` 透传到 `resolveLogin`/`resolveRegister`/`mockSuccess`；运行确认 5 条转绿，既有「http 不带 Secure」「两枚 cookie 属性」断言未被放松（`app/api/auth` + `lib` 共 71 条绿）

## 9. 集成验证与文档

- [x] 9.1 运行 `node .harness/gates/check.mjs` 确认退出码为 0（含后端 `mvn verify`、前端 lint/typecheck/test）——`$env:JAVA_HOME='D:\coder\jdk\graalvm17'` 下实跑 8/8 通过、`GATE_EXIT=0`
- [x] 9.2 运行 `openspec validate --all --strict --no-interactive` 确认 0 failed——19 项全过（含新增的 `auth-pages` MODIFIED delta）
- [x] 9.3 修订 `docs/specs/auth/core-contract.md`：Scenario 23 改为「注册成功不签发会话」，并同步 1.2 的一条、假设段一条、验收清单两条与待定项第 2 条，标注以 `auth-api` 为准
- [x] 9.4 新增 `docs/decisions/0006-auth-backend-sameorigin-inmemory.md`（同域单源、内存存储、错误码段位、`X-Forwarded-Proto` 部署约束，并标注取代 ADR-0005 的 404 一条），已更新 `docs/decisions/README.md` 索引
- [x] 9.5 以 `AUTH_MOCK=1` 复跑 `tests/e2e/`，确认 57 条用例全绿（转发改动没有污染前端行为）——`57 passed (33.2s)`

## 10. 代码评审修复（2026-12-06）

评审结论：0 Critical / 3 High / 3 Medium。逐条核对后确认 6 条均在既有 `auth-api` 规格覆盖内（第 78 行注册不可区分、第 54 行口令按字符计、第 249/254 行载荷仅 sub/iat/exp、第 292/304 行重放撤销整链、第 311 行密钥不得进日志），**不改规格，只修实现**。

- [x] 10.1（H1）refresh 轮换与整链撤销非原子：`RefreshTokenStore.rotate` 改为接收后继记录，`InMemoryRefreshTokenStore` 用 `ReentrantLock` 在一把锁内完成「查 → 重放撤整链 → 过期返回空 → 作废旧 + 写新」；`AuthService.refresh` 改为一次原子调用。测试 `InMemoryRefreshTokenStoreTest` 重写为 6 条，含「重放撤整链」「过期不撤链」「8 线程并发只允许一个赢家且后继全部不可用」
- [x] 10.2（H2）注册耗时泄露邮箱是否存在：`AuthService.register` 改为先按字符口径做一次慢哈希，再分支；已存在邮箱那次哈希结果丢弃。新增 `AuthServiceHardeningTest.existingEmailStillHashesOnce`，断言两次注册共调用 2 次 `hash`
- [x] 10.3（H3）同一秒改密无法使旧 token 失效：`AuthService.currentUser` 去掉 `truncatedTo(SECONDS)`，改为 `iat` 与 `passwordChangedAt` 按毫秒 fail-closed 比较。新增两条硬化用例：早于改密时刻的同秒 token 拒绝、改密后的整秒 token 仍可用
- [x] 10.4（M3 联动）H3 改动暴露测试夹具时序问题：`AuthControllerMeTest.seed` 原先用 `Instant.now()` 作 `passwordChangedAt`，紧接着签发的 token 因秒级 iat 被判为改密前 → 200/403 变 401。夹具改为「账号已存在 60 秒」，并注释说明原因；断言口径未放松
- [x] 10.5（M4）BCrypt 72 字节上限使合法 Unicode 口令 500：`PasswordService` 换 `Pbkdf2PasswordEncoder.defaultsForSpringSecurity_v5_8()`（无字节截断，按 UTF-8 全量派生）。新增用例：24 个汉字 + 1 个 ASCII（25 字符 / 73 字节）可哈希并校验
- [x] 10.6（M5）密钥校验失败把密钥原文写进启动日志：`AuthProperties` 去掉 `@Validated` / `@NotBlank` / `@Size`，改在 compact 构造器里校验 `jwtSecret` 至少 32 字节并抛出固定文案异常，避免 Spring 失败分析器回显原值。新增 `AuthPropertiesTest.failureMessageDoesNotLeakSecret`。连带修正 `InMemoryLoginAttemptStoreTest` 的 16 字节测试密钥为合规值
- [x] 10.7（M6）上游响应体读取失败绕过 502 降级：`frontend/lib/auth-proxy.ts` 把 `await upstream.text()` 与响应头构造一并纳入 `try`，读流失败同样返回 502/50200 且不下发任何 `Set-Cookie`；`auth-proxy.test.ts` 加「fetch 成功但 `text()` 拒绝 → 502 且无 cookie」用例
- [x] 10.8 复跑验证：后端 118 条、前端 215 条全绿；`mvn spotless:apply` 后 `spotless:check` 通过；`node .harness/gates/check.mjs` 8/8、`GATE_EXIT=0`；`openspec validate --all --strict` 20 passed / 0 failed

## Workflow follow-up

- 后端与前端改动分别在 `backend/`、`frontend/` 子仓库提交并推送到 `main`。
- 顶层提交子模块指针，并归档 `add-auth-backend`。
