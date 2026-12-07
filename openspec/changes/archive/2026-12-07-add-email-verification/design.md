# Design

## Context

动机见 `proposal.md` 的 Why。影响实现方式的现状如下：

- 注册由 `AuthService.register` 完成：一律沉默、不签发会话；新账号状态为 `EMAIL_UNVERIFIED`。`UserStore` 已提供 `findByEmail`、`findById`、`save` 等原子操作。
- `PasswordService` 用 PBKDF2（`Pbkdf2PasswordEncoder.defaultsForSpringSecurity_v5_8()`）做慢哈希，`hash` / `matches` 可直接复用。
- 登录在密码正确后检查状态：`EMAIL_UNVERIFIED` → 403/40300，`LOCKED` → 423/42300；`GlobalExceptionHandler` 已把 405 → 40500、415 → 41500、非法 JSON（400）→ 40000。
- 后端无 Spring Security 过滤链；`AuthCookies` 是 cookie 属性的唯一构造点。
- 前端 `/verify` 目前是只读说明页（读取 `?message=`），注册成功跳 `/verify?message=...`；`CredentialForm` 的 403 分支直接 `router.push('/verify')`，不携带邮箱。
- `LoginNotice` 只处理 `login=success`，且挂在首页；登录页没有任何一次性提示。
- Playwright 主配置 `AUTH_MOCK=1`，只拉起 Next。

## Goals / Non-Goals

**Goals:**

- 注册 → 收邮件 → 提交 6 位码 → 登录的闭环可本地跑通，且验证码不以明文落库、落日志、进 URL。
- 验证端点在 `AUTH_MOCK=1` 下始终转发真实后端，避免假激活。
- dev 发件箱只在后端 `dev` profile 存在，前端不代理、不渲染。

**Non-Goals:**

- 生产邮件通道、邮件模板、验证链接、密码重置。
- IP 级限流与风控（只在单账号维度限频）。
- 验证码与账号状态的持久化（内存存储随重启清空）。

## Decisions

### D1 验证码哈希复用 `PasswordService` 的 PBKDF2

`VerificationService` 注入既有 `PasswordService`，签发时 `hash(code)`，确认时 `matches(code, storedHash)`。

- 理由：6 位数字只有 10^6 空间，SHA-256 之类的快哈希在内存转储后可瞬间穷举；PBKDF2 自带随机盐与迭代成本，且项目已有唯一慢哈希口径，不引入第二套。
- 代价：每次签发/确认增加约百毫秒级 CPU；验证是低频操作，可接受，并顺带抬高枚举成本。
- 否决：SHA-256 加盐（低熵空间下无实际保护）；否决：HMAC + 独立密钥（多一份密钥配置与轮换面，收益不抵）。

### D2 单活码：按归一邮箱为键，存储接口只做原子操作

新增 `auth/store/VerificationCodeRecord.java`：`email`、`codeHash`、`expiresAt`、`attemptsUsed`、`issuedAt`。新增 `VerificationCodeStore` 接口与 `InMemoryVerificationCodeStore` 实现，内部 `ConcurrentHashMap` + `compute`：

- `issue(record)`：整条替换 → 旧码立即失效。
- `snapshot(email)`：取当前记录。
- `consume(email, expected)`：仅当槽位仍是 `expected` 时移除并返回 `true` → 保证一次成功确认只可能发生一次。
- `recordFailure(email, expected, maxAttempts)`：仍是同一条记录时计数 +1；达到上限直接移除（作废）。
- 「仍是同一条记录」以 `codeHash` 识别，而非整条记录相等：失败计数会重写 `attemptsUsed` 生成新实例，整条 `equals` 会把自己的上一次失败误判成已被替换。
- `lastIssuedAt(email)`：最近签发时刻单独存一份，不随槽位消费/作废而消失——否则连着错 5 次把码作废就能绕过剩余冷却。
- `issueIfCooldownElapsed(record, cooldown)`：在同一次 `compute` 里完成「冷却判定 + 整条替换 + 刷新签发时刻」；冷却未满返回 `false` 且不换码，调用方只在返回 `true` 时发信。并发重发最多只有一次能通过。

慢哈希在锁外完成，锁内只做身份比对与替换（短临界区），避免 PBKDF2 串行化所有验证请求。

- 否决：把哈希比较放进存储层（存储层承担密码学职责，职责混乱）。
- 否决：给每个邮箱单独加锁（需要额外锁表与清理，收益不明显）。

### D3 60 秒冷却采用「沉默成功」，常量两侧各自声明

冷却判定放在 `VerificationService`：先确认账号仍是 `EMAIL_UNVERIFIED`，再把「检查冷却 + 签发」交给 `issueIfCooldownElapsed` 原子完成；冷却期内不签发、不作废旧码，但仍返回统一 200。`VerificationProperties`（`@ConfigurationProperties(prefix = "app.auth.verification")`）承载 `codeTtl = 15m`、`resendCooldown = 60s`、`maxAttempts = 5`、`mailboxCapacity = 50`，写入 `application.yml`。

前后端无法共享代码常量，因此约定：两端各自声明 60（后端配置、前端 `lib/verification.ts` 的 `RESEND_COOLDOWN_SECONDS`），并在 `docs/specs/auth/core-contract.md` 的值表中登记；两侧单测分别断言 60，任何一侧改动都会红。

- 否决：响应里下发 `retryAfterSeconds`。规格要求 `data=null`，且该字段会泄露「这个邮箱刚才确实发过码」。
- 否决：冷却期内返回 429。同样泄露邮箱状态，且前端要额外处理一种失败。

### D4 邮件发送抽象 + dev-only 发件箱

- `VerificationMailSender` 接口：`send(String email, String code)`。
- `DevMailbox`（`@Component @Profile("dev")`）：实现发送，同时把 `{to, subject, body, sentAt}` 存入容量 50 的环形队列（超出丢最旧，读取按 `sentAt` 倒序）。
- `DevMailboxController`（`@RestController @Profile("dev")`）：`GET /api/dev/mailbox`，返回统一信封；非 dev 上下文没有该 Bean，Spring 自然回 404/40400。
- `NoopVerificationMailSender`（`@Profile("!dev")`）：只记一条不含验证码的固定日志。
- 前端不新增 `/api/dev/mailbox` 路由，`AUTH_MOCK=1` 下该路径仍由 Next 返回 404。

- 否决：把发件箱做成前端代理路由。会把仅限本地的调试通道带进前端构建产物，且跨源问题依旧。
- 否决：用日志充当发件箱。日志抓取脆弱，且违反「日志不得含明文」的规格。

### D5 验证端点复用全局异常出口

`VerificationController`（`/api/auth/verify`）声明 `@PostMapping(value = "...", consumes = MediaType.APPLICATION_JSON_VALUE)`：

- 表单编码 → Spring 抛 `HttpMediaTypeNotSupportedException` → 415/41500。
- 非法 JSON → `HttpMessageNotReadableException` → 400/40000。
- 非 POST → 405/40500。`OPTIONS` 显式映射到抛 `BusinessException(METHOD_NOT_ALLOWED)` 的方法：Spring 对未映射的 `OPTIONS` 会自己回 200 并带 Allow 头，绕过统一错误体。
- 三类都不带 `Set-Cookie`（控制器不返回任何 cookie 头）。

请求 DTO 用 Bean Validation 声明 `@NotBlank`、`@Email`、`@Pattern("\\d{6}")`；但「五类失败同形」不允许把「格式错误」与「码错误」分开：`VerificationService` 内部把所有失败收敛为同一个 `BusinessException(INVALID_PARAM, 固定文案)`，DTO 校验只用于结构性字段（缺失/空）。

### D6 注册触发签发，由控制器编排

`AuthController.register` 在 `authService.register(...)` 之后调用 `verificationService.issueIfEligible(email)`：内部重新查账号，仅 `EMAIL_UNVERIFIED` 才签发。这样：

- 已激活、已注销邮箱：响应不变，不发信；但同样执行一次 `verifyDummy` 等价慢哈希，否则注册接口可以按耗时枚举邮箱状态（与 `AuthService.register` 的既有口径一致）。
- 宽限期内重复注册：行为由 D2 的整条替换决定（发新码、旧码失效），与「重新签发使旧码失效」一致。

- 否决：让 `AuthService` 依赖 `VerificationService`。注册与验证是两个领域，混在一起会让 `AuthServiceRegisterTest` 的构造与断言变重；控制器编排更薄。
- 已知风险：注册路径没有冷却，同一邮箱可被反复注册触发发信。生产接入真实邮件前必须补限流（proposal 已把 IP 级限流列为 out of scope），本期 dev 发件箱不构成实际骚扰。

### D7 邮箱交接用 sessionStorage，读取即清

新增前端工具 `frontend/lib/verify-context.ts`：键名常量 + `rememberVerifyEmail(email)` + `takeVerifyEmail()`（读取后立即 `removeItem`）。

- 注册成功：`CredentialForm` 把 `onSuccess` 扩展为 `onSuccess(message, email)`，`RegisterForm` 写入后再跳 `/verify?message=...`。
- 未验证登录（403）：`CredentialForm` 在跳转前用本地校验结果里的 `email` 写入，不需新参数。
- `/verify` 客户端组件挂载时读取；读到就用它做请求体，读不到则渲染一个空邮箱输入项。

- 否决：把邮箱放 query。规格明确邮箱不得出现在地址栏。
- 否决：cookie 或全局上下文。多标签页会串号，且 cookie 会随请求自动携带，扩大暴露面。
- 代价：无痕模式/跨标签页会退化为手填邮箱——规格已把「缺少来源上下文」定义成允许的降级。

### D8 `/verify` 拆成「服务端壳 + 客户端表单」

`app/(auth)/verify/page.tsx` 保留服务端组件（metadata、`?message=` 原样展示、步骤说明），内嵌 `components/auth/verify-form.tsx`（`'use client'`）。表单职责：邮箱上下文、6 位输入、本地校验、提交（`AUTH_REQUEST_TIMEOUT_MS`）、结果分流、重发 60 秒倒计时。

- 成功：`router.push('/login?verified=1')`。
- 失败：原样展示响应体 `message`，保留输入。
- 网络失败/超时：固定中文提示，按钮恢复。
- 重发：成功后禁用并显示 60 秒倒计时；归零恢复可用且不自动重发。

`frontend/lib/verify-form.ts` 放纯函数与常量（`CODE_LENGTH = 6`、`RESEND_COOLDOWN_SECONDS = 60`、`validateVerificationInput`），便于单测；`lib/verification.ts` 只保留与后端共享口径的常量，避免两个文件写死两份 60。

- 否决：把倒计时放进 URL 或 localStorage。刷新后应重置，与登录锁定的既有做法一致。

### D9 登录页一次性提示复用既有模式

抽取 `frontend/lib/one-time-query.ts` 的 `useOneTimeQueryFlag(param, value)`：挂载时读一次、`router.replace` 移除参数、之后不再跟随。`LoginNotice` 改为复用它（行为不变，既有测试继续通过）；新增 `components/auth/verified-notice.tsx` 用同一 hook 处理 `verified=1`，在 `app/(auth)/login/page.tsx` 以 `Suspense` 挂载。

- 否决：把 `LoginNotice` 泛化成万能组件：首页是固定定位浮层、登录页是行内块，样式与位置差异大，共用 hook 已足够。

### D10 真实后端验证闭环 E2E

`tests/e2e/verification.real.spec.ts` 由 `playwright.real.config.ts`（`testMatch: '**/*.real.spec.ts'`）匹配，`AUTH_MOCK: ''` 启动前端。用例通过 Playwright `request` 直连 `http://localhost:8081/api/dev/mailbox` 取码（不经过前端），走注册 → 取码 → 确认 → 登录。

- 前置：`test.beforeAll` 探测 `/api/health`，并断言发件箱可读；不满足时抛明确错误。
- 取码策略：轮询「最新一封收件人等于本次注册邮箱」的邮件，避免受 50 封容量与其他用例影响；`workers: 1` 保证串行。
- 若会话变更尚未落地 `playwright.real.config.ts` 与 `test:e2e:real`，由本变更新建。

- 否决：让 mock 套件也断言激活成功：mock 不创建账号、不签发码，断言必然假。

### D11 激活用条件写回，避免覆盖并发重建的账号

`VerificationService.confirm` 成功消费验证码后不直接 `users.save(...)`，而是 `users.replaceIf(found, found.withStatus(ACTIVE, now))`：只有当前槽位的 `id` 仍等于确认请求开头读到的快照时才激活。

- 原因：超过宽限期的未验证账号被重新注册时，`AuthService.register` 会整条重建（新 id、新密码）；确认请求若持有旧快照，无条件写回会把新账号覆盖回旧密码并激活。
- 冲突时与其他失败同形：返回同一个 400/40000，不单独暴露「账号刚被重建」。
- 代价：验证码已被消费，用户需要重新获取；这是失败关闭（fail closed）的选择。

## Risks / Trade-offs

- [PBKDF2 使确认请求增加百毫秒级延迟，5 次上限内累计约半秒] → 验证是低频操作；慢哈希正是抗枚举的手段，接受。
- [单账号验证码存内存，重启即失效] → 用户可重新获取；本期无持久化需求，实施时在 README 中说明。
- [60 秒常量两侧各写一份，存在漂移] → 两侧单测断言 60，并在 `docs/specs/auth/core-contract.md` 值表登记；改动任一侧都会触发失败。
- [注册路径不受冷却限制，可被用来刷信] → 生产邮件通道不在本期；接入前必须补限流，已在 proposal 与本文件记录。
- [发件箱 50 封容量会挤掉并发用例的邮件] → `workers: 1`，用例按「最新一封收件人匹配」轮询，不依赖绝对序号。
- [sessionStorage 交接在无痕/跨标签页失效] → 规格定义的空邮箱输入项是兜底路径，页面仍可完成验证。
- [验证码明文进日志] → 发件箱外不发码；`Noop` 实现只记固定文案，隐私用例扫描日志断言无 6 位数字。

## Migration Plan

1. 后端先发布：新增验证码存储、服务与两个端点，注册路径追加签发。均为增量，既有接口响应不变。
2. 前端发布两个转发路由与新版 `/verify`；`/verify` 从只读说明页改为提交页是 **BREAKING**，需写入发布说明。
3. 回滚：前端回退 `/verify` 即可恢复说明页；后端新增端点可保留（不被调用即无副作用）。
4. 数据：内存码表与发件箱随进程重启清空；无迁移脚本。
