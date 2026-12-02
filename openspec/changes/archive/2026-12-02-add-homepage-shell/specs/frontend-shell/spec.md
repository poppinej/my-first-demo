# Spec Delta

## MODIFIED Requirements

### Requirement: 后端不可达时给出可读错误态

系统 SHALL 在 `/health` 诊断页的健康检查请求失败时展示错误提示，而不是白屏或静默失败（展示对象由 `/` 首页迁移至 `/health` 诊断页）。

#### Scenario: 后端未启动

- **WHEN** 后端未启动时打开 `/health` 诊断页
- **THEN** 页面显示后端不可达的提示文案，页面其余结构正常渲染，不出现未捕获异常

#### Scenario: 后端恢复后重试

- **WHEN** 在后端启动后重新触发一次检查
- **THEN** 错误提示消失并展示后端返回的状态

### Requirement: 首页在服务端渲染后端状态

系统 SHALL 在 `/health` 诊断页返回给浏览器的初始 HTML 中包含后端状态或不可达提示，不需要浏览器先执行脚本才可见（展示对象由 `/` 首页迁移至 `/health` 诊断页）。

#### Scenario: 初始 HTML 包含状态

- **WHEN** 后端可达时请求 `/health`
- **THEN** 响应 HTML 中已包含后端返回的状态值与应用名，浏览器在脚本执行前即可看到

#### Scenario: 初始 HTML 包含错误提示

- **WHEN** 后端不可达时请求 `/health`
- **THEN** 响应 HTML 中包含后端不可达的提示文案，页面其余结构正常，且不是空白页
