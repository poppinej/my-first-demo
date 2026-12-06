# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
