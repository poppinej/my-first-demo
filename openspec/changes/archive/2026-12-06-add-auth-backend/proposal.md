# Proposal

## Why

前端三张认证页（能力 `auth-pages`）已经落地，被 57 条 E2E 与 204 条单测钉住，但它们对接的是同源 mock：只有 `AUTH_MOCK=1` 时才响应，未开启一律 404。也就是说，注册、登录、会话续期、令牌校验这条链路**在真实世界里仍然不存在** —— 页面能点，但没有账号，也没有会话。

现在做的理由：`auth-pages` 已经把请求体形状、四种失败语义、两枚 cookie 的属性全部写成规格并被测试覆盖，后端只需实现同一份契约，改动面被压到最小。推迟的代价：后续所有依赖"当前用户"的能力（受保护页面、发帖、AI 助手配额）都无处挂载，只能继续堆 mock，而 mock 与真实行为的漂移会随页面数量线性放大。

## What Changes

- 新增后端能力 `auth-api`：注册、登录、会话续期、当前用户四个端点，以及它们共享的字段约束、状态判定顺序、错误码、凭证下发与清除口径。
- 修正两处既有实现偏差：
  - 字段级错误从裸数组改为 `data: { "fields": [...] }`。现在 `GlobalExceptionHandler` 把 `List<FieldViolation>` 直接当作 `data`，而前端 `normalizeApiFailure` 读的是 `data.fields`，形状错位导致 400 的字段明细在前端永远拿不到。
  - **BREAKING** 错误码段位与 HTTP 状态对齐：新增 `40100`/`40300`/`42300`/`40500`/`41500`，`toErrorCode` 不再把非 404 的 4xx 一律折叠成 `40000`。405 与 415 响应的 `code` 从 `40000` 变成 `40500`/`41500`。
- 前端 `/api/auth/{login,register}` 两条 route handler 从 mock 切换为向 Spring 转发；`AUTH_MOCK=1` 时仍走 mock，页面与组件零改动。
- 存储采用进程内内存实现，不引入 JPA / MySQL / Flyway（见 Out of Scope）。

## Capabilities

### New Capabilities

- `auth-api`: 后端认证接口的可观察契约 —— 注册、登录、会话续期、令牌校验四个端点的字段约束、状态判定顺序、错误码、cookie 下发与清除口径。

### Modified Capabilities

- `api-convention`: 参数校验失败的响应形状由裸数组改为 `data.fields`；新增"错误码前三位必须与 HTTP 状态一致"的强制要求。

## Out of Scope

- **数据库层**：不引入 JPA、Flyway、MySQL 与 datasource。数据放在进程内存，重启即全部丢失。`database-convention` 的 14 条约束本期不适用于新表，因为本期不建表。
- **账号生命周期**：不做改密、找回密码、真实邮件发送、登出端点。未验证账号只做状态判定与惰性回收，不发信。
- **前端接入面**：不新建 `/api/auth/refresh`、`/api/auth/me` 的前端路由，不做受保护页面与登录入口（首页导航的登录入口另开 change）。
- **水平扩展**：内存方案只允许单实例部署，不做会话共享。
- **防护加固**：不做 IP 维度限流与 CSRF 令牌。同源 + `SameSite=Lax` 支撑当前形态；跨站场景未开启。
- **锁定策略的可配置化**：阈值与时长写进配置，但不做按用户/按 IP 的差异化策略。

## Impact

**backend**

- 新增 `com.learn.app.auth`：`controller`、`service`、`store`（内存实现）、`token`。
- `common/ErrorCode` 扩容五个枚举；`common/GlobalExceptionHandler` 的形状与映射调整。
- `pom.xml` 新增两个一次性工具依赖：`spring-security-crypto`（BCrypt）、`nimbus-jose-jwt`（HS256）。不引入 Spring Security 的过滤器链。
- `application.yml` 新增 `app.auth.*`（签名密钥、TTL、锁定阈值）；密钥只从环境变量读取，仓库内不出现任何值。

**frontend**

- `app/api/auth/{login,register}/route.ts` 改为转发；`lib/auth-mock.ts` 保留并在 `AUTH_MOCK=1` 时生效。
- 转发层需手工搬运 `Cookie` 与 `Set-Cookie`；`Secure` 判定改读 `X-Forwarded-Proto`，否则反向代理后生产环境会丢掉 `Secure`。

**规格与文档**

- 新增 `auth-api`、修改 `api-convention`；`auth-pages` 只改一条：把「未开启 mock 即返回 404」改为「未开启 mock 时转发到后端，上游不可达返回 502/50200」。mock 的其余需求原样保留，因为 E2E 继续走 mock。
- `docs/specs/auth/core-contract.md` 的 Scenario 23（注册即登录）需作废，与新规格对齐。
- 新增一条 ADR，记录同域部署、内存存储与错误码段位三项决策。

**部署与运维**

- 同域单源：`/` 与 `/api/auth/*` 都归 Next，浏览器从不直接访问 8081。反向代理必须保留 `X-Forwarded-Proto`。
- 进程重启 = 全员登出；只能在单实例下运行。
