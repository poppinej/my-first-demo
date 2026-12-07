# api-contract Specification

## Purpose

把后端实现的请求与响应形状变成可提交、可比对的机器可读契约，并让前端类型由它派生，使字段改名在前后端之间以类型检查失败的方式暴露，而不是在页面上表现为空值。

## Requirements

### Requirement: 契约覆盖全部对外端点

系统 SHALL 提供机器可读的契约文档，覆盖所有对外端点的路径、请求参数、请求体与响应体形状，且该文档的生成 MUST NOT 要求单独启动后端服务进程。

#### Scenario: 契约包含全部对外端点

- **WHEN** 读取生成的契约并列出其中的路径与方法
- **THEN** 恰包含 `/api/health`、`/api/home/ops-cards`、`/api/home/hot-posts`、`/api/home/attractions`、`/api/auth/register`、`/api/auth/login`、`/api/auth/refresh`、`/api/auth/logout`、`/api/auth/me`、`/api/auth/verify/confirm`、`/api/auth/verify/resend`

#### Scenario: 开发设施与容器兜底出口不进入契约

- **WHEN** 读取生成的契约中的路径集合
- **THEN** 不含 `/api/dev/mailbox` 与 `/error`

#### Scenario: 成功响应的载荷形状可分辨

- **WHEN** 检查 `GET /api/auth/me` 成功响应的 `data`
- **THEN** 其定义为含 `id`、`email`、`nickname`、`status`、`createdAt` 五个具名属性的对象，而不是无属性定义的空对象

#### Scenario: 生成过程不占用开发端口

- **WHEN** 重新生成契约
- **THEN** 过程中不监听 8081，也不要求 8081 上已有服务在运行

### Requirement: 契约快照提交并与实现保持一致

契约快照 SHALL 作为版本化文件提交在顶层 `docs/api/openapi.json`，且当后端实现与快照不一致时，契约检查 MUST 失败并指出重写命令。

#### Scenario: 快照落后于实现

- **WHEN** 后端新增端点、重命名字段或改变字段可空性后，未重写快照就执行契约检查
- **THEN** 检查失败，输出中指出快照与实现不一致，并给出重写快照的命令

#### Scenario: 按提示重写快照

- **WHEN** 以写模式执行契约检查
- **THEN** `docs/api/openapi.json` 被当前实现的内容整体覆盖，再次执行检查通过

#### Scenario: 快照已同步时不产生噪音

- **WHEN** 快照与实现一致时执行契约检查
- **THEN** 检查通过，且工作区中 `docs/api/openapi.json` 的内容不发生任何字节变化

### Requirement: 前端类型由契约快照派生

前端中代表后端形状的类型 SHALL 由契约快照派生，业务代码 MUST NOT 再手写同一形状的字段列表；派生结果作为版本化文件提交在 `frontend/lib/api-schema.d.ts`。

#### Scenario: 业务层只保留别名

- **WHEN** 检查 `frontend/lib` 与认证表单组件中代表后端形状的类型声明
- **THEN** 它们均为派生类型的别名，不含逐个罗列后端字段的手写接口

#### Scenario: 派生物落后于快照

- **WHEN** 快照更新后未重新生成派生物就执行门禁
- **THEN** 门禁在契约漂移检查阶段失败，输出中指出派生物已过期

#### Scenario: 派生物参与类型检查

- **WHEN** 执行前端类型检查
- **THEN** 派生物被纳入检查范围，且不因是生成文件而跳过

### Requirement: 字段改名在前端产生编译期失败

后端移除或重命名一个契约字段后，前端对旧字段的引用 MUST 在类型检查阶段报错，MUST NOT 只表现为运行时该字段为空值。

#### Scenario: 改名后前端引用报错

- **WHEN** 后端把用户响应中的 `nickname` 改名为 `displayName`，快照与派生物已同步重新生成，而前端仍有引用 `nickname` 的代码
- **THEN** 前端类型检查失败，输出定位到引用旧字段的文件与行

#### Scenario: 只改后端不改派生物时门禁先拦住

- **WHEN** 后端已改名并重写了快照，但派生物未重新生成
- **THEN** 门禁在契约漂移检查阶段失败，而不是以通过状态结束

#### Scenario: 前端 mock 层不受派生物影响

- **WHEN** 派生物重新生成后执行前端单元测试
- **THEN** mock 登录注册相关用例仍全部通过

### Requirement: 契约只描述形状不裁决行为

契约 SHALL 只描述请求与响应的形状；行为、错误语义与凭证口径以 `openspec/specs/` 下的能力规格为准，两者不一致时 MUST 以规格为准修正契约。

#### Scenario: 契约与规格冲突

- **WHEN** 契约中的错误码或响应信封与能力规格的表述不一致
- **THEN** 判定为契约缺陷，按规格修正契约，而不是反过来修改规格

#### Scenario: 凭证头不进入契约

- **WHEN** 检查认证端点的响应定义
- **THEN** 不包含 `Set-Cookie` 响应头的定义，cookie 的签发与清除口径仍由认证相关规格约束

### Requirement: 只暴露契约 JSON 不暴露交互式文档界面

系统 SHALL 只暴露契约 JSON 端点，MUST NOT 暴露交互式接口文档页面。

#### Scenario: 契约端点为 JSON

- **WHEN** 请求契约 JSON 端点
- **THEN** 返回 HTTP 200，`Content-Type` 为 `application/json`

#### Scenario: 交互式文档页面不可访问

- **WHEN** 请求常见的交互式文档页面路径（如 `/swagger-ui/index.html`、`/swagger-ui.html`）
- **THEN** 返回非 2xx，且响应为统一错误信封而不是文档页面
