# Tasks

## 1. 验证码存储与配置

- [x] 1.1 新建失败测试 `backend/src/test/java/com/learn/app/auth/store/InMemoryVerificationCodeStoreTest.java`：重复签发只保留最新一条、`consume` 仅成功一次、`recordFailure` 第 5 次后作废、`lastIssuedAt` 随签发刷新；验证 `mvn -f backend/pom.xml test -Dtest=InMemoryVerificationCodeStoreTest` 失败
- [x] 1.2 新建 `backend/src/main/java/com/learn/app/auth/store/VerificationCodeRecord.java`、`VerificationCodeStore.java` 与 `InMemoryVerificationCodeStore.java`（`ConcurrentHashMap` + `compute`，替换与作废都是原子操作），验证 1.1 转绿
- [x] 1.3 新建失败测试 `backend/src/test/java/com/learn/app/auth/VerificationPropertiesTest.java`：从配置绑定出 `codeTtl=15m`、`resendCooldown=60s`、`maxAttempts=5`、`mailboxCapacity=50`；验证该测试失败
- [x] 1.4 新建 `backend/src/main/java/com/learn/app/auth/VerificationProperties.java`（record + 构造校验），在 `backend/src/main/resources/application.yml` 写 `app.auth.verification.*` 默认值并注册 `@ConfigurationProperties`，验证 1.3 转绿

## 2. 验证码领域服务（测试先行）

- [x] 2.1 新建失败测试 `backend/src/test/java/com/learn/app/auth/verification/VerificationServiceTest.java`：码为 6 位数字、15 分钟后失效、重新签发使旧码失效、第 5 次错误后正确码也失败、邮箱 trim+小写归一、未知/已注销/过期/已作废/错误码五类失败文案一致；验证 `mvn -f backend/pom.xml test -Dtest=VerificationServiceTest` 失败
- [x] 2.2 新建 `backend/src/main/java/com/learn/app/auth/verification/VerificationService.java`（复用 `PasswordService` 做哈希、注入 `VerificationCodeStore`/`UserStore`/`Clock`/`VerificationProperties`，所有失败收敛为同一个 `BusinessException`），验证 2.1 转绿

## 3. 邮件发送与 dev 发件箱

- [x] 3.1 新建失败测试 `backend/src/test/java/com/learn/app/auth/mail/DevMailboxTest.java`：容量达 50 后丢最旧、读取按发送时间倒序、每封含收件邮箱/正文/发送时刻、正文含 6 位码而日志不含码；验证该测试失败
- [x] 3.2 新建 `backend/src/main/java/com/learn/app/auth/mail/VerificationMailSender.java`、`DevMailbox.java`（`@Profile("dev")`）、`NoopVerificationMailSender.java`（`@Profile("!dev")`），验证 3.1 转绿
- [x] 3.3 新建失败测试 `backend/src/test/java/com/learn/app/controller/DevMailboxControllerTest.java`：`dev` 下 `GET /api/dev/mailbox` 返回 200 与倒序邮件；非 `dev` 上下文不存在该端点（404/40400）；验证该测试失败
- [x] 3.4 新建 `backend/src/main/java/com/learn/app/controller/DevMailboxController.java`（`@Profile("dev")`，统一信封返回 `data` 列表），验证 3.3 转绿

## 4. 验证端点与注册触发签发

- [x] 4.1 新建失败测试 `backend/src/test/java/com/learn/app/controller/VerificationControllerConfirmTest.java`：正确码 200 且无 `Set-Cookie`、激活后用原密码登录成功、五类失败同形 400/40000、表单编码 415/41500、非法 JSON 400/40000、GET 405/40500；验证该测试失败
- [x] 4.2 新建失败测试 `backend/src/test/java/com/learn/app/controller/VerificationControllerResendTest.java`：未知/已注销/已激活/未验证均 200 且 `data=null`、冷却内不新增邮件且旧码仍有效、冷却后换码、邮箱归一；验证该测试失败
- [x] 4.3 新建 `backend/src/main/java/com/learn/app/auth/dto/VerificationConfirmRequest.java`、`VerificationResendRequest.java` 与 `backend/src/main/java/com/learn/app/controller/VerificationController.java`（`POST /api/auth/verify/confirm`、`POST /api/auth/verify/resend`，`consumes=application/json`，不写任何 cookie 头），验证 4.1、4.2 转绿
- [x] 4.4 在 `backend/src/test/java/com/learn/app/controller/AuthControllerRegisterTest.java` 增加失败断言：全新邮箱注册后发件箱新增一封、已激活邮箱注册不新增；随后在 `AuthController.register` 调用 `verificationService.issueIfEligible(email)`，验证该测试转绿
- [x] 4.5 新建 `backend/src/test/java/com/learn/app/auth/verification/VerificationPrivacyTest.java`：注册/重发/确认响应体与捕获日志均不含 6 位明文，断言失败即修正实现；验证 `mvn -f backend/pom.xml test -Dtest=VerificationPrivacyTest` 通过

## 5. 前端验证端点转发

- [x] 5.1 新建失败测试 `frontend/app/api/auth/verify/confirm/route.test.ts`、`frontend/app/api/auth/verify/resend/route.test.ts`：POST 触发转发、`AUTH_MOCK=1` 时仍转发、GET/DELETE 返回 405/40500 且无 `Set-Cookie`；验证 `npm --prefix frontend run test:unit -- app/api/auth/verify` 失败
- [x] 5.2 新建两个 `route.ts`（复用 `forwardAuthRequest`；`methodNotAllowed` 取自 `frontend/lib/http.ts`，该文件缺失时一并创建），验证 5.1 转绿

## 6. `/verify` 页面

- [x] 6.1 新建失败测试 `frontend/lib/verification.test.ts` 与 `frontend/lib/verify-form.test.ts`：`CODE_LENGTH=6`、`RESEND_COOLDOWN_SECONDS=60`、邮箱格式与 6 位数字校验（含非数字、5 位、7 位）；验证该测试失败
- [x] 6.2 新建 `frontend/lib/verification.ts`（共享口径常量）、`frontend/lib/verify-form.ts`（校验纯函数）与 `frontend/lib/verify-context.ts`（`rememberVerifyEmail` / `takeVerifyEmail` 读取即清除），验证 6.1 转绿
- [x] 6.3 新建失败测试 `frontend/components/auth/verify-form.test.tsx`：成功跳 `/login?verified=1`、失败原样展示 `message` 且保留输入、本地校验不发请求、请求期间禁止重复提交、网络失败固定提示、重发成功进入 60 秒禁用倒计时且归零不自发；验证该测试失败
- [x] 6.4 新建 `frontend/components/auth/verify-form.tsx`（客户端表单，`AUTH_REQUEST_TIMEOUT_MS`、结果分流、倒计时），验证 6.3 转绿
- [x] 6.5 新建失败测试 `frontend/app/(auth)/verify/page.test.tsx`：内容含步骤/验证码输入/提交/重新发送/返回首页、可见文本与地址栏不含邮箱与状态字面量、`?message=` 原样展示、无上下文时渲染空邮箱项；验证该测试失败
- [x] 6.6 改写 `frontend/app/(auth)/verify/page.tsx` 为服务端壳并挂载表单，验证 6.5 转绿
- [x] 6.7 在 `frontend/components/auth/credential-form.test.tsx`、`register-form.test.tsx` 增加失败断言：403 与注册成功都会把邮箱写入 sessionStorage；随后改 `credential-form.tsx`（`onSuccess(message, email)`、403 分支写上下文）与 `register-form.tsx`（写入后跳转），验证测试转绿

## 7. 登录页验证成功提示

- [x] 7.1 新建失败测试 `frontend/components/auth/verified-notice.test.tsx` 与 `frontend/app/(auth)/login/page.test.tsx` 的提示断言：`verified=1` 显示并从地址栏移除、刷新不重复、`verified=0` 不显示、表单正常渲染；验证该测试失败
- [x] 7.2 新建 `frontend/lib/one-time-query.ts` 的 `useOneTimeQueryFlag` 并让 `frontend/components/auth/login-notice.tsx` 复用它，验证 `npm --prefix frontend run test:unit -- components/auth/login-notice.test.tsx` 保持通过
- [x] 7.3 新建 `frontend/components/auth/verified-notice.tsx`，在 `frontend/app/(auth)/login/page.tsx` 以 `Suspense` 挂载，验证 7.1 转绿

## 8. 真实后端验证 E2E 与文档

- [x] 8.1 新建 `tests/e2e/verification.real.spec.ts`：前置探测 `/api/health` 与发件箱；UI 注册新邮箱 → 轮询 `http://localhost:8081/api/dev/mailbox` 取最新一封匹配收件人的邮件 → 提交 6 位码 → 跳 `/login?verified=1` → 登录成功；另覆盖重发冷却不新增邮件
- [x] 8.2 确认 `playwright.real.config.ts` 的 `testMatch` 覆盖 `*.real.spec.ts` 且根脚本含 `test:e2e:real`（会话变更未落地时由本任务创建），验证 `npx playwright test --list --config playwright.real.config.ts` 列出全部真实套件（含新增的 `verification.real.spec.ts`）
- [x] 8.3 更新 `tests/e2e/README.md`（`dev` profile 启动、`AUTH_JWT_SECRET` ≥32 字节、发件箱直连 8081、容量 50、重启清空）与根 `README.md` 的指向，验证 `npm run test:e2e:real -- tests/e2e/verification.real.spec.ts` 按文档命令通过
- [x] 8.4 浏览器实机验证 `/verify` 与登录页提示：桌面 1280×720、移动 375×667 下检查本地校验、失败提示、重发倒计时与 `verified=1` 提示，截图保存为 `.tmp-verify/verify-desktop.png`、`.tmp-verify/verify-mobile.png`
- [x] 8.5 运行 `node .harness/gates/check.mjs` 与 `npx openspec validate --all --strict --no-interactive`，确认退出码均为 0

## Workflow follow-up

- 在 `backend/` 与 `frontend/` 子仓库分别提交并推送，再回顶层提交子模块指针。
- 评审无 Critical / High 问题后归档本变更。
