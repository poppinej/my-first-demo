# Spec Delta

## MODIFIED Requirements

### Requirement: 首页账户区按会话状态渲染

首页 SHALL 在页面顶部提供一个账户区：未登录时显示指向 `/login` 的「登录」链接，并携带 `next` 为当前路径；已登录时显示当前账号昵称（未设置昵称时回退为邮箱 `@` 之前的本地部分）、指向 `/posts` 的「攻略」入口、指向 `/me` 的「个人资料」入口与「退出」按钮。无 `auth_token` 时 MUST NOT 请求 `/api/auth/me`。服务端 MUST NOT 让不同账号共享同一份账户区渲染结果。该区域 MUST NOT 显示完整邮箱地址、任何 token 值或账号状态字面量；会话判定失败时 SHALL 按未登录渲染，且 MUST NOT 影响首页其他区块。

#### Scenario: 未登录访问首页

- **WHEN** 浏览器未携带有效凭证访问 `/`
- **THEN** 账户区显示「登录」链接，其地址为 `/login?next=%2F`

#### Scenario: 已登录访问首页

- **WHEN** 携带有效 `auth_token` 访问 `/`
- **THEN** 账户区显示当前账号的展示名（昵称或邮箱 `@` 之前的本地部分）、「攻略」入口与「退出」按钮
- **AND** 账户区可见文本中不含 `@` 形式的邮箱地址，也不含任何 token 值

#### Scenario: 已登录且有昵称

- **WHEN** 携带有效 `auth_token` 访问 `/`，账号昵称为 `山野旅人`
- **THEN** 账户区显示 `山野旅人`、「攻略」入口、「个人资料」入口与「退出」按钮
- **AND** 账户区可见文本中不含 `@` 形式的邮箱地址，也不含任何 token 值

#### Scenario: 已登录但无昵称

- **WHEN** 携带有效 `auth_token` 访问 `/`，账号从未设置昵称
- **THEN** 账户区显示邮箱 `@` 之前的本地部分

#### Scenario: 已登录时的攻略入口

- **WHEN** 已登录用户查看首页账户区的「攻略」入口
- **THEN** 该入口是指向 `/posts` 的站内链接，可通过键盘聚焦并用回车激活

#### Scenario: 已登录时的个人资料入口

- **WHEN** 已登录用户查看账户区的「个人资料」入口
- **THEN** 该入口是指向 `/me` 的站内链接，可通过键盘聚焦并用回车激活

#### Scenario: 会话端点异常

- **WHEN** `/api/auth/me` 返回 401、403、423 或 502
- **THEN** 账户区按未登录渲染，首页其余区块正常渲染

#### Scenario: 匿名访问不发会话请求

- **WHEN** 浏览器无 `auth_token` 访问 `/`
- **THEN** 服务端不向后端发起 `/api/auth/me` 请求，账户区直接按未登录渲染

#### Scenario: 不同账号不共享缓存

- **WHEN** 两个不同账号先后访问同一首页地址
- **THEN** 各自看到自己的昵称或邮箱本地部分，未登录请求看不到任何他人信息

## ADDED Requirements

### Requirement: 受保护页门禁的故障分流边界

`/assistant` 在 `/api/auth/me` 返回 502 时重定向登录页的口径 MUST NOT 扩展到 `/me`；`/me` 在资料接口 502、网络失败或超时时 MUST 渲染错误态与重试入口，MUST NOT 重定向。两处口径的差异 MUST 各自在本能力与 `user-profile-pages` 的断言中保留。

#### Scenario: 两处口径并存

- **WHEN** 后端不可达时分别访问 `/assistant` 与 `/me`
- **THEN** `/assistant` 重定向登录页
- **AND** `/me` 渲染「个人资料暂时打不开」与重试入口
