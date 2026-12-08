# auth-pages Specification

## Purpose

让访客在浏览器中完成邮箱 + 密码的注册与登录，并按服务端返回的状态码分流到正确的下一步，同时保证界面本身不会泄漏账号是否存在。

## Requirements

### Requirement: 登录表单的字段与本地校验

系统 SHALL 在 `/login` 提供邮箱与密码两个必填输入项。提交前 SHALL 去除邮箱首尾空白；邮箱不满足基本格式（含 `@` 与域名部分）或密码长度不在 8–64 之间时 MUST NOT 发起请求，并在对应输入项就地提示。邮箱大小写 MUST NOT 在前端被改写。

#### Scenario: 邮箱格式不合法

- **WHEN** 用户在邮箱项输入不含 `@` 的文本并提交
- **THEN** 不发起任何网络请求，邮箱输入项旁出现可读的格式提示

#### Scenario: 密码长度不合法

- **WHEN** 用户输入 7 位密码并提交
- **THEN** 不发起任何网络请求，密码输入项旁出现长度提示

#### Scenario: 邮箱首尾空白被去除

- **WHEN** 用户输入 ` user@example.com ` 并提交合法密码
- **THEN** 请求体中的邮箱为去除首尾空白后的 `user@example.com`，且大小写保持用户输入

#### Scenario: 合法输入发起提交

- **WHEN** 用户输入合法邮箱与 8 位以上密码并提交
- **THEN** 页面发起一次登录请求

### Requirement: 登录请求仅以 JSON 提交

系统 SHALL 以 `POST` 与 `Content-Type: application/json` 提交登录请求，请求体 MUST 只含 `email` 与 `password` 两个键。MUST NOT 使用表单默认编码（`application/x-www-form-urlencoded`）提交。

#### Scenario: 提交形态

- **WHEN** 用户提交合法的登录表单
- **THEN** 请求方法为 POST，`Content-Type` 为 `application/json`，请求体恰好包含 `email` 与 `password`

#### Scenario: 不从 URL 传递凭证

- **WHEN** 用户提交登录表单
- **THEN** 请求 URL 与其 query string 中不含邮箱以外的凭证信息，也不含密码

### Requirement: 提交期间防重复提交

在登录或注册请求返回之前，系统 SHALL 禁用提交按钮并显示处理中状态，MUST NOT 因用户重复点击或重复回车发出第二个请求。

#### Scenario: 快速重复点击

- **WHEN** 请求尚未返回时用户连续点击提交按钮两次
- **THEN** 只发出一次请求，提交按钮在处理期间为禁用状态

### Requirement: 失败文案以服务端 message 为唯一来源

任一失败响应中，系统 SHALL 原样展示响应体的 `message` 文本。MUST NOT 由前端按 `code` 拼装或改写面向用户的错误文案，MUST NOT 追加可区分「账号不存在」与「密码错误」的补充说明。

#### Scenario: 401 显示服务端原文

- **WHEN** 登录请求返回 HTTP 401 与 `code=40100`、`message` 为某段文本
- **THEN** 页面显示的错误文本与该 `message` 逐字一致，不含前端自造的补充句子

#### Scenario: 未知错误码不生成新文案

- **WHEN** 登录请求返回一个前端未特殊处理的 `code`
- **THEN** 页面仍只显示响应体的 `message`，不出现前端自造的兜底措辞

### Requirement: 网络失败与超时的表现

当请求因连接失败、超时或响应体不是合法 JSON 而失败时，系统 SHALL 在表单级错误区显示一条固定的中文提示，MUST NOT 将其归入 400/401/403/423 任一分支，MUST NOT 清空已输入内容或跳转。

#### Scenario: 连接失败

- **WHEN** 请求因后端不可达而抛出异常
- **THEN** 表单级错误区出现固定提示，邮箱与密码输入项保留原值

#### Scenario: 请求超时

- **WHEN** 请求超过客户端超时阈值仍未返回
- **THEN** 显示同一固定提示，提交按钮恢复可用

#### Scenario: 响应体不是 JSON

- **WHEN** 响应状态为 200 但响应体不是合法 JSON
- **THEN** 显示同一固定提示，页面不出现未捕获异常

### Requirement: 400 的字段级错误落到对应输入项

当响应为 HTTP 400 且 `data.fields` 为非空数组时，系统 SHALL 把每项的 `message` 显示在 `field` 所指输入项旁；`field` 无法匹配任一输入项时，该项 SHALL 显示在表单级错误区。响应体顶层的 `message` SHALL 同时出现在表单级错误区，MUST NOT 因存在 `data.fields` 而被丢弃。

#### Scenario: 匹配到字段

- **WHEN** 响应 `data.fields` 为 `[{ "field": "email", "message": "邮箱格式不正确" }]`
- **THEN** 该文案显示在邮箱输入项旁，且通过无障碍属性与该输入项关联

#### Scenario: 未匹配到字段

- **WHEN** 响应 `data.fields` 中的 `field` 不等于 `email` 或 `password`
- **THEN** 该文案显示在表单级错误区，页面不出现未捕获异常

#### Scenario: 顶层 message 与字段错误同时呈现

- **WHEN** 响应 400 且同时带有顶层 `message` 与 `data.fields`
- **THEN** 表单级错误区包含顶层 `message`，字段级文案仍显示在对应输入项旁

### Requirement: 401 保留输入并停留原页

收到 HTTP 401 时，系统 SHALL 保留用户已输入的邮箱与密码、停留在当前页面，MUST NOT 清空表单、MUST NOT 跳转。

#### Scenario: 凭证错误后再次尝试

- **WHEN** 登录返回 HTTP 401 与 `code=40100`
- **THEN** 页面停留在 `/login`，邮箱与密码输入项仍保留原值，错误提示可见

### Requirement: 失败响应不得清除凭证

收到 HTTP 400、401、403、423 任一失败响应时，前端 MUST NOT 主动清除任何 cookie、MUST NOT 跳转到登录页；mock 端点在这些分支上 MUST NOT 返回清除任一 cookie 的 `Set-Cookie`。清除凭证只允许发生在续期端点的失败路径与登出端点。

#### Scenario: 401 后凭证仍在

- **WHEN** 登录返回 HTTP 401
- **THEN** 浏览器中已有的 cookie 未被删除，页面未跳转

#### Scenario: 锁定与未验证不清凭证

- **WHEN** 登录分别返回 423 与 403
- **THEN** 两次响应后的浏览器 cookie 集合与请求前一致

#### Scenario: mock 分支不下发清除指令

- **WHEN** 检查 mock 的 400、401、403、423 响应的头部
- **THEN** 不存在把 `auth_token` 或 `refresh_token` 置为空值或 `Max-Age=0` 的 `Set-Cookie`

#### Scenario: 续期失败由服务端清除

- **WHEN** `/api/auth/refresh` 返回 HTTP 401
- **THEN** 两枚清除型 `Set-Cookie` 来自该响应，前端未调用任何删除 cookie 的代码

### Requirement: 403 跳转验证引导页且不清理前端凭证

收到 HTTP 403 时，系统 SHALL 跳转到 `/verify`。前端 MUST NOT 主动删除任何 cookie、MUST NOT 因该响应清空已保存的登录态。

#### Scenario: 未验证邮箱登录成功但被拦截

- **WHEN** 登录返回 HTTP 403 与 `code=40300`
- **THEN** 页面跳转到 `/verify`，浏览器中已有的 cookie 未被前端删除

### Requirement: 423 展示锁定倒计时并禁止提交

收到 HTTP 423 且 `data.retryAfterSeconds` 为正整数时，系统 SHALL 显示锁定提示与剩余秒数，并按该秒数倒计时；倒计时结束前提交按钮 SHALL 保持禁用。倒计时归零后 MUST 恢复可提交，且 MUST NOT 自动发起登录请求。

#### Scenario: 锁定期间倒计时

- **WHEN** 登录返回 HTTP 423 与 `data.retryAfterSeconds` 为 `900`
- **THEN** 页面显示锁定提示与 900 秒起的递减剩余时间，提交按钮为禁用状态

#### Scenario: 倒计时归零

- **WHEN** 倒计时走到 0
- **THEN** 提交按钮恢复可用，页面未自动发起任何请求，用户需手动再次提交

#### Scenario: 锁定期间禁止重复提交

- **WHEN** 倒计时进行中用户尝试提交
- **THEN** 不发出登录请求

#### Scenario: 刷新后倒计时不保留

- **WHEN** 用户在倒计时进行中刷新页面
- **THEN** 页面不再显示倒计时、也未自动提交；再次提交仍由服务端 423 拦截

### Requirement: 登录成功的站内跳转

登录成功（HTTP 200 且 `code=0`）后，系统 SHALL 跳转到 `next` 查询参数指定的站内路径，缺省跳转 `/`；`next` 缺失、为空、以 `//` 或 `http` 开头、含反斜杠或 URL 控制字符、或解析后落在站外域名时 SHALL 一律跳转 `/`。当且仅当解析后的目标为 `/` 时，跳转 SHALL 附带 `login=success`；其余目标 MUST NOT 附带该参数。系统 MUST NOT 把任何 token 写入 `localStorage`、`sessionStorage` 或 URL。

#### Scenario: 默认跳回首页

- **WHEN** 用户在无 `next` 参数的情况下登录成功
- **THEN** 页面跳转到 `/?login=success`

#### Scenario: 跳转到来源页面

- **WHEN** 用户带着 `?next=/assistant` 登录成功
- **THEN** 页面跳转到 `/assistant`，地址中不含 `login` 参数

#### Scenario: 站外地址被忽略

- **WHEN** `next` 为 `https://example.com` 或 `//example.com`
- **THEN** 页面跳转到 `/?login=success`，不跳往站外

#### Scenario: 控制字符与反斜杠被忽略

- **WHEN** `next` 为携带换行、制表或反斜杠的变形地址（如 `/%0A/example.com` 解码后的形态）
- **THEN** 页面跳转到 `/?login=success`，不跳往站外

#### Scenario: 凭证不落前端存储

- **WHEN** 任一登录或注册请求成功
- **THEN** `localStorage` 与 `sessionStorage` 中不存在任何 token 值，URL 中也不含 token

### Requirement: 登录成功回到首页的一次性提示

当首页请求带有值为 `success` 的 `login` 查询参数时，系统 SHALL 在首页内容区上方显示一条登录成功提示；提示 MUST NOT 包含邮箱地址、用户标识或任何 token。提示出现后系统 SHALL 从地址栏移除该参数并保留其余查询参数，使刷新页面不再重复显示；提示本身 SHALL 在出现后 3 秒自动消失。未携带该参数或取值不为 `success` 时 MUST NOT 显示该提示。

#### Scenario: 携带参数首次进入首页

- **WHEN** 页面的地址为 `/?login=success`
- **THEN** 首页出现一条登录成功提示，且地址栏随后变为 `/`（其余查询参数保留）

#### Scenario: 提示在 3 秒后自动消失

- **WHEN** 登录成功提示出现后经过 3 秒，期间页面未刷新也未跳转
- **THEN** 该提示从页面移除，地址栏仍为 `/`，页面其余区块渲染不受影响

#### Scenario: 刷新后不再重复显示

- **WHEN** 用户在提示出现后刷新首页
- **THEN** 首页不再出现该提示

#### Scenario: 参数取值不是 success

- **WHEN** 页面的地址为 `/?login=failed` 或不含 `login` 参数
- **THEN** 首页不出现登录成功提示，页面其余区块渲染不受影响

#### Scenario: 提示不暴露账号信息

- **WHEN** 登录成功提示显示时检查其可见文本
- **THEN** 文本中不含 `@` 形式的邮箱地址，也不含任何 token 值

### Requirement: 注册表单不含确认密码字段

系统 SHALL 在 `/register` 提供与登录相同的邮箱与密码两个字段及相同校验规则；MUST NOT 提供「确认密码」输入项，请求体 MUST 只含 `email` 与 `password`。

#### Scenario: 页面只有两个输入项

- **WHEN** 打开 `/register`
- **THEN** 表单内可输入的字段恰好为邮箱与密码两项

#### Scenario: 请求体不含额外字段

- **WHEN** 用户提交合法的注册表单
- **THEN** 请求体恰好包含 `email` 与 `password`

### Requirement: 注册结果不区分邮箱是否已存在

注册响应中，系统 SHALL 只展示响应体的 `message` 并跳转到 `/verify`。MUST NOT 出现「已注册」「已被使用」「已存在」等可推断该邮箱曾被使用的措辞，MUST NOT 依据响应差异呈现不同的成功或失败文案。

#### Scenario: 已注册邮箱与全新邮箱同形

- **WHEN** 依次用已注册邮箱与全新邮箱提交注册，两者返回状态、`code` 与 `message` 均相同
- **THEN** 两次页面呈现的错误或提示文本完全一致，且都跳转 `/verify`

#### Scenario: 渲染结果不含泄漏措辞

- **WHEN** 检查 `/register` 页面在注册成功后的可见文本与页面源码
- **THEN** 不存在「已注册」「已被使用」「邮箱存在」一类措辞

### Requirement: 验证引导页的内容边界

`/verify` SHALL 说明验证步骤，提供 6 位验证码输入项、提交按钮、「重新发送」按钮与返回首页入口。该页 MUST NOT 显示具体邮箱地址或任何账号状态；邮箱 SHALL 由注册页或登录页在跳转时携带，MUST NOT 出现在地址栏，也 MUST NOT 在页面渲染。以 `?message=` 传入注册成功响应的 `message` 时 SHALL 原样展示；未传入时 MUST NOT 渲染该状态区。

#### Scenario: 页面内容

- **WHEN** 打开 `/verify`
- **THEN** 页面出现验证步骤说明、验证码输入项、提交按钮、「重新发送」按钮与返回首页入口

#### Scenario: 不暴露邮箱与状态

- **WHEN** 检查 `/verify` 的可见文本与地址栏
- **THEN** 均不含 `@` 形式的邮箱地址，也不含 `locked`、`deleted`、`email_unverified` 等状态字面量

#### Scenario: 展示注册成功文案

- **WHEN** 注册成功后跳转到 `/verify?message=<服务端 message>`
- **THEN** 页面以状态区原样展示该文案，且页面其余内容与不含 `message` 时一致

#### Scenario: 缺少来源上下文

- **WHEN** 用户直接访问 `/verify` 且未携带注册或登录跳转留下的邮箱上下文
- **THEN** 页面额外渲染一个为空的邮箱输入项，验证码输入项与重发按钮仍可用

### Requirement: 子页面提供返回首页入口

`/login`、`/register`、`/verify` 三个页面 SHALL 在页头提供指向 `/` 的「返回首页」链接，且该链接 MUST 可通过键盘聚焦并用回车激活。

#### Scenario: 键盘可达

- **WHEN** 用户在任一页面用 Tab 聚焦「返回首页」并按下回车
- **THEN** 页面跳转到 `/`

### Requirement: 登录与注册页不因登录态重定向

本期无登录态判定，`/login` 与 `/register` SHALL 在携带有效 `auth_token` 时仍渲染表单，MUST NOT 自动跳转离开。

#### Scenario: 已登录访问登录页

- **WHEN** 浏览器已持有 `auth_token` 时打开 `/login`
- **THEN** 页面正常渲染登录表单，未发生跳转

### Requirement: mock 端点的启用边界

`/api/auth/login` 与 `/api/auth/register` SHALL 仅在运行环境设置了 `AUTH_MOCK=1` 时返回 mock 响应。未设置时 SHALL 把这些请求转发到后端（地址取自 `BACKEND_URL`），并原样回传上游的状态码、响应体与全部 `Set-Cookie`；转发 MUST NOT 改写响应体形状。转发层拿不到上游响应（连接被拒、超时）时 SHALL 返回 HTTP 502 与 `code=50200`、可直接展示的固定文案，且 MUST NOT 下发任何 `Set-Cookie`。两个分支的响应体均 MUST NOT 出现任何 token 原文，MUST NOT 出现明文密码。

#### Scenario: 开启 mock

- **WHEN** 以 `AUTH_MOCK=1` 启动前端并提交合法登录请求
- **THEN** 返回 HTTP 200 与 `code=0`，并携带两枚设置 cookie 的响应头

#### Scenario: 未开启 mock

- **WHEN** 未设置 `AUTH_MOCK` 时提交登录请求，且浏览器携带 `Cookie` 头
- **THEN** 请求被转发到 `BACKEND_URL` 对应的端点，转发请求带有同一个 `Cookie` 头
- **AND** 上游的状态码、响应体与两枚 `Set-Cookie` 原样出现在返回给浏览器的响应中

#### Scenario: 上游不可达

- **WHEN** 未设置 `AUTH_MOCK` 且后端未启动时提交登录请求
- **THEN** 返回 HTTP 502 与 `code=50200` 的统一错误体，`message` 非空且可直接展示
- **AND** 响应中不含任何 `Set-Cookie`

### Requirement: mock 成功响应携带两枚 cookie

mock 登录与注册的成功响应 SHALL 携带两枚 cookie：`auth_token`（`HttpOnly`、`SameSite=Lax`、`Path=/`、`Max-Age=900`）与 `refresh_token`（`HttpOnly`、`SameSite=Lax`、`Path=/api/auth/refresh`、`Max-Age=604800`）。两枚 cookie 在 HTTPS 环境 MUST 带 `Secure`，在本地 http 开发环境 MUST NOT 带 `Secure`。响应体 MUST NOT 出现任何 token 原文。

#### Scenario: cookie 属性

- **WHEN** 收到 mock 成功响应
- **THEN** 浏览器中存在上述两枚 cookie，属性与规定一致，且两枚均为 `HttpOnly`

#### Scenario: 本地 http 不带 Secure

- **WHEN** 在 `http://localhost` 环境收到 mock 成功响应
- **THEN** 两枚 `Set-Cookie` 均不含 `Secure` 属性，其余属性与规定一致

#### Scenario: 响应体不含 token

- **WHEN** 检查 mock 成功响应的响应体
- **THEN** 响应体为 `{code, message, data}` 结构且不包含两枚 cookie 的值

### Requirement: refresh_token 不随业务请求发出

除 `/api/auth/refresh` 之外，系统 MUST NOT 在任一请求中携带 `refresh_token`。该性质 SHALL 由该 cookie 的 `Path` 限定保证，MUST NOT 依赖前端代码手工过滤。

#### Scenario: 首页请求头不含 refresh_token

- **WHEN** 用户已登录并打开首页
- **THEN** 该请求的 `Cookie` 头不含 `refresh_token`

#### Scenario: 前端不做过滤

- **WHEN** 检索前端源码
- **THEN** 不存在手工拼接或删除 `refresh_token` 的请求头处理逻辑

### Requirement: 前端不读取也不解析任一 token

前端 MUST NOT 通过 `document.cookie` 或其它方式读取两枚 token，MUST NOT 解码 token 内容，MUST NOT 依据 token 载荷做任何渲染或跳转决定。

#### Scenario: 脚本读不到 token

- **WHEN** 在已登录页面的控制台读取 `document.cookie`
- **THEN** 结果中不含 `auth_token` 与 `refresh_token`

#### Scenario: 不依赖载荷

- **WHEN** 检索前端源码
- **THEN** 不存在对 token 的解码或字段提取逻辑

### Requirement: mock 拒绝非 JSON 请求

mock 端点 SHALL 对 `Content-Type` 不是 `application/json` 的请求返回 HTTP 400 与 `code=40000`，且 MUST NOT 下发任何 cookie。判定 SHALL 只比较分号前的媒体类型：`application/json; charset=utf-8` 视为合法，`text/plain; profile=application/json` MUST 被拒绝。

#### Scenario: 表单编码提交被拒

- **WHEN** 以 `application/x-www-form-urlencoded` 向 mock 端点提交合法字段
- **THEN** 返回 HTTP 400 与 `code=40000`，响应中没有设置 cookie 的响应头

#### Scenario: 参数化媒体类型

- **WHEN** 分别以 `application/json; charset=utf-8` 与 `text/plain; profile=application/json` 提交
- **THEN** 前者正常处理，后者返回 HTTP 400 与 `code=40000`

### Requirement: mock 端点仅响应 POST

两个 mock 端点 SHALL 只对 `POST` 生效；`GET`、`PUT`、`PATCH`、`DELETE` MUST NOT 修改任何状态、MUST NOT 下发 cookie，并 SHALL 返回 HTTP 405 与统一错误体。

#### Scenario: GET 不生效

- **WHEN** 以 GET 请求 `/api/auth/login`
- **THEN** 返回 HTTP 405，响应中不含设置 cookie 的响应头

#### Scenario: 其他方法被拒

- **WHEN** 以 PUT 请求 `/api/auth/register`
- **THEN** 同样返回 HTTP 405 且不下发 cookie

### Requirement: mock 成功响应的 data 为 null

mock 登录与注册的成功响应中 `data` SHALL 为 `null`；MUST NOT 内联用户对象或回显邮箱。需要展示用户信息时 MUST 走独立接口与规格变更，不得在本响应中扩展。

#### Scenario: 成功响应结构

- **WHEN** 收到 mock 成功响应
- **THEN** 响应体为 `{"code":0,"message":...,"data":null}`，不含 `email`、`user` 一类键

#### Scenario: 响应体只有三个键

- **WHEN** 检查成功响应体的键集合
- **THEN** 仅有 `code`、`message`、`data` 三个键

### Requirement: 输入项具备可访问名称与错误关联

每个输入项 SHALL 通过可见 `label` 或 `aria-label` 提供可访问名称。字段级错误出现时，系统 SHALL 用 `aria-describedby` 把提示与对应输入项关联，且错误区域 SHALL 具备 `role="alert"`。

#### Scenario: 可访问名称

- **WHEN** 在 `/login` 或 `/register` 按可访问名称查询输入项
- **THEN** 能分别查到名称为「邮箱」与「密码」的输入框

#### Scenario: 错误与输入项关联

- **WHEN** 字段级错误出现
- **THEN** 该输入项的 `aria-describedby` 指向展示该错误的元素，且该元素带有 `role="alert"`

### Requirement: 密码输入项以遮蔽方式呈现并区分自动填充

系统 SHALL 使 `/login` 与 `/register` 的密码输入项以遮蔽形式呈现，不在页面上显示明文。登录页密码项 MUST 标注 `autocomplete="current-password"`，注册页 MUST 标注 `autocomplete="new-password"`；两页邮箱项 MUST 标注 `autocomplete="username"`。

#### Scenario: 密码不以明文呈现

- **WHEN** 用户在密码项输入文本
- **THEN** 输入项以遮蔽形式呈现，页面可见文本中不出现该密码原文

#### Scenario: 自动填充语义区分

- **WHEN** 检查两个页面的输入项属性
- **THEN** 登录页密码为 `current-password`、注册页密码为 `new-password`，两页邮箱均为 `username`

### Requirement: 验证码提交与结果分流

`/verify` SHALL 以 `POST` 与 `application/json` 提交 `{email, code}`，请求体 MUST NOT 含其它字段。提交前 SHALL 校验邮箱非空且形如 `x@y`，并校验验证码为恰好 6 位数字；任一不满足时 MUST NOT 发起请求，就地提示且保持提交按钮可用。提交期间 SHALL 禁用提交按钮并显示处理中状态。成功时 SHALL 跳转 `/login?verified=1`；失败时 SHALL 原样展示响应体 `message` 并保留输入，MUST NOT 跳转；网络失败或超时时 SHALL 显示固定中文提示。

#### Scenario: 提交成功

- **WHEN** 提交正确且未过期的验证码
- **THEN** 页面跳转 `/login?verified=1`

#### Scenario: 提交失败

- **WHEN** 端点返回 HTTP 400 与某段 `message`
- **THEN** 页面逐字展示该文案，验证码输入项保留原值，未跳转

#### Scenario: 请求期间禁止重复提交

- **WHEN** 请求尚未返回时连续点击提交按钮
- **THEN** 只发出一次请求，按钮在处理期间为禁用状态

#### Scenario: 本地校验拦截

- **WHEN** 邮箱为空或验证码为 5 位、7 位或含非数字字符时点击提交
- **THEN** 不发出网络请求，就地提示格式要求，提交按钮保持可用

#### Scenario: 网络失败

- **WHEN** 请求因连接失败或超时抛错
- **THEN** 表单级错误区显示固定提示，提交按钮恢复可用

### Requirement: 重发按钮的冷却与反馈

`/verify` 的「重新发送」按钮 SHALL 在请求返回前禁用。收到成功响应后 SHALL 显示 60 秒倒计时并在归零前保持禁用；倒计时归零后 MUST 恢复可用，且 MUST NOT 自动再次发送。失败时 SHALL 展示可读提示并恢复可用。该 60 秒 SHALL 与后端重发限频取同一常量。

#### Scenario: 重发成功进入冷却

- **WHEN** 点击「重新发送」且端点返回 200
- **THEN** 按钮禁用并显示从 60 秒开始的递减剩余时间

#### Scenario: 倒计时归零

- **WHEN** 倒计时走到 0
- **THEN** 按钮恢复可用，页面未自动发起任何请求

#### Scenario: 重发失败

- **WHEN** 端点返回 502 或请求因网络失败抛错
- **THEN** 显示固定提示，按钮恢复可用

### Requirement: 登录页的验证成功提示

登录页在地址带有值为 `1` 的 `verified` 查询参数时 SHALL 显示一条验证成功提示；提示 MUST NOT 含邮箱地址或验证码。显示后系统 SHALL 从地址栏移除该参数，使刷新不再重复显示；取值不为 `1` 或未携带时 MUST NOT 显示。

#### Scenario: 首次进入

- **WHEN** 地址为 `/login?verified=1`
- **THEN** 页面出现验证成功提示，地址随后变为 `/login`

#### Scenario: 刷新后不重复

- **WHEN** 提示显示后刷新登录页
- **THEN** 页面不再出现该提示

#### Scenario: 参数值不是 1

- **WHEN** 地址为 `/login?verified=0` 或不含 `verified` 参数
- **THEN** 页面不出现验证成功提示，登录表单正常渲染
