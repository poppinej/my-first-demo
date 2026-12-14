# Spec Delta

## MODIFIED Requirements

### Requirement: 用户对象响应的字段白名单

`GET /api/auth/me` 在凭证有效且账号为 `active` 时 SHALL 返回 HTTP 200 与 `code=0`，`data` 为当前账号的用户对象。该对象键集合 MUST 恰为 `id`、`email`、`nickname`、`status`、`createdAt` 五项；`id` MUST 为十进制数字字符串；`nickname` MUST 为账号当前昵称，未设置时为 `null`，MUST NOT 用空串代替；`createdAt` MUST 为 UTC ISO-8601 毫秒精度。响应 MUST NOT 含匹配 `hash`、`salt`、`code` 的键名（大小写不敏感）。

#### Scenario: 正常返回

- **WHEN** 携带有效 token 访问该端点且账号为 `active`
- **THEN** 返回 HTTP 200，`code` 为 `0`，`data` 键集合恰为上述五项

#### Scenario: 标识以字符串呈现

- **WHEN** 检查响应中的 `id`
- **THEN** 其类型为字符串，内容为十进制数字，与库中整数逐位一致

#### Scenario: 越界字段判定为缺陷

- **WHEN** 响应中出现 `passwordHash`、`salt` 或作为用户属性的 `code`
- **THEN** 该响应判定为缺陷，与这些键的取值是否为空无关

#### Scenario: 非 active 状态的映射

- **WHEN** 携带有效 token 分别访问状态为 `email_unverified`、`locked`、`deleted` 的账号
- **THEN** 依次返回 403 与 `40300`（`data` 为 `null`）、423 与 `42300`（`data` 仅含 `retryAfterSeconds`）、401 与 `40100`（与凭证无效同形）

#### Scenario: 昵称返回真实值

- **WHEN** 账号已保存昵称 `山野旅人`
- **THEN** 响应中 `nickname` 为 `山野旅人`

#### Scenario: 昵称未设置

- **WHEN** 账号从未保存过昵称
- **THEN** 响应中 `nickname` 为 `null`
- **AND** 不出现空字符串
