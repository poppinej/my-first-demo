# 任务：dev profile 种子账号

## 1. 测试先行（RED）

- [x] 1.1 新增 `backend/src/test/java/com/learn/app/auth/dev/DevSeedAccountTest.java`：空库创建 active 账号、已存在 active 时不写入、已存在未激活时提升并重置口令、连续两次 seed 只有一个账号
- [x] 1.2 新增 `backend/src/test/java/com/learn/app/auth/dev/DevSeedAccountConfigurationTest.java`：`dev` profile 下注册 1 个 `ApplicationRunner`，默认 profile 下注册 0 个
- [x] 1.3 运行 `mvn -f backend/pom.xml test -Dtest=DevSeed*`，确认编译失败或断言失败，保留 RED 输出
      RED 证据：`[ERROR] 找不到符号 类 DevSeedAccount / 类 DevSeedAccountConfiguration / 类 DevSeedAccountProperties`（三个主类尚未存在，编译期失败）

## 2. 实现

- [x] 2.1 新增 `backend/src/main/java/com/learn/app/auth/dev/DevSeedAccountProperties.java`（`app.auth.dev-seed` 绑定，含默认值）
- [x] 2.2 新增 `backend/src/main/java/com/learn/app/auth/dev/DevSeedAccount.java`（按 D2 的三种状态收敛）
- [x] 2.3 新增 `backend/src/main/java/com/learn/app/auth/dev/DevSeedAccountConfiguration.java`（`@Profile("dev")` + `ApplicationRunner`，日志只打邮箱）
- [x] 2.4 新增 `backend/src/main/resources/application-dev.yml`（邮箱与口令可被 `DEV_SEED_EMAIL` / `DEV_SEED_PASSWORD` 覆盖）
- [x] 2.5 复跑 `DevSeed*` 测试至全绿，再跑全量 `mvn -f backend/pom.xml test`
      GREEN 证据：`DevSeedAccountTest` 6 条 + `DevSeedAccountConfigurationTest` 3 条共 9 条通过；全量 `Tests run: 111, Failures: 0, Errors: 0`

## 3. 验证与文档

- [x] 3.1 `node .harness/gates/check.mjs` 退出码 0
      `GATE_EXIT=0`，8/8 门禁通过（openspec / format×2 / lint / typecheck×2 / test×2）
- [x] 3.2 以 `dev` profile 起服务，实测登录 200 + 两枚 cookie、`GET /me` 200、`POST /refresh` 换发、旧 refresh 重放撤销
- [x] 3.3 `openspec validate --all --strict` 通过，并把实测结论写入本文件

## 实测记录（2026-12-06，本机 8081，`-Dspring-boot.run.profiles=dev`）

启动日志：`dev 种子账号已就绪：demo@example.com`（只出现邮箱，无口令）。

| 步骤 | 结果 |
| --- | --- |
| `POST /api/auth/login` demo@example.com / Password123 | 200 `{code:0}`，下发 `auth_token`（137 字符，Path=/，Max-Age=900）与 `refresh_token`（43 字符，Path=/api/auth/refresh，Max-Age=604800），均 HttpOnly + SameSite=Lax |
| `GET /api/auth/me` 带 auth_token | 200 `{"id":"dev-seed-1","email":"demo@example.com","nickname":null,"status":"active"}` |
| `POST /api/auth/refresh` 首次 | 200 `{code:0}`，refresh 值已换新（轮换生效） |
| 重放作废的旧 refresh | 401 `40100`，同时清除 `auth_token` 与 `refresh_token` |
| 重放后使用轮换出的新 refresh | 401 `40100`（整链撤销生效） |

默认 profile 反向验证：`DevSeedAccountConfigurationTest` 断言默认与 `prod` profile 下 `ApplicationRunner` 数量为 0；未带 dev 的实跑中登录 demo@example.com 返回 403 `40300`（账号不存在或未激活口径）。

验证脚本（本地临时文件，不纳入仓库）：`.tmp-verify/auth-dev-check.ps1`。
