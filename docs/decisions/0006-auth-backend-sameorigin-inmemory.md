# ADR-0006：认证后端采用同域单源转发、内存存储与状态对齐的错误码

- 状态：已采纳
- 日期：2026-12-06
- 决策者：项目维护者
- 取代：ADR-0005 中「未开启 mock 时返回 `404/40400`」一条（其余仍然有效）

## 背景

`add-auth-pages` 已把登录/注册页与同源 mock 端点钉在 57 条 E2E 与 204 条单测上，但真实链路尚不存在：`AUTH_MOCK` 未开启时端点直接 404，没有账号、没有会话。

`add-auth-backend` 需要决定四件事，每一件都会限制后续选择：

1. 浏览器访问后端的路径（同域转发还是跨源直连）；
2. 账号数据放在哪里（进程内存还是 MySQL + JPA）；
3. 错误码与 HTTP 状态怎么对应（沿用「非 404 的 4xx 一律 `40000`」还是按状态分段）；
4. 反向代理后 cookie 的 `Secure` 从哪里取。

## 决策

### D1 同域单源：浏览器只认 Next，后端只接收服务器间请求

登录/注册仍由 `frontend/app/api/auth/{login,register}/route.ts` 承接；`AUTH_MOCK=1` 时走 mock，否则由 `frontend/lib/auth-proxy.ts` 转发到 `BACKEND_URL`（默认 `http://localhost:8081`）。

- 转发必须显式搬运 `Cookie`、`content-type` 与 `X-Forwarded-Proto`；服务端 `fetch` 不继承浏览器 cookie。
- 上游的多条 `Set-Cookie` 用 `Headers.getSetCookie()` 逐条回传，单值 `set()` 会只剩一条。
- 拿不到上游响应时降级为 `502` / `code=50200` + 固定文案，且不下发任何 `Set-Cookie`。
- `next.config.ts` 的 `rewrites` 被否决：它会让 mock 无处安放。

### D2 存储用进程内存，不引入数据库

`UserStore` / `RefreshTokenStore` / `LoginAttemptStore` 三个接口 + `ConcurrentHashMap` 实现，接口只暴露领域对象，不暴露 `Map`。

- 进程重启 = 全员登出、失败计数清零。
- 只允许单实例部署：失败计数在各实例的堆里，多实例会让锁定永不触发。
- 记录只增不减，没有 TTL 清理线程。
- 将来换 MySQL 时只替换 store 实现，服务层与规格不动；`database-convention` 的 14 条约束本期不适用，因为不建表。

### D3 错误码按 HTTP 状态分段

`ErrorCode` 新增 `40100` / `40300` / `42300` / `40500` / `41500`，`toErrorCode` 不再把非 404 的 4xx 折叠成 `40000`。

- 字段级错误形状由裸数组改为 `data: { fields: [{field, message}] }`，与前端 `normalizeApiFailure` 对齐。
- `405`、`415` 的 `code` 变化对外属 **BREAKING**；仓内无任何断言依赖旧值，实际影响为零。

### D4 `Secure` 与部署前提

`Secure` 判定顺序固定为「`X-Forwarded-Proto` → 请求协议 → 默认 http」。部署时反向代理 MUST 透传 `X-Forwarded-Proto`，否则生产会静默丢 `Secure`。

## 备选方案与取舍

| 方案 | 优点 | 代价 | 为什么未采纳 |
| --- | --- | --- | --- |
| 浏览器直连 8081 | 少一跳 | 需要 `allowCredentials(true)`、来源白名单、`credentials:'include'`，生产不同主域还要 `SameSite=None; Secure` 与 CSRF 重设计 | 换来的是「少一跳」，不划算；同域转发没有任何跨源配置 |
| `next.config.ts` rewrites 反向代理 | 配置少 | mock 无处安放，只能退回 MSW 或 `page.route()` | mock 已被 57 条 E2E 依赖，两者都在 `add-auth-pages` 被否决 |
| JPA + MySQL | 真实持久化，可多实例 | 一个 change 撑成两个主题，还要逐条落地 `database-convention` 的 14 条约束 | 本期目标是「真实链路跑通 + 契约被测试钉死」，不是持久化 |
| H2 内存数据库 | 连 SQL 一起验证 | 仍要 JPA 依赖与实体映射，pom 与配置显著变重 | 收益只在 SQL 层，本期不需要 |
| 上游不可达时返回裸 `502` | 实现最简单 | 前端退化成「网络错误」，掩盖「后端没起来」这个事实 | 信封归一后前端无需改动即可展示提示 |
| 保留「未开启 mock 返回 404」 | 不改既有断言 | 真实链路永远走不通 | 与本 change 的目的直接冲突；改为转发 |

## 后果

**正面**

- 关闭 `AUTH_MOCK` 后，页面到后端的链路真实可用，且页面与组件零改动。
- 切换只在运行时发生（`AUTH_MOCK` 在请求时读取），回滚不需要重新构建。
- 错误码与 HTTP 状态一一对应，前端不再需要按状态猜语义。

**负面 / 需要承担的代价**

- 内存方案只允许单实例；重启即登出，且账号无持久化承诺。
- 转发层多了一条「上游不可达」的降级路径，需要单测覆盖而非只在生产暴露。
- `X-Forwarded-Proto` 是部署契约：漏配不会报错，只会静默丢 `Secure`。
- 跨实例的水平扩展、IP 维度限流、CSRF 令牌本期都不做，留待后续 change。

**触发重新评估的条件**

- 需要多实例部署或数据持久化时（换 store 实现 + `database-convention` 落地）
- 前后端改为不同主域部署时（`SameSite` / CORS / CSRF 需重新设计）
- 引入 IP 维度限流或 CSRF 令牌时

## 关联

- 变更：`openspec/changes/add-auth-backend/`
- 设计：`openspec/changes/add-auth-backend/design.md`（D1–D13）
- 规格：`openspec/changes/add-auth-backend/specs/auth-api/spec.md`、`specs/api-convention/spec.md`、`specs/auth-pages/spec.md`
- 上游契约：`docs/specs/auth/core-contract.md`（Scenario 23 已随本变更修订）
- 前序决策：`docs/decisions/0005-auth-pages-mock-first.md`
