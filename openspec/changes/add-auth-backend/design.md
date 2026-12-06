# Design

## Context

动机见 `proposal.md` —— Why。这里只记录约束当前形态的既有事实：

- 前端认证页只认两个同源端点 `/api/auth/login`、`/api/auth/register`，请求体恰两个键；`CredentialForm` 的成功判定只有一条：HTTP 2xx 且 `code === 0`。
- `lib/auth-mock.ts` 已经用 `buildAuthCookies()` 把两枚 cookie 的属性写死为可断言对象（`HttpOnly` / `SameSite=Lax` / `Path` / `Max-Age` / 条件 `Secure`），是本期最权威的参考实现。
- 后端目前没有任何认证代码；`pom.xml` 无 JPA、无 datasource、无 Spring Security。全仓唯一的数据结构是三个只读目录（`AttractionCatalog`、`HotPostCatalog`、`OpsCardCatalog`），都是内存只读常量。
- `WebConfig` 的 CORS 只放开 `/api/**`、默认来源 `http://localhost:5173`、**`allowCredentials(false)`**。
- 后端测试用 `MockMvc`（`GlobalExceptionHandlerTest`、`HomeControllerTest` 等 6 个类），既有断言只覆盖 400/40000，没有对 405、415 的 `code` 断言。
- 前端 E2E 由顶层 `playwright.config.ts` 起 `next dev -p 3000` 并注入 `AUTH_MOCK=1`，共 57 条用例。

## Goals / Non-Goals

**Goals:**

- 让 `/api/auth/*` 在关闭 mock 时打到真实后端，页面与组件零改动。
- 规格中的 16 条 `auth-api` 需求全部有对应测试，且测试先红后绿。
- 存储层以接口隔离，将来换 MySQL 时只替换实现，不改服务层与规格。

**Non-Goals:**

- 不做持久化、不做多实例、不做迁移脚本。内存方案的已知限制见 Risks。
- 不实现 Spring Security 的认证过滤器链；本期只有两个端点需要"当前用户"，用方法参数直接解析更省事。
- 不追求认证接口的吞吐指标。BCrypt 与抗枚举的等价校验决定了单次登录成本，本期只保证"有上限的失败次数"。

## Decisions

### D1 同域部署，单源单入口

浏览器只认一个源：页面的 `/api/auth/*` 由 Next 承接，Spring 的 8081 只接收来自 Next 的服务器间请求。

**为什么**：cookie 直接落在前端源上，于是 `allowCredentials` 可以永远保持 `false`，没有预检、没有 `credentials: 'include'`、没有跨站 `SameSite=None`，生产反向代理也只需要一条规则（`/` 全给 Next）。

**否决**：浏览器直连 8081。代价是 `allowCredentials(true)` + 显式来源白名单 + 前端 `credentials: 'include'`；一旦生产前后端不同主域，还要 `SameSite=None; Secure` 并重新设计 CSRF 防护。这套复杂度换来的是"少一跳"，不划算。

**约束**：`WebConfig` 的 CORS 白名单降级为"调试期浏览器直连"，不是认证路径。这也让 5173/3000 白名单不一致这件事不再成立 —— 那条路根本不允许走。

### D2 转发层放在 Next Route Handler

`app/api/auth/{login,register}/route.ts` 保留 `isMockEnabled()` 分支：开启时走 mock，关闭时转发到 `BACKEND_URL`。

**为什么**：mock 就住在这两个文件里，57 条 E2E 全靠它；页面只认 `/api/auth/*`，切换时前端零改动；转发层还能统一处理上游不可达、错误信封归一。

**否决**：`next.config.ts` 的 `rewrites`。它会让 mock 无处安放 —— 要么退回 MSW，要么用 `page.route()` 拦截，这两个方案在 `add-auth-pages` 的设计里都已被否决。也否决"网关直连"：生产更标准，但本地开发要额外起一层代理才能复现，且同样拔掉 mock。

**实现要点**：服务端 `fetch` 不会自动继承浏览器 cookie，必须显式把 `Cookie` 头搬过去；上游的多个 `Set-Cookie` 要用 `Headers.getSetCookie()` 逐条回传，不能用单值 `set()`。

### D3 存储用进程内存，不引入数据库

三个 store 接口 + 内存实现：`UserStore`、`RefreshTokenStore`、`LoginAttemptStore`。

**为什么**：本期的目标是"真实链路跑通 + 契约被测试钉死"，不是持久化。引入 JPA + Flyway 会把一个 change 撑成两个主题（存储基座 + 认证），还要把 `database-convention` 的 14 条约束逐条落地，验证面成倍放大。契约已经由 `database-convention` 固定，将来替换只需换 store 实现。

**否决**：JPA + MySQL（把"接线"推迟，不影响任何可观察行为）；H2 内存数据库（仍然要 JPA 依赖与实体映射，收益只是让 SQL 也跑一遍，代价是 pom 与配置显著变重）。

**边界**：`UserStore` 等接口只用领域对象（`AuthUser`、`RefreshTokenRecord`、`LoginAttempt`），不暴露 `Map`；实现类放 `auth.store` 包。这样换库时服务层一行不改。

### D4 错误码扩容，`toErrorCode` 收窄

`ErrorCode` 新增 `UNAUTHORIZED(40100)`、`FORBIDDEN(40300)`、`LOCKED(42300)`、`METHOD_NOT_ALLOWED(40500)`、`UNSUPPORTED_MEDIA_TYPE(41500)`；`toErrorCode` 按状态精确映射，未覆盖的状态回落 `40000`（4xx）/`50000`（5xx）。

**为什么**：`api-convention` 新增的段位要求规定 `code` 前三位必须与 HTTP 状态一致。现状把 405、415、423 全部折叠成 40000，前端只能靠 HTTP 状态猜语义。

**否决**：只为 auth 端点单开一套码。同一 HTTP 状态在不同端点返回不同段位，前端就没法写统一的映射表。

### D5 字段级错误改成对象

`data` 从 `[{"field","message"}]` 改为 `{"fields": [{"field","message"}]}`；`MethodArgumentNotValidException` 与 `ConstraintViolationException` 两条分支统一到这个形状。

**为什么**：前端 `normalizeApiFailure` 读的是 `data.fields`，现在读不到，400 的字段明细在 UI 上静默丢失。另外 `api-convention` 本来就要求 `data` 为对象。

**否决**：改前端去读裸数组。那会让 400 的 `data` 与其他端点分叉，并且违反既有约定。

### D6 注册不签发会话

注册成功返回 200 + `code=0` + `data=null`，**不发任何 `Set-Cookie`**，与邮箱是否已存在无关。

**为什么**：抗枚举要求三条路径（全新 / 已注册 / 已注销）逐字节不可区分。只要新邮箱多发一个 `Set-Cookie`，这个头本身就成了判别信号，前面所有等价校验都白做。

**否决**：注册即登录（`core-contract.md` 的 Scenario 23）。它与抗枚举直接冲突，该场景在本 change 内一并作废。前端对此零成本 —— `CredentialForm` 只判 2xx + `code=0`。

### D7 `Secure` 判定读 `X-Forwarded-Proto`

`buildAuthCookies` 现在用 `requestUrl.startsWith('https://')`。反向代理后，Route Handler 看到的是内网 http，浏览器那边才是 https，于是生产环境下两枚 cookie 会丢掉 `Secure`。

**为什么**：这是会在上线当天才发作的实现缺陷，而规格明确要求"HTTPS 环境下必须带 `Secure`"。判定顺序为 `X-Forwarded-Proto` → 请求协议 → 默认 http。

**否决**：无条件加 `Secure`。本地 http 下浏览器直接丢弃 cookie，E2E 会全红。

**部署约束**：反向代理必须保留并透传 `X-Forwarded-Proto`。这条写进 ADR。

### D8 慢哈希与 token 签名只用两个专用库

BCrypt 用 `spring-security-crypto`（单 jar，不带过滤器链）；HS256 用 `com.nimbusds:nimbus-jose-jwt`（纯 JOSE 实现，不依赖 Spring）。

**为什么**：两处都是密码学原语，自己写容易在细节上出错。这两个库都是一次性工具，不引入自动配置，不改变"本项目没有 Spring Security"的现状。

**否决**：`spring-boot-starter-oauth2-resource-server`（整套过滤器链与自动配置，本期用不上）；`jjwt`（三个坐标 + Jackson 绑定）；手写 HMAC-SHA256（要自己处理 base64url、常量时间比较、`alg` 校验，出错面大于收益）。

### D9 时间来源注入 `Clock`

7 天宽限期、15 分钟锁定、15 分钟 access TTL 全部通过注入的 `Clock` 取"现在"，默认 `Clock.systemUTC()`。

**为什么**：这三条时间相关场景靠"真等"无法覆盖。`Clock.fixed` 让单测推进时间成为一步操作。

### D10 并发安全靠 store 的原子操作，不用大锁

邮箱唯一性、失败计数自增、refresh 一次性消费，全部用 `ConcurrentHashMap` 的 `compute`/`computeIfAbsent` 完成，请求链路里不出现 `synchronized`。

**为什么**：慢哈希（BCrypt）在锁内执行等于把全站串行化。锁粒度必须小于"一次登录"。

**否决**：给整个 `login()` 加锁。开发期看不出问题，一旦有人压测就是 1 QPS。

### D11 refresh token 只存哈希

`RefreshTokenStore` 的键是 `SHA-256(token)` 的十六进制，值包含 `userId`、`familyId`、`issuedAt`、`expiresAt`、`revokedAt`。原文只出现在 cookie 与响应头里。

**为什么**：与将来 DB 版的语义一致，换存储时逻辑不改；也让"内存快照泄露"不等于"令牌泄露"。

### D12 mock 与真实后端并存，各测一半

E2E 继续 `AUTH_MOCK=1`，后端用 `MockMvc` 覆盖同一批 `auth-api` 场景。

**为什么**：E2E 若要打真实后端，`webServer` 就得同时起 JDK + Maven + Next，门禁时间与失败面成倍增加，而它验证的仍然是同一份规格。

**风险控制**：两端对照同一份 spec，漂移由规格约束而不是由"同一个人实现两次"保证。

### D13 上游不可达时的降级：502 + 50200

转发层拿不到后端响应（连接被拒、超时）时，返回 `502`、`code=50200`、固定可展示文案，且不下发任何 `Set-Cookie`。

**为什么**：`normalizeApiFailure` 对未识别的 `code` 走 `kind: 'unknown'` 并把响应体 `message` 原样展示（`frontend/lib/auth-form.ts` 末行分支），所以只要信封正确，前端一行都不用改就能给出提示。502 的语义也确实表示"网关后面的上游不可用"，与业务失败（50000）区分开。

**为什么不上升为规格**：`auth-api` 描述的是后端接口，后端永远不会返回 502。这是转发层对**环境故障**的降级表现，不是系统能力；写进 spec 会让"上游不可达"变成一条承诺，而它随时可能被替换。文案常量放在转发层，与"文案唯一来源是响应体 `message`"的既有约定不冲突。

**否决**：返回裸 502 不带信封（前端退化成 `NETWORK_FAILURE_MESSAGE`，掩盖了"后端没起来"这个事实）；返回 500/50000（把基础设施故障伪装成业务故障）。

## Risks / Trade-offs

- **进程重启 = 全员登出** → 不做缓解，只做声明。proposal 与 ADR 都写明"本期不承诺持久化"，避免误判为缺陷。
- **只允许单实例** → 失败计数与账号都在各自堆里，起两个实例会让锁定永远不触发。写进部署约束；不实现共享存储。
- **内存无界增长** → 账号、失败计数、refresh 记录只增不减，没有 TTL 清理线程。缓解：重启即清；本期不实现清理，标注为已知限制。
- **没有 IP 维度限流** → 攻击者可无限次打登录端点，每次请求都付一次 BCrypt。缓解：账号维度 5 次锁定限制了单账号的失败次数，但跨账号爆破不受限。标注为已知风险，留待后续 change。
- **`Set-Cookie` 转发易错** → 多条同名头在 `fetch` 里必须用 `getSetCookie()` 逐条 append，用 `set()` 会只剩最后一条。用专门的单测覆盖"两枚 cookie 都被回传"。
- **错误码 BREAKING** → 405/415 的 `code` 从 40000 变为 40500/41500。仓内无任何测试或前端代码断言这两个值（`normalizeApiFailure` 只认 40000/40100/40300/42300），实际影响为零；对外仍按 BREAKING 标注。
- **`X-Forwarded-Proto` 缺失** → 生产会静默丢 `Secure`。缓解：单测覆盖"内网 http + 转发头 https"组合；部署约束写进 ADR。

## Migration Plan

1. **后端先行**：`ErrorCode` 扩容 + handler 调形（既有测试仍绿）→ auth 领域实现（MockMvc 全绿）→ `mvn -f backend/pom.xml verify`。
2. **前端切换**：`route.ts` 加转发分支，mock 分支保留。切换是运行时行为，`AUTH_MOCK` 在请求时读取，**回滚不需要重新构建** —— 部署时置 `AUTH_MOCK=1` 即退回 mock。
3. **E2E 复跑**：`AUTH_MOCK=1` 下 57 条用例必须全绿，证明转发改动没有污染前端行为。
4. **环境变量**：`AUTH_JWT_SECRET` 由部署环境注入，缺失时后端启动失败（fail fast，不生成临时密钥）。仓库内不出现任何实际值。

## 评审修复（2026-12-06）

评审给出 0 Critical / 3 High / 3 Medium。六条均落在既有 `auth-api` 规格内，因此不改规格、只修实现。涉及接口契约的一处变化与两处坑点记录如下。

**D6：轮换原子性下沉到 store。** 原实现「查旧记录 → 作废旧 → 写新」分三步在 service 层完成，重放检测与撤销也在 service 层，两个并发请求可以双赢。`RefreshTokenStore.rotate(currentHash, successor, now)` 改为一次调用，store 内部用 `ReentrantLock` 包住全部读写：查不到返回空；已撤销则不写新记录、先撤整链再返回空；过期返回空且**不**撤链（过期不等于重放）。代价是 store 变成串行点，但本期为单实例内存存储，吞吐不是约束。

**D7：口令哈希从 BCrypt 改为 PBKDF2。** BCrypt 按 UTF-8 **字节**截断到 72，而契约把口令长度按 8–64 **字符**定，25 个汉字就超限并抛异常，把注册变成 500。`Pbkdf2PasswordEncoder.defaultsForSpringSecurity_v5_8()` 无输入长度上限，仍是加盐慢哈希。同一改动也让口令哈希成本更可预测，便于维持注册路径的耗时对齐。

**D8：`iat` 秒精度与改密时刻的对齐口径。** 载荷只允许 `sub`/`iat`/`exp`，`iat` 被序列化为整秒，无法表达毫秒。若把 `passwordChangedAt` 截断到秒再比较，同秒内改密前的旧 token 仍有效（评审 H3）。现改为按毫秒 fail-closed：`iat` 早于 `passwordChangedAt` 即无效，同一秒内签发的 token 一律按无效处理。代价是「改密的同一秒内新签发的 token」也会失效，直到跨过该秒；本期没有改密端点，注册后又无法登录，实际无可达路径受影响。测试夹具必须体现「账号先存在、后签发」，已写入注释。

**D9：密钥校验不走 Bean Validation。** `@Validated` + `@NotBlank`/`@Size` 的失败会被 Spring 启动失败分析器连同绑定值一起打印，密钥原文因此进日志。改为 record 的 compact 构造器校验并抛出固定文案，异常链里不携带原值。

**坑点：响应体读取也要在 try 内。** 前端转发只把 `fetch()` 包进 try 时，上游中途断开会让 `await upstream.text()` 抛出，路由层把它变成 500，既偏离 502/50200 的降级约定，也可能把已经构造的 `Set-Cookie` 带出去。

## Open Questions

- 生产反向代理的具体形态（Nginx / 平台托管）尚未确定，只约束"必须透传 `X-Forwarded-Proto`"，不影响代码与任务拆分。
- 将来换 MySQL 时，`LoginAttempt` 是否落库（涉及写放大）留待那时判断，不影响当前接口设计。
