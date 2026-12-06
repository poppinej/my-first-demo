# Spec Delta

## MODIFIED Requirements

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
