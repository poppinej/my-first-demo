# 任务

## 1. 共享纯函数（表单校验、跳转解析、错误归一化）

- [x] 1.1 新建 `frontend/lib/auth-form.test.ts`（环境 jsdom），断言：`validateCredentials` 对空邮箱、缺 `@`、无域名、` user@example.com `（应 trim 后通过）、7 位密码、8 位密码、64 位密码、65 位密码的返回；运行 `npm --prefix frontend run test:unit -- auth-form` 确认失败（RED）
- [x] 1.2 新建 `frontend/lib/auth-form.ts` 导出 `validateCredentials` 与 `EMAIL_MAX_LENGTH = 254`、`PASSWORD_MIN_LENGTH = 8`、`PASSWORD_MAX_LENGTH = 64`，让 1.1 通过（GREEN）
- [x] 1.3 在 `frontend/lib/auth-form.test.ts` 追加 `resolveNextPath` 用例：`undefined`、`''`、`/`、`/assistant`、`//evil.com`、`https://evil.com`、`/a\b`，期望前四项原样或回落 `/`、后三项回落 `/`；确认失败
- [x] 1.4 在 `frontend/lib/auth-form.ts` 实现 `resolveNextPath`，让 1.3 通过
- [x] 1.5 在 `frontend/lib/auth-form.test.ts` 追加 `normalizeApiFailure` 用例：401/40100、403/40300、423/42300（含 `data.retryAfterSeconds=900`）、400/40000（含 `data.fields` 两项，其中一项 `field` 为 `unknown`）、未知 `code`、网络异常（`ApiError` 无 `code`），断言返回的 `kind`、`fieldErrors`、`formError`、`lockRemaining`；确认失败
- [x] 1.6 在 `frontend/lib/auth-form.ts` 实现 `normalizeApiFailure` 与类型 `AuthFormFailure`，让 1.5 通过

## 2. mock 端点（同源 Route Handler）

- [x] 2.1 新建 `frontend/app/api/auth/login/route.test.ts`：未设置 `AUTH_MOCK` 时 POST 返回 404 且 `code=40400`、无 `Set-Cookie`；设置 `AUTH_MOCK=1` 时合法请求返回 200 且 `code=0`、两个 `Set-Cookie` 头齐备且均不含 `Secure`、响应体 `data` 为 `null` 且键集合仅 `code`/`message`/`data`；确认失败（若 vitest 默认环境无法加载 Next 运行时，在 `frontend/vitest.config.ts` 为 `**/route.test.ts` 指定 `environment: 'node'` 后重跑）
- [x] 2.2 新建 `frontend/lib/auth-mock.ts`：集中声明五个分支的邮箱/密码触发值、`{code,message,data}` 响应体、两枚 cookie 的构造（`HttpOnly`、`SameSite=Lax`、`Path`、`Max-Age`），并导出 `isMockEnabled()`
- [x] 2.3 新建 `frontend/app/api/auth/login/route.ts` 的 `POST`：`isMockEnabled()` 为假时返回 404/40400，为真时按分支表返回，让 2.1 通过（GREEN）
- [x] 2.4 在 `frontend/app/api/auth/login/route.test.ts` 追加分支断言：`wrongpass` → 401/40100；`unverified@example.com` → 403/40300；`locked@example.com` → 423/42300 且 `data.retryAfterSeconds=900`；`invalid@example.com` → 400/40000 且 `data.fields` 含 `email`；非 `application/json` → 400/40000 且无 `Set-Cookie`；GET → 405 且无 `Set-Cookie`；四个失败分支均不包含对 `auth_token` / `refresh_token` 的清除型 `Set-Cookie`；确认失败后实现分支，使测试通过
- [x] 2.5 新建 `frontend/app/api/auth/register/route.test.ts`，断言注册成功与登录成功同形（200、`code=0`、两枚 cookie 属性一致、响应体不含 token 值）；确认失败
- [x] 2.6 新建 `frontend/app/api/auth/register/route.ts` 复用 `auth-mock.ts`，让 2.5 通过
- [x] 2.7 人类检查点：`AUTH_MOCK=1 npm --prefix frontend run dev` 后用 `Invoke-WebRequest` 分别请求两个端点，确认未开启时 404、开启时两个 `Set-Cookie` 头可见，再进入页面开发

## 3. `(auth)` 布局、登录页与登录成功提示

- [x] 3.1 新建 `frontend/app/(auth)/layout.test.tsx`：渲染布局后能按可访问名称查到指向 `/` 的「返回首页」链接，且子节点被渲染；确认失败
- [x] 3.2 新建 `frontend/app/(auth)/layout.tsx`：页头 + 「返回首页」链接 + 内容容器（沿用 `app/assistant/page.tsx` 的页头结构与样式），让 3.1 通过
- [x] 3.3 新建 `frontend/components/auth/login-form.test.tsx`，mock `global.fetch`，断言：按名称「邮箱」「密码」可查到输入项且密码项为 `type="password"`；登录页密码 `autocomplete="current-password"`、邮箱 `autocomplete="username"`；空值与 7 位密码提交时不发请求且就地提示；合法提交为 `POST` + `application/json` 且请求体恰好两个键；请求未返回时按钮 `disabled` 且连点两次只发一次请求；确认失败（RED）
- [x] 3.4 新建 `frontend/components/auth/login-form.tsx`（受控组件 + `validateCredentials`），仅实现传输与防重复提交，让 3.3 通过
- [x] 3.5 在 `login-form.test.tsx` 追加分支断言：401 后页面不跳转且两个输入项原值保留、显示响应 `message` 原文；400 的 `data.fields` 落到邮箱项并具备 `aria-describedby` 指向 `role="alert"` 元素、`unknown` 字段落表单级区；403 触发 `router.push('/verify')` 且未调用任何清除 cookie 的 API；423 显示剩余秒数、按钮禁用、倒计时归零后按钮恢复且未自动重发；200 后 `router.push` 收到 `resolveNextPath` 的结果，目标为 `/` 时为 `/?login=success`、目标为 `/assistant` 时原样且不带 `login` 参数；fetch 抛错与超时均显示固定提示、输入项保留、按钮恢复可用且不跳转；卸载重新挂载后不再显示倒计时；确认失败
- [x] 3.6 在 `login-form.tsx` 实现五条分支与倒计时（`setInterval`，卸载时清理），让 3.5 通过
- [x] 3.7 新建 `frontend/app/(auth)/login/page.tsx` 与 `frontend/app/(auth)/login/page.test.tsx`：页面渲染出登录表单与页面标题，测试通过
- [x] 3.8 新建 `frontend/components/auth/login-notice.test.tsx`（mock `next/navigation` 的 `useSearchParams` 与 `useRouter`）：`login=success` 时渲染提示且容器带 `role="status"`，文本不含 `@` 与 token 字样；渲染时 `router.replace` 被调用且入参保留 `city=beijing`、移除 `login`；`login` 缺失或为 `failed` 时不渲染提示且不调用 `replace`；确认失败（RED）
- [x] 3.9 新建 `frontend/components/auth/login-notice.tsx`（`'use client'`）：读 `login`，命中 `success` 时显示提示并在挂载后调 `router.replace` 清理参数，让 3.8 通过（GREEN）
- [x] 3.10 在 `frontend/app/page.tsx` 用 `<Suspense>` 包裹 `<LoginNotice />` 并放在 `<AiEntry />` 旁，运行 `npm --prefix frontend run test:unit -- page` 与 `-- home-shell` 确认既有断言仍通过
- [x] 3.11 人类检查点：浏览器打开 `/login`，用 `wrongpass`、`unverified@example.com`、`locked@example.com`、`invalid@example.com` 与普通邮箱各走一次；普通邮箱登录后确认落地 `/?login=success` 立刻变为 `/`、提示可见且刷新后消失（桌面 1280x720 与移动 375x667）

## 4. 注册页

- [x] 4.1 新建 `frontend/components/auth/register-form.test.tsx`，mock `fetch`：表单内可输入项恰好两项（无「确认密码」）；合法提交请求体恰好 `email` 与 `password`；成功响应后 `router.push('/verify')`；连续两次提交（普通邮箱与已注册邮箱的相同响应）呈现文本完全一致；渲染结果不含「已注册」「已被使用」「邮箱存在」；确认失败（RED）
- [x] 4.2 新建 `frontend/components/auth/register-form.tsx`，复用 `login-form` 的状态编排与 `normalizeApiFailure`，仅把成功跳转改为 `/verify`，让 4.1 通过（GREEN）
- [x] 4.3 新建 `frontend/app/(auth)/register/page.tsx` 与 `page.test.tsx`：页面渲染出注册表单且无确认密码项；密码项为 `type="password"` 且 `autocomplete="new-password"`、邮箱 `autocomplete="username"`，测试通过
- [x] 4.4 人类检查点：浏览器打开 `/register` 提交普通邮箱，确认跳 `/verify` 且页面上没有任何「已注册」类措辞

## 5. 验证引导页

- [x] 5.1 新建 `frontend/app/(auth)/verify/page.test.tsx`：页面含验证步骤说明文案、指向 `/` 的返回首页链接；不含任何 `input`、不含「重新发送」按钮；渲染文本不含 `@` 与 `locked`、`deleted`、`email_unverified`；确认失败
- [x] 5.2 新建 `frontend/app/(auth)/verify/page.tsx` 让 5.1 通过
- [x] 5.3 人类检查点：浏览器直接访问 `/verify`，确认说明文案可读、返回首页可达（键盘 Tab + Enter），移动视口无横向滚动

## 6. E2E（真实浏览器）

- [x] 6.1 修改 `playwright.config.ts` 的 `webServer` 增加 `env: { ...process.env, AUTH_MOCK: '1' }`，运行 `npx playwright test` 确认既有 39 条用例仍全绿（测试配置变更，不改产品行为）
- [x] 6.2 新建 `tests/e2e/auth-pages.spec.ts`：登录成功跳 `/` 且 `context.cookies()` 中两枚 cookie 的 `httpOnly`、`path`、`sameSite` 与 `expires` 符合规格；`?next=/assistant` 跳转；401 停留并保留输入；423 倒计时按钮禁用；403 跳 `/verify`；400 展示字段错误；注册成功跳 `/verify` 且页面无「已注册」措辞；三页「返回首页」键盘可达；`/api/auth/login` 响应体不含 token 值；登录后首页出现一次性提示且地址栏中 `login` 参数已移除、刷新后提示不再出现；GET `/api/auth/login` 返回 405 且浏览器不新增 cookie；登录后首页请求的 `Cookie` 头不含 `refresh_token`；已登录页面 `document.cookie` 中读不到两枚 token；携带 `auth_token` 直接打开 `/login` 仍渲染表单不跳转；倒计时进行中刷新页面后提示消失且未自动提交
- [x] 6.3 运行 `npx playwright test tests/e2e/auth-pages.spec.ts`，全部通过；若有失败先判定是用例缺陷还是实现缺陷，修复后重跑并把结论写进本次会话
- [x] 6.4 浏览器验证补全：分别以 3000 与 5173 端口打开三个页面，桌面 1280x720 与移动 375x667 各截一张，确认无横向溢出、倒计时可见、错误居中可读；未设置 `AUTH_MOCK` 时确认提交后呈现统一错误体而非白屏

## 7. 门禁、决策记录与提交

- [x] 7.1 运行 `npm --prefix frontend run lint` 与 `npm --prefix frontend run typecheck`，全部通过
- [x] 7.2 运行 `npm --prefix frontend run test:unit`，全量单测通过
- [x] 7.3 运行 `node .harness/gates/check.mjs`，退出码为 0
- [x] 7.4 运行 `openspec validate --all --strict`，无错误与警告
- [x] 7.5 新建 `docs/decisions/0005-auth-pages-mock-first.md`，记录五项决定：同源 mock 端点与 `AUTH_MOCK` 开关、`data.fields[{field,message}]` 形状、`next` 站内白名单、登录成功用一次性 `?login=success` 做可见反馈（而非读取登录态）、契约 §1.3 的 CORS / SSR 要求在本架构下作废；并在 `docs/decisions/README.md` 补索引行
- [x] 7.6 在 `frontend/` 子仓库提交并推送 `main`，确认 `git -C frontend status` 干净
- [x] 7.7 回顶层提交子模块指针（`git add frontend`）与本次 change 文档，确认 `git status` 中 `frontend` 不再显示改动

## 8. 评审修复（代码评审发现的规格偏差）

- [x] 8.1 `resolveNextPath` 增加控制字符拒绝与同源解析兜底：`/\n/example.com`、`/\t/example.com`、`/\r/example.com` 均回落 `/`；先写用例确认失败（RED）
- [x] 8.2 `readJsonBody` 改为按分号前媒体类型严格比较：`text/plain; profile=application/json` 返回 400 且不下发 cookie，`application/json; charset=utf-8` 仍通过；确认失败（RED）
- [x] 8.3 共享表单增加客户端超时：`AUTH_REQUEST_TIMEOUT_MS` 截止后中止请求，走固定网络提示并恢复按钮；用 pending fetch + 假定时器断言（RED）
- [x] 8.4 共享表单在卸载后丢弃迟到响应：成功与 403 两条路径均不得再跳转；确认失败（RED）
- [x] 8.5 注册成功把响应体 `message` 经 `?message=` 传给 `/verify` 并在该页以 `role="status"` 原样展示，无参数时回落固定说明；确认失败（RED）
- [x] 8.6 两个 mock 端点显式导出 `PUT`/`PATCH`/`DELETE` 并复用 405 处理器，断言均为 405 + 统一错误体且无 `Set-Cookie`；确认失败（RED）
- [x] 8.7 400 含未知字段时保留顶层 `message`（与未知字段文案并列展示），更新对应单测预期；确认失败（RED）
- [x] 8.8 跑 `npm --prefix frontend run lint`、`typecheck`、`test:unit`、`npx playwright test`，以及 `node .harness/gates/check.mjs`，全部通过；浏览器复核 `/register` 成功后 `/verify` 显示服务端文案

## Workflow follow-up

- 评审通过且无 Critical / High 问题后，用 `openspec archive add-auth-pages` 归档，并确认 `openspec/specs/auth-pages/spec.md` 已生成
- 后续 change（真实后端转发 + 401 单飞）必须引用本 change 定义的 `data.fields` 形状与 `next` 白名单，不得另立新形状
