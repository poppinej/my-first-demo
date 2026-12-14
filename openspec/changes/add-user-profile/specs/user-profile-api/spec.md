# Spec Delta

## Purpose

为已登录用户提供本人资料的读取与全量更新能力，覆盖昵称、头像地址、简介与兴趣标签四项字段的校验口径、字段级错误顺序与统一响应信封。

## ADDED Requirements

### Requirement: 资料读取的响应形状

`GET /api/me/profile` 在凭证有效且账号为 `active` 时 SHALL 返回 HTTP 200 与 `code=0`，`data` 键集合 MUST 恰为 `id`、`email`、`nickname`、`avatarUrl`、`bio`、`interests`、`createdAt`。`id` MUST 为十进制数字字符串；`nickname`、`avatarUrl`、`bio` 未设置时为 `null`，MUST NOT 用空串代替；`interests` 未设置时为空数组；`createdAt` MUST 为 UTC ISO-8601 毫秒精度。

#### Scenario: 正常返回七键

- **WHEN** 携带有效凭证访问该端点且账号为 `active`
- **THEN** 返回 HTTP 200，`code` 为 `0`
- **AND** `data` 键集合恰为 `id`、`email`、`nickname`、`avatarUrl`、`bio`、`interests`、`createdAt`

#### Scenario: 未设置字段为 null

- **WHEN** 账号从未保存过头像与简介
- **THEN** `avatarUrl` 与 `bio` 均为 `null`
- **AND** 不出现空字符串

#### Scenario: 兴趣按枚举顺序返回

- **WHEN** 用户保存的兴趣为 `["nightlife","food"]`
- **THEN** 响应 `interests` 为 `["food","nightlife"]`
- **AND** 顺序按枚举定义排列，与提交顺序无关

### Requirement: 资料全量更新

`PUT /api/me/profile` SHALL 全量更新本人资料：请求体 MUST 同时包含 `nickname`、`avatarUrl`、`bio`、`interests` 四个键，缺任一键 MUST 返回 HTTP 400 与 `code=40000`；`null` 表示清空可空字段，空数组表示清空兴趣；四项 MUST 在同一事务内生效；成功 SHALL 返回 HTTP 200 与更新后的七键资料。

#### Scenario: 四键齐全更新成功

- **WHEN** 提交包含四个键的合法请求体
- **THEN** 返回 HTTP 200，`code` 为 `0`
- **AND** `data` 为更新后的七键资料

#### Scenario: 缺少任一键被拒

- **WHEN** 请求体缺少 `interests`
- **THEN** 返回 HTTP 400 与 `code=40000`
- **AND** `data.fields` 含 `field` 为 `interests` 的项

#### Scenario: 显式 null 清空

- **WHEN** 提交 `avatarUrl` 为 `null`、`bio` 为 `null`、`interests` 为空数组
- **THEN** 保存成功后再次读取，三者分别为 `null`、`null`、`[]`

#### Scenario: 任一项非法则整次不生效

- **WHEN** 请求体中昵称合法但头像地址非法
- **THEN** 返回 HTTP 400
- **AND** 昵称仍为更新前的值

### Requirement: 昵称字段约束

`nickname` MUST 去除首尾空白后按 Unicode 码点计为 2–32 个字符；MUST NOT 包含 `U+0000`–`U+001F` 与 `U+007F` 控制字符；昵称 MUST NOT 要求全局唯一。

#### Scenario: 长度边界

- **WHEN** 分别提交 2 个与 32 个码点的昵称
- **THEN** 两次均保存成功

#### Scenario: 长度越界

- **WHEN** 分别提交 1 个与 33 个码点的昵称
- **THEN** 两次均返回 HTTP 400，`field` 为 `nickname`

#### Scenario: 含控制字符被拒

- **WHEN** 提交含 `U+0007` 的昵称
- **THEN** 返回 HTTP 400，`field` 为 `nickname`

#### Scenario: 昵称不唯一

- **WHEN** 两个账号先后保存相同的昵称
- **THEN** 两次均成功，各自读取到的昵称相同

### Requirement: 头像地址约束

`avatarUrl` 可空；非空时 MUST 以 `https://` 开头、MUST 为合法绝对 URL、长度 MUST NOT 超过 500 个字符、MUST NOT 含空白字符；`http://` 或其他协议 MUST 被拒绝。

#### Scenario: 合法外链

- **WHEN** 提交 `https://cdn.example.com/a.png`
- **THEN** 保存成功，读取时原样返回

#### Scenario: 非 https 被拒

- **WHEN** 提交 `http://cdn.example.com/a.png`
- **THEN** 返回 HTTP 400，`field` 为 `avatarUrl`

#### Scenario: 超长被拒

- **WHEN** 提交 501 个字符的 https 地址
- **THEN** 返回 HTTP 400，`field` 为 `avatarUrl`

#### Scenario: 含空白被拒

- **WHEN** 提交含空格的地址
- **THEN** 返回 HTTP 400，`field` 为 `avatarUrl`

### Requirement: 简介字段约束

`bio` 可空；按 Unicode 码点计 MUST NOT 超过 160 个字符；空串或纯空白 MUST 规范化为 `null` 后保存。

#### Scenario: 160 码点边界

- **WHEN** 提交恰好 160 个码点的简介
- **THEN** 保存成功

#### Scenario: 超长被拒

- **WHEN** 提交 161 个码点的简介
- **THEN** 返回 HTTP 400，`field` 为 `bio`

#### Scenario: 空白规范化为 null

- **WHEN** 提交仅含空格的简介
- **THEN** 保存成功，读取时 `bio` 为 `null`

### Requirement: 兴趣标签约束

`interests` MUST 为数组且最多 5 项；每项 MUST 取自固定枚举 `food`、`history`、`nature`、`city-walk`、`shopping`、`nightlife`；重复项 MUST 返回 HTTP 400 而非静默去重；响应顺序 MUST 按枚举定义排列。

#### Scenario: 六个枚举均合法

- **WHEN** 提交六个枚举中的任意各项，总数不超过 5
- **THEN** 保存成功

#### Scenario: 超过五项被拒

- **WHEN** 提交 6 个互不重复的合法标签
- **THEN** 返回 HTTP 400，`field` 为 `interests`

#### Scenario: 未知标签被拒

- **WHEN** 提交 `["museum"]`
- **THEN** 返回 HTTP 400，`field` 为 `interests`

#### Scenario: 重复标签被拒

- **WHEN** 提交 `["food","food"]`
- **THEN** 返回 HTTP 400，`field` 为 `interests`

### Requirement: 方法、媒体类型与鉴权口径

两个端点 MUST 只接受规定方法，其他方法 MUST 返回 HTTP 405 与 `code=40500`；`PUT` 的 `Content-Type` 非 `application/json` 时 MUST 返回 HTTP 415 与 `code=41500`；方法或媒体类型失败 MUST NOT 修改资料。两个端点 MUST 要求有效 `auth_token`：缺失或无效 MUST 返回 401 与 `40100`；`email_unverified` MUST 返回 403 与 `40300`；`locked` MUST 返回 423 与 `42300`。

#### Scenario: 方法不允许

- **WHEN** 对 `/api/me/profile` 提交 `DELETE`
- **THEN** 返回 HTTP 405 与 `code=40500`
- **AND** 资料保持不变

#### Scenario: 媒体类型不正确

- **WHEN** 以 `text/plain` 提交 `PUT`
- **THEN** 返回 HTTP 415 与 `code=41500`

#### Scenario: 无凭证

- **WHEN** 不带 `auth_token` 访问任一端点
- **THEN** 返回 HTTP 401 与 `code=40100`，`data` 为 `null`

#### Scenario: 未验证与锁定账号

- **WHEN** 分别以 `email_unverified` 与 `locked` 账号访问
- **THEN** 依次返回 403 与 `40300`、423 与 `42300`

### Requirement: 字段级错误的排列顺序

多个字段同时校验失败时，`data.fields` 的顺序 MUST 为 `nickname`、`avatarUrl`、`bio`、`interests`；每项 MUST 含 `field` 与可直接展示的 `message`；顶层 `message` MUST 非空。

#### Scenario: 多字段同时失败

- **WHEN** 同时提交非法昵称、非法头像、超长简介与超量兴趣
- **THEN** 返回 HTTP 400 与 `code=40000`
- **AND** `data.fields` 按 `nickname`、`avatarUrl`、`bio`、`interests` 排列
- **AND** 顶层 `message` 非空
