# Spec Delta

## REMOVED Requirements

### Requirement: 开发代理转发接口请求

**Reason**: 浏览器侧 `/api` 代理是纯客户端渲染方案的产物。切换为服务端直连后，浏览器不再访问后端接口，该转发路径与其约束不再成立。

**Migration**: 无需迁移业务代码。页面展示与接口封装的行为由「服务端直连后端接口」与「首页在服务端渲染后端状态」两个 Requirement 覆盖；若手工调试需要浏览器直连后端，使用后端既有的 CORS 白名单。

## ADDED Requirements

### Requirement: 服务端直连后端接口

系统 SHALL 在服务端请求后端接口，后端地址 MUST 由环境变量 `BACKEND_URL` 提供，默认值为 `http://localhost:8081`；前端业务代码 MUST NOT 出现后端地址字面量。

#### Scenario: 使用默认地址

- **WHEN** 未设置 `BACKEND_URL` 时启动前端并访问首页
- **THEN** 服务端向 `http://localhost:8081` 发起健康检查请求，页面展示后端返回的状态

#### Scenario: 覆盖后端地址

- **WHEN** 将 `BACKEND_URL` 设置为另一个可访问的后端地址后启动前端
- **THEN** 服务端改为请求该地址，页面展示该后端返回的状态

#### Scenario: 业务代码不含后端地址

- **WHEN** 检索前端业务源码中排除环境变量默认值定义处与测试之后的 `http://localhost:8081` 字面量
- **THEN** 该字面量只出现在环境变量默认值定义处，页面与组件代码中不出现

### Requirement: 首页在服务端渲染后端状态

系统 SHALL 在返回给浏览器的初始 HTML 中包含后端状态或不可达提示，不需要浏览器先执行脚本才可见。

#### Scenario: 初始 HTML 包含状态

- **WHEN** 后端可达时请求首页
- **THEN** 响应 HTML 中已包含后端返回的状态值与应用名，浏览器在脚本执行前即可看到

#### Scenario: 初始 HTML 包含错误提示

- **WHEN** 后端不可达时请求首页
- **THEN** 响应 HTML 中包含后端不可达的提示文案，页面其余结构正常，且不是空白页
