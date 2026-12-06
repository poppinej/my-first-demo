# Design

## Context

动机见 `proposal.md` 的 Why。影响实现方式的现状如下：

- 同源转发已归档：`frontend/app/api/auth/login|register/route.ts` 复用 `frontend/lib/auth-proxy.ts` 的 `forwardAuthRequest`，已搬运 `Cookie`、`Content-Type`、`X-Forwarded-Proto`，5 秒超时降级 502/50200，并逐条回传 `Set-Cookie`。
- 后端 `AuthController` 已有 register（不签发）、login、refresh（失败清两枚）、me（401 只清 access）；`AuthService.refresh` 是单锁原子轮换，重放撤销整链。**没有 logout**。
- 后端无 Spring Security 过滤链，凭证只从 cookie 读取；`Secure` 由 `X-Forwarded-Proto` 决定（`AuthCookies.isSecureRequest`）。
- 前端 `HomeShell` 只有六个内容插槽（hero/platformNav/opsCards/cityTopicFilter/hotPosts/topAttractions），**没有 header 插槽**；首页已是动态渲染（读取 `searchParams`）。
- `app/assistant/page.tsx` 目前是 `'use client'` 本地占位，无任何服务端校验。
- Playwright 仅一个配置：`AUTH_MOCK=1`、只拉起 Next（3000 端口）、`workers: 1`。

## Goals / Non-Goals

**Goals:**

- 会话闭环：首页可见账户区、退出、`/assistant` 门禁、客户端单飞续期。
- 保持「浏览器只与自身同源通信；服务端只转发不解析」的边界。
- mock 套件在没有后端时仍可独立通过，且不会伪装出已登录态。

**Non-Goals:**

- 多设备会话、单设备下线、RBAC、MFA、后台静默续期。
- 让前端读取或解码 token；`HomeShell` 插槽契约调整。
- 新增 Cookie 之外的凭证载体或新的存储后端。

## Decisions

### D1 会话端点不受 `AUTH_MOCK` 影响

`/api/auth/refresh`、`/api/auth/me`、`/api/auth/logout` 三个 Route Handler 不 import `auth-mock`，直接调用 `forwardAuthRequest`。

- 理由：mock 下发的 `mock-*` cookie 不是后端可校验凭证。若 mock 也返回假会话，就会出现「界面已登录、后端不认」的分裂，掩盖真实联调缺陷。
- 否决：在 mock 内存里维护会话状态。需要复制轮换、撤销与状态机语义，成本高于收益，且会随生产实现漂移。

### D2 SSR 直连后端 `/me`，浏览器走同源路由

新增 `frontend/lib/session.ts` 的 `getCurrentUser()`：服务端用 `cookies()` 读 `auth_token`，直接 `fetch(BACKEND_URL + '/api/auth/me')`（`cache: 'no-store'`、5 秒超时），不经过自身 HTTP 路由。浏览器侧统一请求同源 `/api/auth/me`，cookie 自然携带。

- 理由：Next 服务端组件内回环请求自身需要推导 origin，在 dev（3000）与生产端口/代理下都不可靠；直接复用 `lib/api.ts` 的 `BACKEND_URL` 与既有错误处理更简单。
- 否决：SSR 用绝对 URL 调自身 Route Handler；否决：前端解码 JWT 判断登录态（与「服务端不解析凭证」冲突，也感知不到 `locked`/`deleted`）。
- 规则：无 `auth_token` 直接返回未登录，不发请求；任何非 200 一律降级；上游 `Set-Cookie` 不搬运（Node fetch 本就不会写浏览器 cookie，代码里显式丢弃以便测试断言）。

### D3 单飞续期只在浏览器侧启用，SSR 永不续期

新增 `frontend/lib/session-client.ts`：`sessionFetch(input, init)` 遇 401 时调用 `POST /api/auth/refresh`，成功后重放原请求恰好一次。模块级 `let refreshing: Promise<boolean> | null` 让并发 401 共享同一次续期，完成即置空、失败不缓存。`init.refreshOn401 === false` 时不触发续期。

- 理由：SSR 发生续期会把匿名访问变成写操作，且 Edge/RSC 内回写 cookie 复杂；规格明确「SSR 不续期」。
- 否决：middleware 统一续期。需要 path 白名单、Edge 运行时访问后端与 cookie 回写，风险高于收益。
- 否决：续期结果缓存到内存。重放的 token 属于同一代凭证，缓存会让后续独立 401 复用旧结果；只共享「同一时刻进行中」的请求。
- 本期消费方：`logout-button.tsx` 以 `refreshOn401: false` 调用（登出失败不得续期）；续期分支由 `session-client.test.ts` 覆盖，作为后续业务页的统一入口。

### D4 登出由后端撤销，前端不碰 cookie

- `AuthService.logout(String rawRefreshToken)`：token 为空直接返回；否则按哈希查记录并 `revokeFamily`，未知 token 同样静默返回。
- `AuthController` 新增 `POST /api/auth/logout`：不读账号状态，无条件 200 + `data=null`，同时下发 `cookies.clearedAccess/clearedRefresh`。
- 前端 `logout-button.tsx` 只发请求，不写 `document.cookie`。
- 否决：前端删除 cookie。HttpOnly 读不到，且会绕过 refresh 撤销，留下仍可轮换的凭证链。
- 否决：要求有效 access 才允许登出。access 过期即无法登出，与「任意凭证状态 200」冲突。

### D5 账户区放在首页组合层，不改插槽契约

`app/page.tsx` 在 `<HomeShell>` 之前渲染 `<AccountBar user={...} nextPath="/" />`。`AccountBar` 为服务端组件（只做展示），「退出」拆为客户端 `logout-button.tsx`。

- 理由：给 `HomeShell` 增加 header 插槽会改变公共布局契约，牵动既有首页几何断言与六个区块的 E2E。
- 显示口径：`email.slice(0, email.indexOf('@'))`，不渲染完整邮箱、不渲染状态字面量。
- 缓存：`cookies()` 已使页面动态；`getCurrentUser` 仍显式 `no-store`，并用单测断言两个 cookie 不会共享结果。
- 退出成功：首页 `router.refresh()` 重跑服务端渲染；受保护页 `router.replace('/')`。失败：保持登录展示 + 固定提示「退出失败，请稍后再试」。

### D6 `/assistant` 用页面级门禁，客户端 UI 拆出

`app/assistant/page.tsx` 改为服务端组件：`getCurrentUser()` 为 `null` 时 `redirect('/login?next=%2Fassistant')`；通过后渲染 `<AccountBar>` 与 `<AssistantClient />`。原占位交互整体移入 `components/assistant/assistant-client.tsx`（保留 `'use client'`）。

- 否决：middleware 拦截。需要维护 path 白名单，规格只要求 `/assistant` 一个页面。
- 否决：客户端 `useEffect` 拉 `/me` 再决定渲染。会先闪现受保护内容。
- 注意：`redirect()` 依赖抛出 `NEXT_REDIRECT`，`try/catch` 只包 `fetch`，不得包住 `redirect`。
- 匿名重定向使用字面量 `%2Fassistant`，与会话层拼装保持一致，便于 E2E 精确断言。
- 布局：视口高度由页面 wrapper（`flex h-dvh flex-col`）持有，`AssistantClient` 根降为 `flex min-h-0 flex-1`。账户区占约 44px 文档流，若对话区仍自己 `h-dvh`，总高会超出视口——该回归由真实 E2E 的「输入区贴底」「视口收缩」断言捕获；结果：组件单测改断言 `flex-1`/`min-h-0`，页面单测断言 wrapper 的 `h-dvh`。

### D7 三个 Route Handler 复用现有转发语义

`app/api/auth/{refresh,me,logout}/route.ts`：声明的方法调用 `forwardAuthRequest`；其余方法统一返回 405/40500 且不带 `Set-Cookie`。抽 `methodNotAllowed()` 到 `frontend/lib/http.ts`，`auth-mock.ts` 改为复用，避免会话路由反向依赖 mock 模块。

`forwardAuthRequest` 已满足「搬运 Cookie/Content-Type/X-Forwarded-Proto、5 秒超时 502、逐条回传 Set-Cookie」，其余行为保持不变；`auth-proxy.test.ts` 补齐 `X-Forwarded-Proto`、超时与请求体三类用例作为回归保护。

- **GET/HEAD 不得携带 body**：转发改为 `method === 'GET' || method === 'HEAD' ? undefined : await request.text()`。真实 `fetch` 对 GET/HEAD 带 body 直接抛 `TypeError`，会被统一 catch 转成 502——本轮验收用 `page.request.get('/api/auth/me')` 实测到 502/50200，而此前浏览器从未调用该路由，所以一直没暴露。mock 掉 `fetch` 的单测看不到这个约束，故新增断言 `init.body === undefined`。

### D8 真实后端 E2E 用独立 Playwright 配置

新增 `playwright.real.config.ts`：`testMatch: '**/*.real.spec.ts'`，其余与主配置一致；`webServer.env` 显式设置 `AUTH_MOCK: ''`（`isMockEnabled()` 只认 `'1'`）与 `BACKEND_URL`，不依赖 PowerShell 行内环境变量（`VAR=1 cmd` 在 PowerShell 不可用）。根 `package.json` 增加 `test:e2e:real`。

- 前置探测：用例前置（`test.beforeEach`）请求 `http://localhost:8081/api/health`，失败时抛出明确错误，满足「前置未满足要报告，而不是随机失败」。不用 `test.beforeAll`：它只能拿到 worker 级夹具，拿不到 test 级的 `request`。
- 否决：在主配置里加 project。两套 webServer 的环境变量不同，容易把 mock 环境泄漏进真实套件。

### D9 文档与契约同步

`tests/e2e/README.md` 增加真实套件的启动命令、`dev` profile、`AUTH_JWT_SECRET` ≥32 字节、`BACKEND_URL` 与「不要设置 AUTH_MOCK」；根 `README.md` 指向该文件。`docs/specs/auth/core-contract.md` 的登出条目已在本变更的 spec 阶段同步，实施时只做一次核对。

## Risks / Trade-offs

- [首页因读取 cookie 变为动态渲染，失去静态缓存] → 首页本就读取 `searchParams`，已是动态渲染；匿名无 cookie 时不发 `/me`，成本只有一次 cookie 读取。
- [单飞 promise 在 dev 热更新时被重置，可能并发两次续期] → 后端刷新是轮换语义，第二次用旧 refresh 会被判重放并撤销整链。缓解：只共享「进行中」的请求；续期成功后不缓存，后续 401 必然是新一代 token，重走一次即可。
- [SSR 与浏览器对登录态短暂不一致] → access 过期时 SSR 显示未登录，浏览器可续期恢复。规格明确 SSR 不续期，这是可接受降级。
- [`X-Forwarded-Proto` 在新路由漏传，导致生产 cookie 丢失 `Secure`] → 三个路由全部复用 `forwardAuthRequest`，并由 `auth-proxy.test.ts` 覆盖该请求头。
- [单飞续期本期只有测试覆盖，缺少真实消费方] → 以 `sessionFetch` 作为后续业务页的唯一会话入口，`logout-button` 以 `refreshOn401: false` 先接入，避免死代码；`session-client.test.ts` 固化行为。
- [真实 E2E 依赖本机后端与 dev 种子] → 前置探测 + README 命令；mock 套件不依赖后端。
- [账户区占用文档流，`/assistant` 总高超出视口] → 视口高度上提到页面 wrapper，对话区只占剩余高度；真实 E2E 的贴底与视口收缩断言守住该边界（首轮真实运行即暴露了 44px 溢出）。
- [真实套件与 mock 套件抢 3000 端口] → 两套配置均 `reuseExistingServer: true`；真实文档明确要求先停掉 mock 前端，否则会话用例会明确失败而非静默通过。
- [单测 mock 掉 fetch 会掩盖非法请求构造] → GET/HEAD 携带 body 在真实 fetch 下直接抛错、被降级成 502；转发层单测必须断言 `init`（方法、body、请求头），真实 E2E 再抽查无 cookie 的 `/me` 必须得到 401。

## Migration Plan

1. 后端先发布 `POST /api/auth/logout`：纯新增端点，对既有调用方无影响。
2. 前端发布三个 Route Handler、账户区与 `/assistant` 门禁；`/assistant` 从匿名可访问改为登录后访问是唯一 **BREAKING**，需写入发布说明。
3. 回滚：前端回退到不含账户区与门禁的版本即可恢复匿名访问；后端 logout 可保留（无副作用）。
4. 数据：全部为内存存储，无迁移脚本；重启即清空。
