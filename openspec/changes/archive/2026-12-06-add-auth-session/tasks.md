# Tasks

## 1. 后端登出端点（测试先行）

- [x] 1.1 新建失败测试 `backend/src/test/java/com/learn/app/auth/service/AuthServiceLogoutTest.java`：有效 refresh 登出后该链续期返回 401、空/未知 token 不抛异常、`locked` 账号也成功；验证 `mvn -f backend/pom.xml test -Dtest=AuthServiceLogoutTest` 因缺少 `logout` 而失败（保留 RED 记录）
- [x] 1.2 在 `backend/src/main/java/com/learn/app/auth/service/AuthService.java` 增加 `logout(String rawRefreshToken)`（空值直接返回，否则 `findByHash` → `revokeFamily`），验证 1.1 转绿
- [x] 1.3 新建失败测试 `backend/src/test/java/com/learn/app/controller/AuthControllerLogoutTest.java`：任意凭证 POST 返回 200/`code=0`/`data=null` 且携带两枚清除型 `Set-Cookie`；GET/PUT 返回 405/`code=40500` 且无 `Set-Cookie`；验证命令首次运行失败
- [x] 1.4 在 `backend/src/main/java/com/learn/app/controller/AuthController.java` 增加 `POST /logout`（复用 `cookies.clearedAccess/clearedRefresh`，不读账号状态），验证 1.3 转绿

## 2. 前端会话转发路由

- [x] 2.1 新建失败测试 `frontend/app/api/auth/refresh/route.test.ts`、`frontend/app/api/auth/me/route.test.ts`、`frontend/app/api/auth/logout/route.test.ts`：各自方法触发转发、其余方法 405/40500 且无 `Set-Cookie`、`AUTH_MOCK=1` 时仍转发；验证 `npm --prefix frontend run test:unit -- app/api/auth` 失败
- [x] 2.2 新建 `frontend/lib/http.ts` 的 `methodNotAllowed()`，并让 `frontend/lib/auth-mock.ts` 复用它；验证 `npm --prefix frontend run test:unit -- lib/auth-mock.test.ts` 保持通过
- [x] 2.3 新建三个 `route.ts`（`export const dynamic = 'force-dynamic'`，声明方法调 `forwardAuthRequest`，其余方法导出 405 处理器，均不 import `auth-mock`），验证 2.1 转绿
- [x] 2.4 在 `frontend/lib/auth-proxy.test.ts` 补两个用例：`X-Forwarded-Proto` 与 `Cookie` 被搬运；上游超时降级 502/50200 且无 `Set-Cookie`；验证该文件通过

## 3. 服务端会话读取与首页账户区

- [x] 3.1 新建失败测试 `frontend/lib/session.test.ts`：无 `auth_token` 时不发请求返回 `null`、`/me` 200 返回用户、401/403/423/502 均返回 `null`、上游 `Set-Cookie` 不进入返回值、两个不同 cookie 不共享结果；验证 `npm --prefix frontend run test:unit -- lib/session` 失败
- [x] 3.2 新建 `frontend/lib/session.ts` 实现 `getCurrentUser()`（`cookies()` 读取、`BACKEND_URL` 直连、5 秒超时、`cache: 'no-store'`），验证 3.1 转绿
- [x] 3.3 新建失败测试 `frontend/components/auth/account-bar.test.tsx`：未登录渲染 `/login?next=%2F` 的链接、已登录渲染邮箱本地部分、可见文本不含 `@` 与 token；验证该测试失败
- [x] 3.4 新建 `frontend/components/auth/account-bar.tsx`（服务端展示）与 `frontend/components/auth/logout-button.tsx`（`POST /api/auth/logout`，成功 `router.refresh()` 或按 `redirectOnSuccess` 跳 `/`，失败显示「退出失败，请稍后再试」且不删 cookie），验证 3.3 转绿
- [x] 3.5 在 `frontend/app/page.tsx` 的 `<HomeShell>` 之前接入 `<AccountBar user={await getCurrentUser()} nextPath="/" />`，验证 `npm --prefix frontend run test:unit -- app/page.test.tsx components/auth` 通过

## 4. `/assistant` 服务端门禁

- [x] 4.1 新建失败测试 `frontend/app/assistant/page.test.tsx`：无 cookie、`/me` 返回 401/403/423/502 均重定向 `/login?next=%2Fassistant`；`/me` 200 渲染对话界面且不出现重定向；验证该测试失败
- [x] 4.2 新建 `frontend/components/assistant/assistant-client.tsx`（接管原占位 UI，保留 `'use client'`），改写 `frontend/app/assistant/page.tsx` 为服务端门禁并渲染 `AccountBar`（`nextPath="/assistant"`），验证 4.1 转绿
- [x] 4.3 检索 `frontend/app`、`frontend/lib`、`frontend/components` 中不存在 token 解码/载荷提取（如 `atob(`、`jwt`、`split('.')`），验证 `npm --prefix frontend run typecheck` 通过

## 5. 客户端单飞续期

- [x] 5.1 新建失败测试 `frontend/lib/session-client.test.ts`：401 → 续期 200 → 原请求重放恰好一次；续期 401 不重放；三个并发 401 只发一次续期；`refreshOn401: false` 时完全不调用续期；验证该测试失败
- [x] 5.2 新建 `frontend/lib/session-client.ts` 实现 `sessionFetch`（模块级进行中 promise、只重放一次、结束即清空且不缓存失败），验证 5.1 转绿
- [x] 5.3 让 `frontend/components/auth/logout-button.tsx` 改用 `sessionFetch(..., { refreshOn401: false })`，在 `frontend/components/auth/account-bar.test.tsx` 补「登出 401 不触发续期」断言，验证该测试通过

## 6. 真实后端会话 E2E 与文档

- [x] 6.1 新建 `playwright.real.config.ts`（`testMatch: '**/*.real.spec.ts'`，`webServer.env` 显式 `AUTH_MOCK: ''` 与 `BACKEND_URL`），在根 `package.json` 增加 `test:e2e:real`，验证 `npx playwright test --list --config playwright.real.config.ts` 能列出用例
- [x] 6.2 新建 `tests/e2e/session.real.spec.ts`：前置探测 `http://localhost:8081/api/health`；种子账号登录 → 首页显示邮箱本地部分 → `/assistant` 放行 → 登出回未登录 → 匿名访问 `/assistant` 被重定向；验证 `npm run test:e2e:real -- tests/e2e/session.real.spec.ts` 通过（需 `dev` profile 后端）
- [x] 6.3 在 `tests/e2e/auth-pages.spec.ts` 增加 mock 套件断言：未登录首页显示 `/login?next=%2F`，mock 登录后仍显示登录链接（不冒充已登录）；验证 `npx playwright test tests/e2e/auth-pages.spec.ts` 在后端未启动时通过
- [x] 6.3a 适配既有 mock 用例：`tests/e2e/auth-pages.spec.ts` 的 `next` 用例改用非受保护路径 `/health`；`tests/e2e/ai-assistant.spec.ts` 重命名为 `tests/e2e/ai-assistant.real.spec.ts`，加真实后端登录前置，保留全部断言；验证 mock 套件（`npx playwright test`）在后端未启动时通过
- [x] 6.4 更新 `tests/e2e/README.md`（真实套件命令、`dev` profile、`AUTH_JWT_SECRET` ≥32 字节、`BACKEND_URL`、不要设置 `AUTH_MOCK`）与根 `README.md` 的指向，验证文档中的命令可直接复制执行
- [x] 6.5 浏览器实机验证会话闭环：桌面 1280×720 与移动 375×667 下检查首页账户区、登录后渲染、`/assistant` 门禁与退出，截图保存为 `.tmp-verify/session-desktop.png`、`.tmp-verify/session-mobile.png`
- [x] 6.6 运行 `node .harness/gates/check.mjs` 与 `npx openspec validate --all --strict --no-interactive`，确认退出码均为 0

## Workflow follow-up

- 在 `frontend/` 子仓库提交并推送，再回顶层提交子模块指针。
- 评审无 Critical / High 问题后归档本变更。
