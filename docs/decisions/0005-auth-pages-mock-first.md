# ADR-0005：认证页面以同源 mock 端点先行

- 状态：已采纳
- 日期：2026-12-04
- 决策者：项目维护者

## 背景

`docs/specs/auth/core-contract.md` 已定义 cookie 属性、状态码语义与三码三动作，但 `backend/` 尚无任何认证端点，`WebConfig` 也关闭了跨源凭证。前端若要等后端就绪才能验证登录/注册页，会把「页面行为」与「后端实现」两条风险串在一起；一旦出问题，很难判断是页面分流错了还是后端返回错了。

## 决策

我们决定：页面先对接 Next.js 同源 Route Handler 提供的 mock 端点，用 `AUTH_MOCK` 开关控制启用，后端起好后再把这个端点换成转发实现。

具体做法：

- `frontend/app/api/auth/login/route.ts` 与 `register/route.ts` 只在 `AUTH_MOCK=1` 时工作，否则返回 `404/40400`；两者只导出 `POST`，其余方法 405。
- 五个分支由固定触发值驱动（`wrongpass`、`unverified@example.com`、`locked@example.com`、`invalid@example.com`、其他合法邮箱），分支表集中在 `frontend/lib/auth-mock.ts`。
- 成功响应写入两枚 `HttpOnly` cookie：`auth_token`（`Path=/`，900s）与 `refresh_token`（`Path=/api/auth/refresh`，604800s），`Secure` 按请求协议决定；响应体 `data` 固定 `null`。
- `400` 的字段级错误形状定为 `data.fields[{field, message}]`；`423` 用 `data.retryAfterSeconds` 驱动倒计时。
- 登录成功的可见反馈不依赖读取登录态：成功后跳 `/` 并附带 `?login=success`，首页据此显示一次性提示，随即用 `replace` 抹掉该参数。
- `next` 参数只接受站内相对路径（单个 `/` 开头、不以 `//` 开头、不含 `://` 与反斜杠），否则回落 `/`。
- 契约 §1.3 的 `allowCredentials` / `credentials:'include'` 与「SSR 手动转发票据」两条要求，在「浏览器只与同源 Route Handler 通信」的架构下**本期作废，将来也不需要补**。

## 备选方案与取舍

| 方案 | 优点 | 代价 | 为什么未采纳 |
| --- | --- | --- | --- |
| 等后端端点就绪再做页面 | 无 mock 代码 | 页面与后端风险耦合，排障无法定位 | 前端可观察行为本就独立于后端实现，规格已经把它写清 |
| 用 MSW 在浏览器里拦请求 | 不打到服务端，测试态可控 | 只能覆盖前端测试，E2E 与手测拿不到真实 `Set-Cookie` | 本 change 的验收重点是 cookie 属性与状态码分流，必须在真实 HTTP 下观察 |
| 浏览器直连 8081 并开启 CORS 凭证 | 少一层代理 | 需要后端配合 `allowCredentials`、端口与环境矩阵、SSR 转发票据 | 同源 Route Handler 不需要任何跨源配置，也不会把凭证暴露给第三方源 |
| mock 成功内联 `user` 对象 | 省一次 `/me` | 依赖一个没有规格依据的数据形状 | 展示用户信息需要 DTO 白名单与 `/me` 配套，另起 change |

## 后果

**正面**

- 三个页面（`/login`、`/register`、`/verify`）可在无后端时跑通全部五条分支，E2E 与手测都能拿到真实 cookie。
- 规格把「请求字段、400 形状、密码规则」首次定死，后续后端按此实现即可，不会各写一套。
- 抗枚举由结构保证：文案只取响应体 `message`，前端没有 `code → 文案` 表。

**负面 / 需要承担的代价**

- mock 端点与真实后端必须保持同一形状；将来替换成转发时，这份形状就是验收清单。
- `AUTH_MOCK` 未设置时页面提交会拿到 `404/40400`，本地手测需要记得开启（已在 README 与 `proposal.md` 写明）。
- 倒计时只活在组件内，刷新即归零；这与规格一致，但用户可能感知为「锁定时长不可信」。

**触发重新评估的条件**

- 后端提供真实登录/注册端点，需要把 Route Handler 换成转发实现时
- 需要显示登录用户信息（引入 `/me`）时
- 认证改为跨源直连后端，需要恢复契约 §1.3 的 CORS 与 SSR 转发票据时

## 关联

- 规格：`openspec/specs/auth-pages/spec.md`（归档后生成）
- 变更：`openspec/changes/add-auth-pages/`
- 上游契约：`docs/specs/auth/core-contract.md`
- 设计：`openspec/changes/add-auth-pages/design.md`
