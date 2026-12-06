# Spec Delta

## ADDED Requirements

### Requirement: 登出端点清除两枚 cookie 并撤销 refresh

`POST /api/auth/logout` SHALL 在任意凭证状态下返回 HTTP 200、`code=0` 与 `data=null`，并下发两枚清除型 `Set-Cookie`（`auth_token` 与 `refresh_token`）。请求携带有效 `refresh_token` 时 SHALL 撤销其所属轮换链上的全部 refresh。该端点 MUST NOT 因账号处于 `locked`、`email_unverified` 或 `deleted` 而拒绝。

#### Scenario: 携带 refresh 登出

- **WHEN** 携带有效 `refresh_token` 调用登出端点
- **THEN** 返回 200，并下发两枚清除型 `Set-Cookie`
- **AND** 随后用该 `refresh_token` 续期返回 401

#### Scenario: 无凭证登出

- **WHEN** 未携带任何 cookie 调用登出端点
- **THEN** 返回 200 与两枚清除型 `Set-Cookie`，不出现 4xx

#### Scenario: 锁定账号登出

- **WHEN** 账号处于 `locked` 状态时调用登出端点
- **THEN** 返回 200，MUST NOT 返回 423

#### Scenario: 方法错误

- **WHEN** 以 GET 或 PUT 请求登出端点
- **THEN** 返回 HTTP 405 与 `code=40500`，响应中不含 `Set-Cookie`

## MODIFIED Requirements

### Requirement: 业务端点失败的凭证清除口径

登录失败（400、401、403、423）MUST NOT 下发任何 `Set-Cookie`，包括清除型。受保护端点返回 401 与 `40100` 时 SHALL 只下发清除 `auth_token` 的 `Set-Cookie`，MUST NOT 在同一响应清除 `refresh_token`。两枚同时清除只允许发生在续期端点的失败路径与登出端点。

#### Scenario: 登录失败不清凭证

- **WHEN** 分别触发登录的 400、401、403、423 四种失败
- **THEN** 四次响应中均不含任何 `Set-Cookie`

#### Scenario: 业务端点 401 只清 access

- **WHEN** `GET /api/auth/me` 因凭证无效返回 401
- **THEN** 响应携带清除 `auth_token` 的 `Set-Cookie`，且不携带针对 `refresh_token` 的 `Set-Cookie`

#### Scenario: 登出同时清除两枚

- **WHEN** 调用 `POST /api/auth/logout`
- **THEN** 同一响应中同时携带针对 `auth_token` 与 `refresh_token` 的清除型 `Set-Cookie`
