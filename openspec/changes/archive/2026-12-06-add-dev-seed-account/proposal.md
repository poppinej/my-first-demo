# 提案：dev profile 种子账号

## Why

`add-auth-backend` 落地后，注册一律把账号落成 `email_unverified`，而本期明确不做邮箱验证端点。于是真实后端上**没有任何账号能通过 `POST /api/auth/login`**：口令正确也一律 403 `请先完成邮箱验证`。

结果是 200 登录、`GET /api/auth/me` 200、`POST /api/auth/refresh` 换发与重放撤销这四条成功路径，在本地既无法人工验证，也无法联调前端真实链路（关掉 `AUTH_MOCK` 后前端只能看到 403）。

推迟的代价：每次要验成功路径都得临时改代码或依赖 MockMvc，结论不可复现；前端真实链路永远停在「未验证」分支上。

## What Changes

- 新增 **dev profile 专属**种子账号：以 `dev` profile 启动时，确保一个 `ACTIVE` 账号存在，口令取自配置。
- 默认 profile 与生产装配完全不变：不注册任何种子组件，行为与现状一致。
- 不新增 HTTP 端点、不改任何既有响应契约、不引入新依赖。

## 影响面

- 新增 `backend/src/main/java/com/learn/app/auth/dev/`（3 个类）
- 新增 `backend/src/main/resources/application-dev.yml`
- 既有 `AuthService`、`AuthController`、`InMemoryUserStore`、`PasswordService` 零改动

## Out of Scope

- 邮箱验证端点与真实邮件发送（`POST /api/auth/verify` 不在本变更内）
- 测试/预发/生产环境的数据初始化（本能力只在 `dev` profile 生效）
- 前端任何改动（真实链路已由 `add-auth-backend` 的转发层打通，本变更只补数据）
- 口令策略调整、权限模型、持久化存储落地
