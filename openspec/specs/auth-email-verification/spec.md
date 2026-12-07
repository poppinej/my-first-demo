# auth-email-verification Specification

## Purpose

让注册后的账号通过 6 位邮箱验证码真正激活：验证码只以哈希存储、限时限次、可重发；本地环境通过仅 dev 可见的发件箱读取邮件正文，生产装配不暴露该通道。

## Requirements

### Requirement: 验证码的签发与存储

注册成功且账号处于 `email_unverified` 时 SHALL 签发一枚 6 位数字验证码；明文只出现在发往该邮箱的邮件正文中，服务端 MUST 只保存其哈希。验证码有效期 SHALL 为 15 分钟；同一账号重新签发 SHALL 使此前未使用的验证码立即失效。

#### Scenario: 注册后签发

- **WHEN** 用全新邮箱完成注册
- **THEN** 发件箱中新增一封包含 6 位验证码的邮件
- **AND** 服务端存储中只有该验证码的哈希

#### Scenario: 明文不出现在响应与查询参数

- **WHEN** 检查注册响应、跳转 URL 与日志
- **THEN** 均不含该 6 位验证码明文

#### Scenario: 重新签发使旧码失效

- **WHEN** 同一账号再次获取验证码后，用较早的验证码确认
- **THEN** 返回 HTTP 400 与 `code=40000`

#### Scenario: 已注销邮箱不签发

- **WHEN** 用已注销账号占用的邮箱提交注册
- **THEN** 响应与全新邮箱一致，发件箱不新增邮件

### Requirement: 验证码确认与账号激活

`POST /api/auth/verify/confirm` SHALL 接受 `application/json` 的 `{email, code}`，`email` MUST 在比对前去除首尾空白并转为小写。码正确且未过期时 SHALL 把账号状态置为 `active`、作废该码，返回 HTTP 200、`code=0` 与 `data=null`，且 MUST NOT 下发任何 `Set-Cookie`。码错误、过期、已作废、邮箱不存在与账号已注销五类失败 SHALL 返回逐字节一致的 HTTP 400 与 `code=40000`。

#### Scenario: 正确验证码

- **WHEN** 提交未过期且未使用的正确验证码
- **THEN** 返回 200 与 `{code:0, message, data:null}`，响应中不含 `Set-Cookie`
- **AND** 该账号随后可用原密码登录并返回 200

#### Scenario: 错误验证码

- **WHEN** 提交一个错误的 6 位数字
- **THEN** 返回 HTTP 400 与 `code=40000`

#### Scenario: 过期与未知邮箱同形

- **WHEN** 分别提交过期验证码与从未注册邮箱的验证码
- **THEN** 两次响应的状态码、`code` 与 `message` 逐字节一致

#### Scenario: 重复使用已作废的码

- **WHEN** 用刚刚成功确认过的验证码再次确认
- **THEN** 返回 HTTP 400 与 `code=40000`

#### Scenario: 邮箱大小写与空白归一

- **WHEN** 注册使用 `User@Example.com`，确认时提交 ` user@example.com `
- **THEN** 验证通过，账号变为 `active`

#### Scenario: 已注销账号同形失败

- **WHEN** 用已注销账号占用的邮箱提交任意验证码
- **THEN** 响应与从未注册邮箱逐字节一致

### Requirement: 单枚验证码的校验次数上限

同一枚验证码最多可校验 5 次。第 5 次仍失败后，该码 SHALL 被作废；此后即使提交正确数字也 SHALL 返回失败，用户需重新获取验证码。

#### Scenario: 第 5 次正确仍通过

- **WHEN** 前 4 次提交错误验证码，第 5 次提交正确验证码
- **THEN** 返回 HTTP 200 并完成激活

#### Scenario: 第 6 次正确也失败

- **WHEN** 连续 5 次提交错误验证码后再提交正确验证码
- **THEN** 返回 HTTP 400 与 `code=40000`

#### Scenario: 作废后可重新获取

- **WHEN** 验证码因超限作废后重新获取并提交新码
- **THEN** 返回 HTTP 200 并完成激活

### Requirement: 重发验证码的沉默响应与限频

`POST /api/auth/verify/resend` SHALL 接受 `application/json` 的 `{email}`，`email` MUST 在查询前去除首尾空白并转为小写。对未知、已注销、已激活与未验证邮箱一律返回逐字节一致的 HTTP 200、`code=0` 与 `data=null`；仅 `email_unverified` 账号真正签发新码。同一账号 60 秒内重复请求 SHALL 仍返回一致的 200，但 MUST NOT 签发新码或使旧码失效；该 60 秒 SHALL 与前端冷却倒计时取同一常量。

#### Scenario: 未知邮箱

- **WHEN** 用从未注册的邮箱请求重发
- **THEN** 返回 200 与统一成功体，发件箱不新增邮件

#### Scenario: 冷却期内重复请求

- **WHEN** 距上次签发不足 60 秒时再次请求重发
- **THEN** 返回 200，发件箱不新增邮件，此前验证码仍可确认

#### Scenario: 冷却结束

- **WHEN** 距上次签发超过 60 秒时请求重发
- **THEN** 发件箱新增一封邮件，此前验证码失效

#### Scenario: 已激活账号

- **WHEN** 用已 `active` 的邮箱请求重发
- **THEN** 返回 200 与统一成功体，发件箱不新增邮件

#### Scenario: 重发邮箱大小写与空白归一

- **WHEN** 注册使用 `User@Example.com`，重发时提交 ` user@example.com `
- **THEN** 识别为同一账号，按 60 秒冷却规则处理

### Requirement: 验证端点的媒体类型与方法约束

`/api/auth/verify/confirm` 与 `/api/auth/verify/resend` SHALL 只接受 `POST` 与 `application/json`（媒体类型只比较分号前的值）。表单编码 SHALL 返回 HTTP 415 与 `code=41500`；请求体不是合法 JSON SHALL 返回 HTTP 400 与 `code=40000`；非 `POST` SHALL 返回 HTTP 405 与 `code=40500`。以上情况 MUST NOT 下发 `Set-Cookie`，MUST NOT 改变账号状态或验证码状态。

#### Scenario: 表单编码被拒绝

- **WHEN** 以 `application/x-www-form-urlencoded` 提交确认请求
- **THEN** 返回 HTTP 415 与 `code=41500`，账号状态与验证码状态未改变

#### Scenario: 非法 JSON

- **WHEN** 以 `application/json` 提交无法解析的请求体
- **THEN** 返回 HTTP 400 与 `code=40000`，响应中不含 `Set-Cookie`

#### Scenario: 非 POST 被拒绝

- **WHEN** 以 GET 请求 `/api/auth/verify/confirm` 或 `/api/auth/verify/resend`
- **THEN** 返回 HTTP 405 与 `code=40500`，MUST NOT 签发、作废或校验任何验证码

### Requirement: 验证码不得进入日志与 URL

任一响应体、错误文案与日志行 MUST NOT 含验证码明文；验证码 MUST NOT 出现在 URL 或 query string。明文仅允许存在于 dev 发件箱保存的邮件正文中。

#### Scenario: 响应不含明文

- **WHEN** 检查注册、重发与确认三个端点的任一响应
- **THEN** 响应体中不含 6 位验证码明文

#### Scenario: 日志不含明文

- **WHEN** 检查签发与确认过程产生的日志行
- **THEN** 不含验证码明文

#### Scenario: URL 不含明文

- **WHEN** 检查确认与重发请求的 URL 与 query string
- **THEN** 不含验证码明文

### Requirement: dev 发件箱仅在 dev profile 暴露

系统 SHALL 仅在激活 `dev` profile 时注册内存发件箱与 `GET /api/dev/mailbox`；其他 profile MUST NOT 注册该端点，访问 SHALL 返回 HTTP 404 与统一错误体。该端点 SHALL 由后端直接提供，前端应用 MUST NOT 转发或渲染其内容，开发者与自动化测试 SHALL 直接访问后端源。该端点 SHALL 按发送时间倒序返回最近至多 50 封邮件，每封含收件邮箱、正文与发送时刻。

#### Scenario: dev profile 读取

- **WHEN** 以 `dev` profile 启动并完成一次注册
- **THEN** `GET /api/dev/mailbox` 返回 200，最新一封邮件的收件邮箱与注册邮箱一致，正文含验证码

#### Scenario: 默认 profile 不存在

- **WHEN** 未指定 `dev` profile 启动后访问 `GET /api/dev/mailbox`
- **THEN** 返回 HTTP 404 与统一错误体

#### Scenario: 前端不代理

- **WHEN** 以 `AUTH_MOCK=1` 启动的前端收到 `GET /api/dev/mailbox`
- **THEN** 返回 404，不向后端转发

#### Scenario: 发件箱容量上限

- **WHEN** 连续发送超过 50 封邮件后读取发件箱
- **THEN** 仅返回最近 50 封，按发送时间倒序

#### Scenario: 生产装配不注册

- **WHEN** 以非 `dev` 的任意 profile 启动
- **THEN** 上下文中不存在发件箱组件，响应中不出现任何验证码

### Requirement: 验证端点的 mock 启用边界

`/api/auth/verify/confirm` 与 `/api/auth/verify/resend` SHALL 在 `AUTH_MOCK=1` 时仍然转发到后端，MUST NOT 返回 mock 响应。`AUTH_MOCK=1` 下的注册与登录不创建真实账号、不签发真实验证码，验证闭环 SHALL 只通过真实后端联调覆盖。

#### Scenario: mock 模式下验证端点仍转发

- **WHEN** 以 `AUTH_MOCK=1` 启动前端并请求 `/api/auth/verify/confirm`
- **THEN** 请求被转发到 `BACKEND_URL` 对应端点，未返回本地 mock 响应

#### Scenario: mock 注册不产生验证码

- **WHEN** 在 `AUTH_MOCK=1` 下完成注册并读取 dev 发件箱
- **THEN** 发件箱为空，验证闭环需在真实后端下执行
