# Spec Delta

## MODIFIED Requirements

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
