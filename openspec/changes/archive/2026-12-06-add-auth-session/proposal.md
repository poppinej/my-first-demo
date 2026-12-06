# Proposal

## Why

登录与注册的同源转发已经归档，但登录成功之后的会话链路仍是断头路：没有 `/api/auth/refresh` 与 `/api/auth/me` 路由，没有登录态账户区，没有登出，`/assistant` 对匿名用户直接开放。用户一旦刷新页面或 access token 到期，就会被当作未登录；前端与后端实际上只联通了「登录这一跳」。

现在补齐的成本最低：后端四个认证端点、前端代理、cookie 属性与错误码段位都已就绪，缺的是会话层编排。推迟的代价是每个新注册用户都停在未登录状态，`/assistant` 持续暴露给匿名访问，且后续每个业务页都要重复处理会话。

## What Changes

- 新增同源会话路由：`POST /api/auth/refresh`、`GET /api/auth/me`、`POST /api/auth/logout`，携带浏览器 `Cookie` 与 `X-Forwarded-Proto` 转发后端，原样回传状态码、响应体与全部 `Set-Cookie`。
- 首页顶部新增账户区：未登录显示指向 `/login` 的登录链接；已登录显示邮箱本地部分与「退出」；服务端不解析 token，无 `auth_token` 时不请求 `/me`，不同账号不共享渲染结果。
- `/assistant` 增加服务端门禁：凭证缺失或 `/me` 返回 401/403/423/502 时重定向 `/login?next=%2Fassistant`，SSR 不触发续期。
- 客户端请求遇 401 时单飞续期并只重放一次；登录、注册、验证码与登出的失败不触发续期。
- 后端新增 `POST /api/auth/logout`：任意凭证状态返回 200，清两枚 cookie，撤销 refresh 轮换链。
- 修改凭证清除口径：两枚同时清除只允许发生在续期失败路径与登出端点。
- 会话与登出端点在 `AUTH_MOCK=1` 下仍转发后端；mock 登录不产生已登录界面。
- 新增连接真实后端的会话 E2E 套件；mock 套件只覆盖未登录与页面分支。
- 同步 `docs/specs/auth/core-contract.md` 中登出与端点交付分工的过期表述。
- **BREAKING** `/assistant` 由匿名可访问改为登录后访问。

## Out of Scope

- 邮箱验证、密码重置、手机号与第三方登录。
- 多设备会话列表、单设备下线、RBAC、MFA、接口限流。
- OpenAPI 或前后端共享类型生成。
- 首页账户区的头像、昵称等资料展示（本期只显示邮箱本地部分）。

## Capabilities

### New Capabilities

- `account-session`: 登录态在首页、受保护页、退出与续期之间的贯通行为，含单飞续期与服务端凭证转发边界。

### Modified Capabilities

- `auth-api`: 新增登出端点，收紧业务端点的凭证清除口径。
- `auth-pages`: 失败响应不得清除凭证的边界扩展到续期失败与登出。
- `e2e-runtime`: 新增真实后端会话套件与启动前置文档要求。

## Impact

- `frontend/`：新增三个 Route Handler、首页账户区、`/assistant` 门禁、续期单飞与代理请求头搬运。
- `backend/`：`AuthController` 增加登出端点，续期链撤销与两枚清除型 cookie。
- 测试：前端单元测试与真实后端 E2E；`playwright.config.ts` 需支持 mock 与真实后端两套运行方式。
- 文档：`docs/specs/auth/core-contract.md`、`tests/e2e/README.md`、仓库根 README。
- 依赖与数据：不引入新依赖，沿用现有会话存储与 refresh 轮换链。
