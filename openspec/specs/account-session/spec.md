# account-session Specification

## Purpose

让登录态在浏览器、Next 服务端与后端之间贯通：提供可见的登录入口与退出、把会话保护落到页面级门禁，并在 access 过期时安全续期一次。

## Requirements

### Requirement: 首页账户区按会话状态渲染

首页 SHALL 在页面顶部提供一个账户区：未登录时显示指向 `/login` 的「登录」链接，并携带 `next` 为当前路径；已登录时显示当前账号邮箱 `@` 之前的本地部分、指向 `/posts` 的「攻略」入口与「退出」按钮。无 `auth_token` 时 MUST NOT 请求 `/api/auth/me`。服务端 MUST NOT 让不同账号共享同一份账户区渲染结果。该区域 MUST NOT 显示完整邮箱地址、任何 token 值或账号状态字面量；会话判定失败时 SHALL 按未登录渲染，且 MUST NOT 影响首页其他区块。

#### Scenario: 未登录访问首页

- **WHEN** 浏览器未携带有效凭证访问 `/`
- **THEN** 账户区显示「登录」链接，其地址为 `/login?next=%2F`

#### Scenario: 已登录访问首页

- **WHEN** 携带有效 `auth_token` 访问 `/`
- **THEN** 账户区显示邮箱本地部分、「攻略」入口与「退出」按钮
- **AND** 账户区可见文本中不含 `@` 形式的邮箱地址，也不含任何 token 值

#### Scenario: 已登录时的攻略入口

- **WHEN** 已登录用户查看首页账户区的「攻略」入口
- **THEN** 该入口是指向 `/posts` 的站内链接，可通过键盘聚焦并用回车激活

#### Scenario: 会话端点异常

- **WHEN** `/api/auth/me` 返回 401、403、423 或 502
- **THEN** 账户区按未登录渲染，首页其余区块正常渲染

#### Scenario: 匿名访问不发会话请求

- **WHEN** 浏览器无 `auth_token` 访问 `/`
- **THEN** 服务端不向后端发起 `/api/auth/me` 请求，账户区直接按未登录渲染

#### Scenario: 不同账号不共享缓存

- **WHEN** 两个不同账号先后访问同一首页地址
- **THEN** 各自看到自己的邮箱本地部分，未登录请求看不到任何他人信息

### Requirement: 退出清除会话并回到未登录态

「退出」按钮 SHALL 调用 `POST /api/auth/logout`。成功时，若当前页为受保护页 SHALL 跳转 `/`，其余页面 SHALL 停留在原页并以未登录态重新渲染；失败（含后端不可达）时 SHALL 保持已登录展示并显示一条可读的固定提示，MUST NOT 由前端自行删除任何 cookie。

#### Scenario: 退出成功

- **WHEN** 已登录用户点击「退出」且端点返回 200
- **THEN** 两枚会话 cookie 被服务端清除，账户区变为「登录」链接

#### Scenario: 退出失败

- **WHEN** 登出端点返回 502 或请求因网络失败抛错
- **THEN** 账户区仍显示已登录状态，并出现固定提示
- **AND** 前端未删除任何 cookie

#### Scenario: 受保护页退出

- **WHEN** 在 `/assistant` 点击「退出」且端点返回 200
- **THEN** 页面跳转到 `/`，不残留受保护页内容

### Requirement: 受保护页的登录门禁

`/assistant` SHALL 在服务端校验会话：携带有效 `auth_token` 且 `/api/auth/me` 返回 200 时渲染页面；凭证缺失或 `/me` 返回 401、403、423、502 时 MUST 重定向到 `/login?next=%2Fassistant`，MUST NOT 渲染对话界面，MUST NOT 在服务端调用续期端点。

#### Scenario: 未登录访问

- **WHEN** 浏览器无 `auth_token` 时访问 `/assistant`
- **THEN** 返回重定向到 `/login?next=%2Fassistant`

#### Scenario: access 已过期

- **WHEN** `auth_token` 已过期而 `refresh_token` 仍有效时访问 `/assistant`
- **THEN** 仍重定向到登录页，未发生续期请求

#### Scenario: 后端不可达

- **WHEN** `/api/auth/me` 因后端不可达返回 502
- **THEN** 重定向到登录页，页面不出现 500 或空白

#### Scenario: 凭证有效

- **WHEN** `auth_token` 有效且 `/me` 返回 200
- **THEN** 正常渲染对话界面

### Requirement: 会话请求的单飞续期

浏览器端会话请求遇 HTTP 401 时 SHALL 调用 `POST /api/auth/refresh`，续期成功后重放原请求恰好一次；续期返回 401 时 MUST NOT 重放，按未登录处理。并发多个 401 MUST 共享同一次续期请求，MUST NOT 各自发起续期。登录、注册、验证码与登出请求的失败 MUST NOT 触发续期。

#### Scenario: 续期后重放成功

- **WHEN** `/api/auth/me` 返回 401 且续期返回 200
- **THEN** 原请求被重放恰好一次并采用其响应

#### Scenario: 续期失败

- **WHEN** 续期返回 401
- **THEN** 原请求不被重放，界面按未登录处理

#### Scenario: 三个并发请求同时 401

- **WHEN** 三个会话请求在同一时刻收到 401
- **THEN** 只发出一次续期请求，三个原请求共享该结果

#### Scenario: 登录失败不触发续期

- **WHEN** 登录请求返回 401
- **THEN** 不调用续期端点，直接按登录失败展示服务端 `message`

### Requirement: 服务端会话转发不解析凭证

服务端渲染读取 `auth_token` 时 SHALL 仅把该 cookie 原样转发给后端 `/api/auth/me`，MUST NOT 解码 token、MUST NOT 依据载荷做渲染决定、MUST NOT 把上游 401 的清除型 `Set-Cookie` 转发给浏览器。

#### Scenario: 转发同一个 cookie

- **WHEN** 浏览器携带 `auth_token` 请求受保护页
- **THEN** 后端 `/me` 收到的 `Cookie` 与浏览器一致

#### Scenario: 不转发清除指令

- **WHEN** 上游 `/me` 返回 401 并携带清除 `auth_token` 的 `Set-Cookie`
- **THEN** 返回给浏览器的响应中不含该 `Set-Cookie`

#### Scenario: 源码不解析 token

- **WHEN** 检索前端源码
- **THEN** 不存在 token 解码或载荷字段提取逻辑

### Requirement: 登出端点的方法约束

同源 `/api/auth/logout` SHALL 只接受 `POST`；`GET`、`PUT`、`PATCH`、`DELETE` MUST NOT 修改状态、MUST NOT 下发 cookie，并 SHALL 返回 HTTP 405 与统一错误体。

#### Scenario: GET 不生效

- **WHEN** 以 GET 请求 `/api/auth/logout`
- **THEN** 返回 HTTP 405 与统一错误体，响应中不含 `Set-Cookie`

#### Scenario: POST 生效

- **WHEN** 以 POST 请求 `/api/auth/logout`
- **THEN** 请求被转发到后端登出端点

### Requirement: 会话转发端点的方法约束

`/api/auth/refresh` 与 `/api/auth/me` SHALL 只接受各自声明的方法（`POST` 与 `GET`）；其余方法 MUST NOT 修改状态、MUST NOT 下发 cookie，并 SHALL 返回 HTTP 405 与 `code=40500` 的统一错误体。

#### Scenario: 续期端点拒绝 GET

- **WHEN** 以 GET 请求 `/api/auth/refresh`
- **THEN** 返回 HTTP 405 与 `code=40500`，响应中不含 `Set-Cookie`

#### Scenario: 当前用户端点拒绝 POST

- **WHEN** 以 POST 请求 `/api/auth/me`
- **THEN** 返回 HTTP 405 与 `code=40500`，响应中不含 `Set-Cookie`

### Requirement: 会话端点的同源转发

`/api/auth/refresh` SHALL 只接受 `POST`、`/api/auth/me` SHALL 只接受 `GET`，两者 SHALL 转发到后端同名端点；转发请求 MUST 携带浏览器的 `Cookie`、`Content-Type` 与 `X-Forwarded-Proto`，响应 SHALL 原样回传上游状态码、响应体与全部 `Set-Cookie`。上游不可达或超过 5 秒未响应时 SHALL 返回 HTTP 502 与 `code=50200` 的固定文案，且 MUST NOT 下发 `Set-Cookie`。

#### Scenario: 续期转发

- **WHEN** 浏览器携带 `refresh_token` 向 `/api/auth/refresh` 发起 POST
- **THEN** 请求被转发到后端续期端点，响应中的两枚 `Set-Cookie` 原样返回

#### Scenario: 当前用户转发

- **WHEN** 浏览器携带 `auth_token` 向 `/api/auth/me` 发起 GET
- **THEN** 请求被转发到后端 `/me`，状态码与响应体原样返回

#### Scenario: 上游不可达

- **WHEN** 后端未启动时调用任一转发端点
- **THEN** 返回 HTTP 502 与 `code=50200`，且响应中不含 `Set-Cookie`

#### Scenario: 请求头被搬运

- **WHEN** 浏览器携带 `Cookie` 与 `X-Forwarded-Proto: https` 调用转发端点
- **THEN** 后端收到相同的 `Cookie` 与 `X-Forwarded-Proto`，响应中的清除型 cookie 带 `Secure`

#### Scenario: 上游超时

- **WHEN** 后端在 5 秒内未响应
- **THEN** 返回与不可达相同的 HTTP 502 与 `code=50200`，且不含 `Set-Cookie`

### Requirement: 会话端点的 mock 启用边界

`/api/auth/refresh`、`/api/auth/me` 与 `/api/auth/logout` SHALL 在 `AUTH_MOCK=1` 时仍然转发到后端，MUST NOT 返回 mock 响应。mock 登录与注册下发的 `mock-*` cookie 不属于后端可校验凭证，首页账户区与受保护页 SHALL 按未登录处理。

#### Scenario: mock 模式下会话端点仍转发

- **WHEN** 以 `AUTH_MOCK=1` 启动前端并请求 `/api/auth/me`
- **THEN** 请求被转发到 `BACKEND_URL` 对应端点，未返回本地 mock 响应

#### Scenario: mock 登录不产生已登录界面

- **WHEN** 在 `AUTH_MOCK=1` 下完成 mock 登录后打开首页
- **THEN** `/api/auth/me` 由后端判定无效，账户区显示「登录」链接

#### Scenario: mock 登录分支不受影响

- **WHEN** 在 `AUTH_MOCK=1` 下提交合法登录表单
- **THEN** 仍按既有 mock 分支返回 200 与两枚 mock cookie
