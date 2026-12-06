# Spec Delta

## ADDED Requirements

### Requirement: 验证闭环的真实后端覆盖

注册、从 dev 发件箱取码、确认、登录与重发的完整闭环 SHALL 由连接真实后端的端到端套件覆盖；`AUTH_MOCK=1` 的套件 MUST NOT 断言验证成功、验证码已签发或账号已激活。

#### Scenario: 真实后端验证闭环

- **WHEN** 以 `dev` profile 启动后端，注册新邮箱、直连 `GET /api/dev/mailbox` 取码并提交确认
- **THEN** 确认返回 200，随后用原密码登录返回 200

#### Scenario: mock 套件只覆盖页面分支

- **WHEN** 以 `AUTH_MOCK=1` 运行验证页套件
- **THEN** 只断言输入、本地校验、跳转与错误展示，不断言验证码签发或账号激活
