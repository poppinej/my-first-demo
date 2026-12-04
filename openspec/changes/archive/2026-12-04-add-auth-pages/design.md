# 设计：注册与登录前端页面（mock 优先）

## Context

见 `proposal.md` — Why。技术现状决定了方案边界：

- `frontend/` 是 Next.js 16 App Router + React 19 + Tailwind 4，已装 shadcn/ui 组件（button / input / card / skeleton / select / scroll-area / textarea），单元测试为 Vitest + Testing Library，E2E 为顶层 `tests/e2e/` 的 Playwright（`webServer` 以 `next dev -p 3000` 拉起）
- `frontend/lib/api.ts` 是后端地址的唯一出口，业务代码不出现地址字面量；现有 `request()` 只做 GET 解包，不支持自定义 method / headers / cookie
- `backend/` 没有任何 auth 端点，`WebConfig` 的 `allowCredentials(false)` 明确关闭了跨源凭证
- 契约 `docs/specs/auth/core-contract.md` 规定了 cookie 属性、状态码语义与三码三动作，但不定义注册/登录的请求字段

## Goals / Non-Goals

**Goals:**

- 三个页面（`/login`、`/register`、`/verify`）可在浏览器中独立跑通五条响应分支，不依赖后端
- mock 与真实后端在页面代码视角完全同形：页面只认识同源 `/api/auth/login`、`/api/auth/register`
- 把「服务端 `message` 是唯一文案来源」做成结构性保证，而不是靠每个页面自觉

**Non-Goals:**

- 不实现 401 静默续期与单飞（契约 §3.6 的 refresh 链）
- 不实现登录态守卫、受保护路由、SSR 读取登录态
- 不实现真实后端转发；本次 mock 端点即未来的转发锚点
- 不改动 `backend/`、不改动任何 `homepage-*` 行为

## Decisions

### D1：用同源 Route Handler 做 mock，而不是 MSW 或纯 Playwright 拦截

`frontend/app/api/auth/login/route.ts` 与 `.../register/route.ts` 在 `AUTH_MOCK=1` 时返回固定响应并下发两枚 cookie。

- 为什么不是 MSW：需要新增依赖，且 service worker 拦截与将来的同源代理路径需要额外对齐；本项目对新增依赖有明确门槛
- 为什么不是纯 `page.route()`：那样 `localhost:5173/login` 在自己浏览器里点不通，只能靠 E2E 验证，与「前端 UI 变更必须浏览器实际验证」冲突
- 为什么路由要放在同源：避开 `allowCredentials(false)`、跨源预检与 `credentials: 'include'`，cookie 直接落在前端源上

### D2：页面只依赖同源路径，不直连 `8081`

页面调 `/api/auth/login`；将来接后端时把 route handler 的「未开启」分支换成转发即可，页面零改动。

- 否决方案 A：浏览器直连 `localhost:8081`。否决理由：要改 `backend/WebConfig` 的 `allowCredentials`，且 mock 阶段就要处理跨源，把风险提前
- 否决方案 C：页面内写死 fetch 到后端 + 测试里 mock。否决理由：页面与 mock 各自演化，接后端时页面必须改

### D3：mock 由 `AUTH_MOCK` 显式开关，默认关闭，未开启返回 404

未开启时返回 HTTP 404 与 `code=40400` 的统一错误体，不下发 cookie。否决「未开启时转发到后端」：本 change 不含转发实现，静默 501/转发都会掩盖「后端未就绪」这一事实。

### D4：文案唯一来源是响应体 `message`

页面不建立 `code → 文案` 映射表，只做状态分流（401 / 403 / 423 / 400 / 其他），文案一律取自 `message`。

- 这是抗枚举的结构性保证：只要不按 `code` 生成文案，「账号不存在」与「密码错误」在 UI 上就不可能分叉
- 否决方案：前端按 `code` 维护文案表。否决理由：后端将来新增 `code` 或调整措辞时，前端会静默显示过期文案，且极易多写出一句「该邮箱未注册」

### D5：首次定义 `400` 的字段级错误形状为 `data.fields[{field, message}]`

`api-convention` 只要求「`data` 中包含该字段名与对应的错误原因」，未定形状。本 change 定形状并写入规格，后续后端 MUST 照此实现。

- 备选：`data.errors` / `data.violations` / 直接 `{email: "..."}`。选 `fields` 数组的理由：数组能保持顺序、能容纳重复字段、能与 `FieldViolation`（后端已存在同名类）语义对应，且不含嵌套层级

### D6：密码规则 8–64 字符，不做组合要求

否决「必须含大小写 + 数字 + 符号」：组合规则会把可枚举的强度要求变成前端文案分支，且与抗枚举目标无益；长度下限已覆盖主要风险。规则在登录与注册两页共用同一实现。

### D7：`/register` 不设「确认密码」字段

与契约「注册只收邮箱与密码」1:1 对齐，请求体不出现第三个键。已否决「确认密码纯前端校验」：多一个不发送的字段，会让请求体与表单结构产生偏差，且密码管理器体验更差。

### D8：`next` 只允许站内相对路径

判定规则：以单个 `/` 开头、不以 `//` 开头、不含 `://`、不含反斜杠、不含控制字符（`\u0000`–`\u001F`、`\u007F`），且用固定占位 origin 解析后仍同源；任一不满足回落 `/`。控制字符不是过度防御：URL 解析器会先剥掉 `\n` / `\t`，`/\n/example.com` 因此等价于 `//example.com`，是已被复现的开放重定向。这道校验写在共享模块里以便单测覆盖。

### D9：`423` 倒计时用客户端定时器递减，不自动重试

初始值取 `data.retryAfterSeconds`（非正整数时按 900 兜底但不在 spec 中承诺）；每秒递减；归零解锁。倒计时仅用于展示，不作为授权依据（契约 6 节已承认其精度受时钟偏差影响）。

### D10：不引入表单库，用受控组件 + 纯函数校验

校验逻辑放在 `frontend/lib/` 的纯函数里（`validateCredentials`、`resolveNextPath`、`normalizeApiFailure`），组件只做状态编排。否决 `react-hook-form` + `zod`：为两个字段引入两个依赖不划算，且纯函数更好单测。

### D11：错误状态模型为「字段错误映射 + 表单级错误 + 锁定剩余秒数」三件套

```
formState = {
  fieldErrors: { email?, password? },
  formError: string | null,     // 401 / 403 / 423 / 未知 / 网络
  lockRemaining: number | null  // 非 null 即处于锁定倒计时
}
```

`data.fields` 中无法匹配的条目落到 `formError` 的补充区而不丢失（对应规格的「未匹配到字段」场景）。

### D12：三个页面共用 `(auth)` 路由组布局提供页头

`frontend/app/(auth)/layout.tsx` 提供统一页头与「返回首页」链接，三个页面只写表单主体。否决「每个页面各写一遍页头」：违反既有 AI 助手页的做法，且三处文案易漂移。

### D13：mock 的五个分支由固定邮箱触发

集中在 mock 模块顶部声明，E2E 通过改输入命中分支，无需重启服务：

| 输入 | 响应 |
|---|---|
| 其余合法邮箱 + 任意合法密码 | 200 / `code=0` + 两枚 cookie |
| 密码为 `wrongpass` | 401 / `40100` |
| 邮箱为 `unverified@example.com` | 403 / `40300` |
| 邮箱为 `locked@example.com` | 423 / `42300`，`data.retryAfterSeconds=900` |
| 邮箱为 `invalid@example.com` | 400 / `40000`，`data.fields=[{field:"email",message:"邮箱格式不正确"}]` |

这张表是 mock 的实现细节，不进规格；规格只约束响应形态与 cookie 属性。

### D14：登录成功的可见反馈用一次性 URL 标记，而非登录态读取

登录成功后，仅当解析出的目标为 `/` 时，跳转到 `/?login=success`；首页渲染一个客户端组件读取该参数并显示提示，挂载时用 `router.replace` 删除该参数（保留 `city` / `topic` 等其余参数）。

- 为什么不用登录态判定：那需要 `/me` 与 SSR 读 cookie，会把“登录态守卫”提前拉进本 change（见 proposal 的 Out of Scope）
- 为什么不用 `sessionStorage`：一个只活一次的标志写入存储后会残留，而 URL 参数在清理后自然归零；且标志不属凭证，不撞“凭证不落存储”的约束
- 为什么仅在目标为 `/` 时附带：其他目标（如 `/assistant`）没有消费方，附带只会留下脏参数
- 否决方案：首页服务端根据 cookie 显示用户邮箱。否决理由：需要读 `HttpOnly` cookie 与 `/me`，且会在 URL 与页面同时暴露账号信息，与抗枚举风格不一致
- 实现约束：组件放在 `components/auth/login-notice.tsx` 并在 `app/page.tsx` 作为 `<HomeShell>` 的兄弟节点渲染（与 `<AiEntry>` 同位置），不进入六插槽；`useSearchParams` 需要 Suspense 边界，装配时用 `<Suspense>` 包裹以免构建期报静态渲染错误
- 代价：该提示只能证明“刚才从登录页跳回来”，不能证明“当前已登录”（刷新即消失）。这是刻意的范围边界，不是缺陷

### D15：网络失败单列一支，不并入四态

`normalizeApiFailure` 对无 `code` 的失败（连接失败、超时、响应非 JSON）返回独立类型 `kind: 'network'`，文案固定且不参与 401/403/423 分支。否决“当作未知 `code` 处理”：那样会把“后端没起来”显示成后端返回的错，排查时把人往错方向带。

### D16：mock 成功响应 `data` 固定为 `null`，不内联用户对象

契约 §3.2 提到过“注册/登录成功响应中的 user 部分”，但展示用户信息需要 DTO 白名单、字段约束与 `/me` 配套，本 change 不做。若现在放任 mock 回一个 `user`，页面会依赖一个没有规格依据的数据形状，接后端那天就坏。将来要显示用户信息，另起 change 走 `/me`。

### D17：mock 只导出 POST，其余方法显式返回 405

`GET`、`PUT`、`PATCH`、`DELETE` 都显式导出并共用同一个 405 处理器。Next 对未导出的方法虽然也回 405，但响应体为空，而规格要求「405 + 统一错误体」；靠框架默认行为等于把规格交给版本差异。契约 S22 的“状态变更接口不使用 GET、GET 不修改任何状态”在 mock 层也要成立，否则 E2E 无法验证这条。

### D18：`Secure` 按环境取值，不在本地强行加

本地 `http://localhost` 加 `Secure` 会让浏览器直接丢弃 cookie，开发环境将完全无法登录。因此：http 环境不加、HTTPS 环境必须加，由实现按协议判断；规格只约束可观察的 `Set-Cookie` 属性。

### D19：密码遮蔽与 `autocomplete` 写进规格

契约通篇在防凭据泄漏，却没提“输入框不要把密码显示成明文、也别让浏览器存错位置”。这两项都是外部可观察且易被写错的行为，因此作为 Requirement 固定：密码项必须遮蔽，登录页 `current-password`、注册页 `new-password`、邮箱 `username`。

### D20：把“不读 token”“refresh 不随业务请求”变成可断言项

两条都由 `HttpOnly` 与 `Path` 在机制上保证，但在规格里仍显式写出并配断言。原因：一旦有人为了“方便”把 cookie 改成非 `HttpOnly` 或把 `Path` 改成 `/`，页面功能看上去毫无影响，只有规格与测试会叫。

### D21：不做“已登录访问 `/login` 重定向”

需要读登录态才能做，而本期明确不做 `/me` 与登录态守卫。因此规格反向约束：即使带着有效 `auth_token`，`/login`、`/register` 也必须正常渲染表单。这样后续加守卫时，必然要改规格，不会静默改变行为。

### D22：客户端超时用 `AbortController`，不依赖 fetch 自己抛 `TimeoutError`

规格要求「请求超过客户端超时阈值仍未返回」时回到可用状态，但没有框架会自动施加超时。因此：表单在发起请求时建 `AbortController`，设 `AUTH_REQUEST_TIMEOUT_MS` 截止定时器，超时后 `abort()`，异常无 `code` 因而落回唯一的网络提示支路。

- 定时器必须覆盖响应体读取，而不只包住 `fetch`：响应头到达后 body 卡住同样属于「未返回」
- 否决「让调用方传 `signal`」：页面只关心「提交」一件事，超时属于表单自己的责任
- 测试不能用「mock 主动抛 `TimeoutError`」代替：那只能证明异常被归类，证不了超时机制存在；需让请求保持 pending 再推进时间

### D23：卸载后丢弃迟到响应

提交中用户可能点「返回首页」离开。此时成功响应不能再 `push`，403 也不能再跳 `/verify`。实现上用组件挂载标记判断：失效后既不更新状态也不导航。

- 不选「卸载时 abort 请求」：两类手段互补，但 abort 不能覆盖「响应已到、回调尚未执行」的窗口，标记判断能
- 代价：已发出的请求仍会跑完，不过是多一次服务端调用

### D24：注册成功的 `message` 经 `?message=` 传给 `/verify`

规格要求「只展示响应体的 `message` 并跳转 `/verify`」。验证页是另一个路由，因此把 `message` 作为查询参数传递，页面以 `role="status"` 原样展示，无参数时回落现有固定说明。

- 否决 `sessionStorage`：跨路由的一次性数据落存储会把「展示文案」变成需要清理的状态，且与 D14 「标志不落存储」一致
- 否决「提交页先显示再跳转」：`message` 停留时长无论多短，用户都可能看不到，测试也无法稳定断言
- 约束：`message` 可能进浏览器历史，因此只有服务端返回的公开文案可以走这个通道；不得用它传邮箱或任何账号状态（与验证页「不暴露邮箱与状态」的约束一致）

### D25：400 的 `formError` = 顶层 `message` + 未匹配字段文案

规格 L58 要求「任一失败响应原样展示 `message`」，L91 要求未匹配字段不得丢失。两条同时满足的做法是并列拼接（`；` 分隔），而不是二选一。先前实现用未匹配文案覆盖了顶层 `message`，属于实现偏差，不是规格歧义。

## Risks / Trade-offs

- **`AUTH_MOCK` 误开等于假登录** → 默认关闭；未开启返回 404；E2E 在 `webServer.env` 显式注入；上线前把该变量列入部署检查
- **`400` 的 `data.fields` 形状是首次定义，会绑定后端** → 写入 `auth-pages` 规格；后续后端 change 的 proposal MUST 引用本条，避免各写一套
- **mock 分支靠固定邮箱，与真实后端语义无关** → 集中声明 + 注释；E2E 只依赖这五个输入，不散落到断言文案里
- **倒计时受后台标签页节流影响，显示值可能与真实剩余不符** → 仅作展示；规格已禁止把倒计时作为授权依据，也禁止归零后自动重试
- **本 change 不含 401 单飞，将来接真实后端时缺一层** → 状态模型已把 401 独立成支路，后续 change 只需在 401 分支插入续期器，不需要重排页面结构
- **`/verify` 不携带邮箱与状态** → 有意为之（抗枚举）；代价是用户无法在页面上确认「信发给了哪个邮箱」，若产品后续要求显示，需先解决「不回显邮箱也能自证」的设计问题
- **一次性提示只能证明“刚登录过”，不能证明“当前已登录”** → 刷新即消失，且用户可手改 `?login=success` 自欺；这只是过渡反馈，真实登录态由后续 change（`/me` + 登录态守卫）取代
- **URL 参数清理会触发一次历史记录替换** → 用 `router.replace` 而非 `push`，避免“返回”回到带参数的地址；清理时保留 `city` / `topic`，否则会把筛选条件一起抹掉
- **mock 的 405 与将来代理层可能不一致** → 真实后端未映射方法时 Spring 默认也是 405；若将来在同源路径上加转发，代理必须显式拒绝非 POST，否则 GET 会被转发上去并可能返回 200
- **本地禁用 `Secure` 与生产要求相反** → 部署时必须强制 HTTPS；否则 cookie 带不上 `Secure`，降级攻击下会被明文回传
- **倒计时不跨页面刷新** → 仅在内存中计时；刷新后提示消失，用户可再次提交并再次收到 423。行为可接受（服务端仍拦截），但如果产品要求“刷新后仍显示剩余锁定时长”，需服务端提供查询锁定状态的接口，属范围外
- **`autocomplete` 只是提示** → 浏览器与密码管理器可能忽略；规格只约束属性存在，无法约束实际自动填充行为
- **共享表单组件**：`CredentialForm` 承担字段、校验、提交与五条分支，`LoginForm` / `RegisterForm` 只决定成功去向；后续改文案或新增分支只改一处
- `components/ui/*` 统一从 `cn` 包（`cn@0.5.2`，shadcn 的类名合并库）取 `cn`，`lib/utils.ts` 只是再导出；不是缺陷，无需修正

## 与 `core-contract.md` 的一致性

本 change 逐条对照过契约的 34 个 Scenario，结论分三类，均已在规格中落位：

- **契约明确划在范围外、由本规格首次定义**：注册/登录请求字段、400 的字段级错误形状、密码长度 —— 见 proposal 的“契约关系”，不构成对契约的修订
- **契约的架构假设在本 change 下不成立**：契约 §1.3 要求后端 `allowCredentials=true` 且前端 `credentials:'include'`，并以“SSR 手动转发 cookie”为前提。本 change 走 Next 同源 Route Handler，请求不出同源，**这两条 CORS / SSR 要求本期作废，将来也不需要补**；若后续改为浏览器直连 8081，则必须恢复这两条，属于架构级变更，需另写 ADR
- **契约要求但本 change 不实现**：401 单飞续期、`/me`、受保护路由守卫。已在 proposal 的 Out of Scope 与本文 D1 记录；其中“401 不清除 refresh”的约束因为登录页当场会遇到，已提前落进规格，不等后续 change

## Migration Plan

- 部署：三个页面与两个 mock 端点全部是新增文件，无数据迁移、无既有路由改动
- 回滚：删除 `frontend/app/(auth)/`、`frontend/app/api/auth/`、`frontend/lib/auth*`、`frontend/components/auth/` 与对应测试，并移除 `app/page.tsx` 中的 `<LoginNotice />` 装配即可；不需要回滚后端或数据库
- 兼容性：既有 `/`、`/health`、`/assistant` 的可观察行为不变；`ui-foundation` 与 `frontend-shell` 的规格不需要修改
- 向后衔接：真实后端就绪后另起 change，把 route handler 的「未开启」分支替换为转发，并补 401 单飞；届时本规格不变

## Open Questions

- `/verify` 是否需要携带 `?next=` 以在完成验证后回跳原页面。这属于邮箱验证单元，不影响本 change 的规格与任务分解，届时如需要应作为规格变更提出
