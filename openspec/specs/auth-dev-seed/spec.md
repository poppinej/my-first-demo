# auth-dev-seed Specification

## Purpose

让本地与联调环境拥有一个可登录的已激活账号，从而验证「注册沉默、登录 200、续期轮换」这条在缺失邮箱验证端点时本不可达的链路；本能力只在 `dev` profile 下生效，不进入生产装配。

## Requirements

### Requirement: 种子账号仅在 dev profile 装配

系统 SHALL 仅在激活 `dev` profile 时注册种子账号组件；其它任何 profile（含未指定 profile 的默认启动）MUST NOT 因本能力创建、修改或提升任何账号。

#### Scenario: 默认 profile 启动

- **WHEN** 应用以未指定 profile 的方式启动
- **THEN** 上下文中不存在种子账号的 `ApplicationRunner`，登录端点对任意邮箱仍按既有口径响应（未注册邮箱返回 401）

#### Scenario: dev profile 启动

- **WHEN** 应用以 `dev` profile 启动
- **THEN** 存储中存在一个状态为 `active` 的账号，其邮箱取 `app.auth.dev-seed.email`（默认 `demo@example.com`）

### Requirement: 种子账号可登录且幂等

种子账号 SHALL 能用配置口令 `app.auth.dev-seed.password` 通过 `POST /api/auth/login` 取得会话；重复启动 MUST NOT 产生第二个账号。

#### Scenario: 全新进程登录成功

- **WHEN** 以 `dev` profile 启动后，用种子邮箱与种子口令调用 `POST /api/auth/login`
- **THEN** 返回 200 与 `{code: 0, message: "ok", data: null}`，并携带 `auth_token` 与 `refresh_token` 两枚 HttpOnly cookie

#### Scenario: 账号已存在且为 active

- **WHEN** dev 启动时种子邮箱已存在且状态为 `active`
- **THEN** 该账号的 `id`、口令哈希与 `createdAt` 均保持不变，不发生任何写入

#### Scenario: 账号已存在但未激活

- **WHEN** dev 启动时种子邮箱已存在且状态不是 `active`（未验证、锁定或已注销）
- **THEN** 该账号被收敛为 `active`，口令重置为配置口令，`passwordChangedAt` 更新为本次启动时刻，此前签发的 access token 随之失效

### Requirement: 种子口令不落日志

系统 MUST NOT 在日志中输出种子账号的口令；只允许输出邮箱与收敛结果。

#### Scenario: 启动日志

- **WHEN** dev profile 启动并完成种子
- **THEN** 启动日志中出现种子邮箱，但不出现口令明文
