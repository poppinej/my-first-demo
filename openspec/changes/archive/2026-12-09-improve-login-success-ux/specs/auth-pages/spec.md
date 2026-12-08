# Spec Delta

## MODIFIED Requirements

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
