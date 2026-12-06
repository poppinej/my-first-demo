# ADR-0007：dev profile 专属种子账号用于本地登录验证

- 状态：已采纳
- 日期：2026-12-06
- 决策者：项目维护者
- 关联：`add-dev-seed-account`，前提由 `add-auth-backend` 的注册语义决定

## 背景

`add-auth-backend` 按契约把注册做成「沉默且不签发会话」：账号落在 `email_unverified`，登录端点对未验证账号返回 `403/40300` 且不下发 cookie。这是正确的防枚举与状态机设计，但也带来一个直接后果：

**本期没有任何端点能把账号从 `email_unverified` 推到 `active`。**

于是登录的 200 路径在真实后端上不可达。人工验证、联调、以及任何依赖「已登录」的后续能力都做不了；单测能覆盖 403，却无法证明 200 链路真的通。

## 决策

新增 dev profile 专属的种子账号，只在 `@Profile("dev")` 下注册 `ApplicationRunner`，启动时把配置里的账号收敛到 `active`。

- 配置项：`app.auth.dev-seed.email` / `app.auth.dev-seed.password`，默认 `demo@example.com` / `Password123`，可用 `DEV_SEED_EMAIL`、`DEV_SEED_PASSWORD` 覆盖。
- 三种状态收敛：账号不存在则建为 `active`；已是 `active` 则不做任何写入；处于其他状态则提升为 `active`、重置为配置口令，并把 `passwordChangedAt` 前推到当前时刻。
- 日志只输出邮箱，不输出口令或口令哈希。
- 生产环境不激活 dev profile，因此该 bean 不存在；`application-dev.yml` 不在生产加载范围。

## 备选方案与取舍

| 方案 | 优点 | 代价 | 为什么未采纳 |
| --- | --- | --- | --- |
| 实现邮箱验证端点 | 打通真实产品路径，不留后门 | 需要邮件发送通道、验证 token 的存储与过期、重发限流，范围从「本地验证」扩成一个完整 change | 本期目标是让认证链路可验证，不是补齐邮箱生命周期；留待专门的 change |
| 测试专用 profile 造账号 | 不影响任何运行环境 | 只能在自动化测试里用，人工验证与联调仍然不可行 | 解决的是测试问题，不是本 ADR 的问题 |
| 生产也允许配置种子账号 | 部署即有一个可登录账号 | 公开渠道的口令一旦进生产就是真实凭据风险，且与「密钥不得入仓」的口径冲突 | 收益只在演示，风险不可控 |
| 手工调用内部接口提升状态 | 不加代码 | 没有这样的接口，且需要先有管理员身份 | 鸡生蛋问题 |

## 后果

**正面**

- `dev` 下登录 200、`/me`、`/refresh` 与重放撤销都可以人工跑通，契约里最难验证的一段有了实证。
- 种子账号幂等：重复启动不会重复建号，也不会覆盖已是 `active` 的账号。
- 默认口令是公开的开发口令，不构成凭据泄漏；生产拿不到这个 profile。

**负面 / 需要承担的代价**

- 这是一条**只服务开发环境的后门**，必须靠 profile 闸门保证不进生产；代码评审要盯住这一点。
- 若开发环境把 `passwordChangedAt` 前推到当前秒，同一秒内登录签发的 token 会被「失败关闭」判定为改密前签发。重试一次即可，属于已知的秒级精度边界（见 ADR-0006 相关的评审修复记录）。
- 种子账号随内存存储重启而重建，这既是限制也是重置手段。

**触发重新评估的条件**

- 实现邮箱验证或邀请制激活时，种子账号应删除或降级为纯测试夹具
- 需要多角色演示数据时，应扩展为可配置的数据集，而不是继续堆单账号

## 关联

- 变更：`openspec/changes/add-dev-seed-account/`
- 实现：`backend/src/main/java/com/learn/app/auth/dev/`
- 配置：`backend/src/main/resources/application-dev.yml`
- 前序决策：`docs/decisions/0006-auth-backend-sameorigin-inmemory.md`
