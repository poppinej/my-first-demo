# Design

## Context

- 现有读路径：`HomeController.attractions()` 直接委派 `AttractionStore` → `JpaAttractionStore` → 单条 JPQL（`published` + `deleted_at IS NULL`，`ORDER BY rating DESC, id ASC LIMIT n`）。景点没有 service 层，仓库里也没有任何缓存设施与 Redis 依赖。
- 数据规模：种子 10 条景点、`rating` 无二级索引，查询在毫秒级以内。本设计的目标是**读扩展点**，不是解决已观测到的慢查询（动机见 proposal.md - Why）。
- 一致性现状：`attractions-catalog` 原口径要求端点在数据变更后立即反映数据库；本变更把默认榜单放宽为 ≤5 分钟窗口（delta 见 specs/attractions-catalog/spec.md）。
- 环境约束：本机 6379 未监听；`mvn test` 会启动完整 Spring 上下文并连 `wanderchina_test`，现有 `HomeControllerTest` / `AttractionControllerTest` / `ApiContractSnapshotTest` 都会真实请求 `/api/home/attractions`，因此测试**不得依赖运行中的 Redis**。
- 分层约束（`.qoder/rules/backend-conventions.md`）：controller 只做绑定 + `@Valid` + 委派；服务层不接 `HttpServletRequest`；依赖构造器注入；`src/main` 中 `Instant.now()` 保持 0 处。

## Goals / Non-Goals

**Goals:**

- 默认排行榜（无筛选、`limit=8`）命中缓存时不访问数据库，未命中回源后回写。
- 缓存服务不可用时端点行为与今天完全一致（fail-open）。
- 既有测试与门禁在无 Redis 的环境下全绿，且不修改断言口径。
- 为将来的景点写 API 预留唯一的失效接入点（端口方法已在，调用点暂缺）。

**Non-Goals:**

- 不缓存筛选组合、自定义 `limit`、分页列表与详情。
- 不做主动失效、管理端点、`@CacheEvict`、消息广播。
- 不做多级缓存、互斥锁防击穿、命中率指标、Redis 集群/哨兵/鉴权。
- 不调整 SQL、索引或 JPA 映射。

## Decisions

### D1 在 `service/` 新增 `AttractionRankingService`，而不是装饰 `AttractionStore`

controller 的委派目标换成 service，`AttractionStore` 与 `JpaAttractionStore` 保持不变。

- 备选：装饰器包一层 `CachingAttractionStore`——改动更小，但把缓存伪装成 repository 职责，将来写 API 想做失效时没有对应的服务层落点。
- 备选：`@Cacheable` + `RedisCacheManager`——声明式最省代码，但 TTL/序列化/fail-open 都要自定义 `CacheManager` 与错误处理，且测试默认会连真实 Redis；对单一 key 而言复杂度不划算。
- 选定理由：显式分支（命中 / 未命中 / 降级）可读可测，且与「controller → service → store」的分层方向一致。

### D2 缓存以端口 + 两个适配器表达

- 端口：`RankingCache`（`Optional<List<AttractionSummaryDTO>> get(String key)`、`void put(String key, List<...> value)`）。不提供 `evict`，避免造出没有调用者的 API。
- 适配器：`RedisRankingCache`（`StringRedisTemplate` + Jackson，TTL 由 Redis 服务端执行）、`NoOpRankingCache`（永远未命中，供关闭开关与测试使用）。
- 测试替身 `FakeRankingCache` 放 `src/test/.../support/`，与既有 `FakePostStore` 等保持一致。

### D3 只有「默认路径」进缓存，判定用原始参数语义

- 命中缓存的唯一条件：`city == null && topic == null && limit == 8`。
- key 固定 `spot:ranking:default`（不再拼 `{type}`：仓库没有 type 维度，拼一个不存在的维度只会制造无效前缀）。
- `?limit=8` 与缺省 `limit` 结果集相同，共用同一 key；`?limit=8&city=beijing` 因 `city` 非空不走缓存，不会串味。
- 备选（否决）：按 `limit/city/topic` 组合建 key——上界约 1500 个 key，且任一组合写错就污染默认榜单；当前只有一条高频路径，收益不足以承担这个基数。

### D4 TTL 与开关来自配置，不写死

- `app.ranking-cache.enabled`（默认 `true`）、`app.ranking-cache.ttl`（`Duration`，默认 `5m`，可由 `RANKING_CACHE_TTL` 覆盖）。
- TTL 交给 Redis 的 `SET ... PX` 执行，不引入应用侧过期判断，因此不需要注入 `Clock`（保持 `src/main` 中 `Instant.now()` 为 0）。
- 属性类放 `config/`，与 `HotPostConfig` / `OpsCardConfig` 的 `@ConfigurationProperties` 风格一致。

### D5 序列化用 JSON 数组，读失败按未命中处理

- 值类型是 `List<AttractionSummaryDTO>`（record，5 个字段），用 `ObjectMapper` + `TypeReference` 序列化；不引入 JDK 序列化。
- 读取时区分三种结果：命中（返回列表）、未命中（`Optional.empty()`）、异常（记录 warn 后按未命中处理）。写失败同样只记 warn。
- 捕获边界放在 `RedisRankingCache` 内（Lettuce 的连接失败与超时都是运行时异常），service 不需要 try/catch，也不会把缓存异常传播到 `GlobalExceptionHandler`。

### D6 测试环境默认关闭 Redis 适配器

- `RedisRankingCache` 加 `@ConditionalOnProperty(app.ranking-cache.enabled=true)`；未启用时装配 `NoOpRankingCache`。
- `src/test/resources/config/application.yml`（测试专用覆盖文件）里设 `app.ranking-cache.enabled=false`，因此既有三个 `@SpringBootTest` 类一行不改即可通过，且断言口径不变。
- 缓存行为由 `AttractionRankingServiceTest` 用 `FakeRankingCache` 覆盖；`RedisRankingCache` 用 mock 的 `StringRedisTemplate` 单测 TTL、JSON 形状与异常降级，不连真实实例。

### D7 空结果也缓存

- `data` 为空数组时照常写入缓存，避免对空数据集反复回源；代价是「新增首条景点」后默认榜单最长 5 分钟仍为空，已在规格的窗口条款内。

### D8 规格按「重启不清缓存」处理（A 方案）

- Redis 跨进程存活，`attractions-catalog` 原场景「重启后端即可见」不再成立；delta 已改为「等待缓存窗口后可见」，并新增窗口内允许旧结果、筛选/自定义条数实时、缓存不可用降级三组场景。
- 否决「key 拼进程启动时间」：重启即换 key 虽能保住旧场景字面，但会让多实例共享缓存失效，并需要在规格里解释一个无业务含义的前缀。

### D9 与 ADR-0011 的关系需要单独记录

ADR-0011 以「引入外部依赖与一致性窗口 / 当前规模不需要」否决了「计数放 Redis」。本变更范围不同（只读缓存、不做真源、窗口 ≤5 分钟、可随时用开关退回直读），但结论表面相反，因此新增 `docs/decisions/0012-attractions-ranking-cache.md` 记录范围差异、代价与回退方式。

## Risks / Trade-offs

- [10 行数据下缓存收益可能不可测] → 定位为扩展点而非提速；实施后做一次计时对比，若无可测收益仍保留能力，并在 ADR 里写明「不要在此基础上继续加缓存复杂度」。
- [TTL 到期瞬间并发回源（击穿）] → 当前流量单机低，不加互斥锁；记录为后续可选优化，不进入本变更。
- [最长 5 分钟的陈旧窗口会被误读为 bug] → 规格、proposal 与 ADR 三处声明；筛选请求不走缓存，运营验收用筛选结果即可即时确认数据落库。
- [fail-open 吞掉配置错误] → 每次失败打 warn 并带上异常类型；健康检查暂不感知缓存，是否做指标列为 Open Question。
- [多实例同时回写同一 key] → 值同源同构（同一数据库同一排序），互相覆盖无副作用。
- [测试环境长期关闭缓存，导致 Redis 适配器行为无人覆盖] → 用 mock 的 `StringRedisTemplate` 覆盖 TTL、JSON 与两类异常路径；不引入 Testcontainers（项目当前无该依赖，且本机 6379 不可用）。

## Migration Plan

1. 提供 Redis 实例（可选；缺失不阻塞发布）。
2. 发布后端：依赖与配置随包生效，`app.ranking-cache.enabled=true` 默认开启。
3. 验证：连续两次 `curl /api/home/attractions` 第二次来自缓存；停掉 Redis 后再次请求仍 200 且 `code=0`；带 `city` 的请求不走缓存。
4. 回滚：把 `app.ranking-cache.enabled` 设为 `false` 并重启即回到直读数据库；无数据库迁移、无接口变化，回滚不涉及数据修复。

## Open Questions

- 是否把缓存命中/失败做成 Micrometer 指标（当前项目未引入 actuator，不影响本次规格与任务拆分，可留到观测类 change）。
- 景点写 API 上线时，失效方式选 `evict` 单 key 还是短窗口内接受延迟，届时再定。
