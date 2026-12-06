# 设计：dev profile 种子账号

## D1 用 `@Profile("dev")` 装配，而不是配置开关

种子账号是**给开发者用的**，不是给运维用的。用 profile 做闸门，误触发的前提是「部署时把 `dev` 写进启动参数」，比「忘了关某个 `enabled: true`」更罕见，也更显眼。

被否决的方案：

| 方案 | 否决理由 |
| --- | --- |
| `app.auth.dev-seed.enabled=false` 开关 | 默认关也对，但一次配置误抄到生产就是静默落一个已知口令的账号，风险面更大 |
| `CommandLineRunner` 无条件跑 | 生产会直接建账号，不可接受 |
| 启动时若库为空则自动建号 | 语义是「空库兜底」，会和「注册即沉默」的口径混淆，且无法解释为什么生产不建 |

## D2 三种已有状态的收敛策略

| 启动时账号状态 | 动作 | 理由 |
| --- | --- | --- |
| 不存在 | 创建 `ACTIVE` + 配置口令 | 主路径 |
| `ACTIVE` | 什么都不做 | 避免每次重启都重置口令，开发者想临时改本地口令时不会被覆盖 |
| 非 `ACTIVE`（未验证/锁定/已注销） | 覆盖为 `ACTIVE` + 配置口令 + `passwordChangedAt=now` | 账号来自未知来源，只有重置口令才能兑现「一定可登录」；同时让旧 token 失效 |

`passwordChangedAt` 必须一起更新，因为 `AuthService.currentUser` 用 `issuedAt < passwordChangedAt` 判定旧 token 失效——只改状态不改这个时刻，等于留下一个仍然有效的 access token。

## D3 口令来源：`application-dev.yml` 默认值，可被环境变量覆盖

```yaml
app:
  auth:
    dev-seed:
      email: ${DEV_SEED_EMAIL:demo@example.com}
      password: ${DEV_SEED_PASSWORD:Password123}
```

`Password123` 是**公开的本地开发口令**，写在 `application-dev.yml` 里、且只在 dev profile 生效，不属于「写入凭据」的红线。生产环境没有这个 profile，因此取不到这个值。

## D4 只在启动时跑一次，不做定时重放

`ApplicationRunner` 一次执行即可覆盖「进程内存存储随即重启清空」的全部情形。不做定时补种：那会让开发过程中手动注销的账号莫名复活，行为不可预期。

## D5 不改现有服务层

种子逻辑直接操作 `UserStore` + `PasswordService`，不复用 `AuthService.register`。原因：`register` 的语义是「一定落成未验证」，复用它会污染注册口径；而种子需要的是「落成已激活」。

## 风险

| 风险 | 处置 |
| --- | --- |
| 有人把 `dev` profile 带到线上 | 已在设计里承认：需要 `dev` 出现在启动参数才会触发；部署侧可用 `spring.profiles.active` 白名单约束 |
| 与 `InMemoryUserStore` 的生命周期不一致 | 进程内存储每次启动为空，种子每次都会走「不存在 → 创建」，与「重启即登出」的既有取舍一致 |
| 账号 id 与雪花 id 形态不同 | 种子 id 用固定前缀 `dev-seed-1`，仅 dev 可见；对外响应字段只是字符串，不破坏契约 |

## 回滚

删除 `auth/dev` 包与 `application-dev.yml` 即完全回退；数据库/存储无持久化副作用，无需数据修复。

## 兼容性

- 默认 profile 的装配结果与现状完全一致（无新增 bean）。
- 既有接口的请求/响应契约零变化。
- 前端零改动；关掉 `AUTH_MOCK` 后即可用种子账号打通真实链路。
