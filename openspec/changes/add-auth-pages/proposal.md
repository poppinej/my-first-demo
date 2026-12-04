# 提案：注册与登录前端页面（mock 优先）

## Why

`docs/specs/auth/core-contract.md` 已把「状态到状态码的映射」「双 token 的 cookie 口径」「三码三动作的客户端约定」全部定稿（34 个 Scenario，无待定项），但代码侧一条都不存在：`backend/` 没有 auth 端点，`frontend/` 没有登录页，`/api/auth/refresh` 是 404。契约目前只是一份无法被验证的承诺。

先做页面而不是先做后端，是因为契约里最容易被误实现的恰好是**前端那一半**：401/403/423 三态如何分流、注册成功为什么不能提示「该邮箱已注册」、锁定倒计时凭什么不清理凭证。这三条一旦被错误实现，后端做得再对也验收不过。

推迟的代价是具体的：`core-contract.md` 的 34 个 Scenario 全部处于「不可执行」状态，任何后续 auth 单元（注册后端、邮箱验证、续期）都会各自重新发明一遍前端口径，三份实现互相不一致。

## What Changes

- 新增 `/login` 页面：邮箱 + 密码，仅以 `application/json` 提交，按响应状态分流到 200 / 400 / 401 / 403 / 423 五条路径
- 新增 `/register` 页面：邮箱 + 密码（无「确认密码」字段），成功后进入登录态并跳 `/verify`，**不存在**「该邮箱已注册」这一类文案分支
- 新增 `/verify` 页面：邮箱验证引导页，作为 403 的落点；本期不含验证码输入
- 登录成功后除跳转外，还在首页内容区上方显示一条**一次性**登录成功提示（`?login=success`，展示后从地址栏移除），否则用户回到首页看不到任何“登录已生效”的痕迹
- 三个页面共用页头「返回首页」入口，沿用 AI 助手页的既有做法
- 新增同源 mock 端点 `frontend/app/api/auth/{login,register}/route.ts`，由环境变量 `AUTH_MOCK=1` 开启；未开启时返回统一错误体而非猜测性放行
- 新增前端表单校验与错误归一化的共享模块，使「服务端 `message` 原样展示」成为唯一文案来源
- **不做**（Out of Scope）：
  - 后端 `users` 表、`user_refresh_tokens` 表、真实登录/注册端点、JWT 签发与校验
  - 401 静默续期与单飞机制（契约 §3.6 的 refresh 链）
  - 邮箱验证码输入、完成验证端点、重发验证
  - 首页导航入口（登录/注册链接）与首页其余区块的任何改动；登录成功提示以外的首页元素不得变化
  - 登录态判定与重定向：已持有 `auth_token` 时访问 `/login`、`/register` 仍渲染表单，不做跳转
  - 密码重置、注销、资料编辑
  - 把 mock 换成真实后端转发（留给后续 change，届时只改 route handler 内部，页面零改动）
  - 按 `core-contract.md` §1.3 开启后端 `allowCredentials` 与前端 `credentials:'include'`：同源代理下不成立，本期不做也不需要（详见 design 的「与 core-contract.md 的一致性」）

## Capabilities

### New Capabilities

- `auth-pages`：以邮箱 + 密码为主的登录、注册与验证引导页面的可观察行为，包含表单提交口径、失败分流、抗枚举文案约束，以及 mock 端点的启用边界。

### Modified Capabilities

无。`ui-foundation` 与 `frontend-shell` 的要求不被改动：前者只约束组件基座与设计变量，后者不枚举路由清单；三个新页面复用既有组件，不改变既有页面的可观察行为。

`homepage-shell` 亦无需修改：登录成功提示由 `app/page.tsx` 作为 `<HomeShell>` 的兄弟节点渲染（与现有 `<AiEntry>` 同位置），不进入六插槽，六插槽的顺序与空插槽骨架行为保持不变。该提示的可观察行为归属 `auth-pages`，因为它是登录流程的结果而不是首页骨架的职责。

## Impact

- 代码：`frontend/app/login/`、`frontend/app/register/`、`frontend/app/verify/`、`frontend/app/api/auth/`、`frontend/lib/`、`frontend/components/` 下的表单、错误处理与登录提示模块，以及 `frontend/app/page.tsx` 的一行装配；不改 `backend/`
- 依赖：不引入任何新依赖（不引入 MSW，不引入表单库）
- 契约关系：本次在 `auth-pages` 规格中首次定义「注册/登录的请求字段、400 的字段级错误形状、密码长度规则」三项空白。这三项一旦定义即绑定后续后端实现，`core-contract.md` 明确将其列为范围外，因此不构成对该文档的修订；后续后端 change MUST 照此实现
- 验证方式：单元测试（Vitest + Testing Library）覆盖本地校验、五条响应分支、网络失败与超时；E2E（Playwright，`tests/e2e/`）在真实浏览器中经 mock 端点验证三态分流、cookie 属性（含 `Secure` 按环境取值）、非 POST 请求不生效与「无已注册提示」
- 运行时风险：`AUTH_MOCK` 误开等于假登录。默认关闭，E2E 的 `webServer.env` 显式注入，且未开启时端点返回统一错误体而非放行
