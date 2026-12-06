# Spec Delta

## ADDED Requirements

### Requirement: 会话闭环的真实后端覆盖

登录态、续期轮换、受保护页门禁与登出 SHALL 由连接真实后端的端到端套件覆盖；`AUTH_MOCK=1` 的套件 MUST NOT 断言任一账号的已登录态、续期成功或门禁放行。两套件 SHALL 可独立执行，mock 套件在后端未启动时 MUST 仍能通过。

#### Scenario: 真实后端会话套件

- **WHEN** 以 `dev` profile 启动后端并运行会话端到端套件
- **THEN** 种子账号登录后首页显示邮箱本地部分，`/assistant` 放行，登出后回到未登录态

#### Scenario: mock 套件不冒充已登录

- **WHEN** 以 `AUTH_MOCK=1` 且后端未启动运行套件
- **THEN** 只断言登录/注册的页面分支与未登录账户区，不断言已登录态、续期或门禁放行

### Requirement: 真实联调的启动前置与文档

真实后端套件运行前 SHALL 满足：后端以 `dev` profile 启动、`AUTH_JWT_SECRET` 不少于 32 字节、前端 `BACKEND_URL` 指向该后端且未设置 `AUTH_MOCK`。启动与重置命令 MUST 写入 `tests/e2e/README.md`，仓库根 README MUST 指向该文件。

#### Scenario: 按文档启动

- **WHEN** 按 `tests/e2e/README.md` 的步骤启动前后端并运行真实后端套件
- **THEN** 套件无需额外环境变量即可通过

#### Scenario: 前置条件缺失

- **WHEN** 后端未以 `dev` profile 启动或密钥长度不足
- **THEN** 套件报告前置条件未满足，而不是让用例随机失败
