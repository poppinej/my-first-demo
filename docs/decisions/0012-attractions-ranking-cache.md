# ADR-0012：首页景点排行榜的读缓存位置、粒度与降级

- 状态：已采纳（accepted）
- 日期：2026-12-10
- 决策者：项目维护者 + AI 编码代理

## 背景

首页热门景点排行榜（`GET /api/home/attractions` 默认 TOP8）每次请求都走 `HomeController` → `JpaAttractionStore` → `SELECT ... ORDER BY rating DESC, id ASC LIMIT 8`。表里只有 10 行种子数据，查询本身在毫秒级以内，**这不是一次性能救火**；加缓存的目的是在景点写 API 与多实例部署之前，先把「重复读」从数据库摘出来，并提前定义好缓存失效的接入点。

同时必须回应 ADR-0011 的一条否决记录：「计数放 Redis 计数器 | 高并发下更快 | 引入外部依赖与一致性窗口 | 当前规模不需要」。本 ADR 引入 Redis，因此要写清楚范围差异，避免后来的读者以为两条决策互相矛盾。

## 决策

### D1 缓存放在应用服务层，不放 repository

- 新增 `service/AttractionRankingService`，它是 controller 唯一的景点读取委派目标；`AttractionStore` / `JpaAttractionStore` 不感知缓存。
- 否决「装饰 `AttractionStore`」：改动更小，但把缓存伪装成数据访问职责，将来景点写 API 要做失效时没有服务层落点。
- 否决「`@Cacheable` + `RedisCacheManager`」：单 key 场景下，TTL、序列化与 fail-open 仍要自定义 CacheManager，收益不抵复杂度，且默认测试会连真实 Redis。

### D2 只缓存默认榜单，key 固定 `spot:ranking:default`

- 命中条件：`city == null && topic == null && limit == 8`。带筛选或自定义条数的请求直查数据库。
- 否决「按 `limit/city/topic` 组合建 key」：上界约 1500 个 key，任一组写错就污染默认榜单；当前只有一条高频路径。
- 否决「key 拼 `{type}`」：仓库没有 type 维度，拼一个不存在的维度只会制造无效前缀。

### D3 TTL 5 分钟，不做主动失效

- `app.ranking-cache.ttl` 默认 `5m`，由 Redis `SET ... PX` 执行；`app.ranking-cache.enabled` 控制适配器装配。
- 现状没有景点写接口，主动失效没有调用者；等写 API 上线时再决定是 `evict` 单 key 还是继续吃窗口延迟。
- 因此 `attractions-catalog` 的实时性口径放宽为「默认榜单允许最长 5 分钟延迟」，筛选请求仍然实时（delta 见 `openspec/changes/add-attractions-ranking-cache/specs/attractions-catalog/spec.md`）。

### D4 缓存不可用时 fail-open

- 读写异常在 `RedisRankingCache` 内吞掉并记 warn，读按未命中处理，端点始终返回 HTTP 200 + `code=0` + 数据库数据。
- 加缓存不能让可用性低于不加缓存：Redis 挂了只是回退到今天的路径，而不是返回 5xx。

### D5 测试不依赖 Redis 实例

- `src/test/resources/config/application.yml` 关闭缓存适配器，既有 `@SpringBootTest` 类一行不改、断言口径不动。
- `AttractionRankingServiceTest` 用 `FakeRankingCache` 覆盖命中/未命中/旁路；`RedisRankingCacheTest` 用 mock 的 `StringRedisTemplate` 覆盖 TTL、JSON 与异常降级。

## 与 ADR-0011 的关系

| 维度 | ADR-0011（计数） | 本 ADR（排行榜缓存） |
| --- | --- | --- |
| Redis 角色 | 若采纳则成为**计数真源** | 只是**读缓存**，真源仍是 MySQL |
| 一致性 | 计数必须与明细强一致 | 允许 ≤5 分钟窗口，且筛选请求实时 |
| 失败影响 | 计数错误会写进用户可见状态 | 失败只是回源数据库 |
| 回退方式 | 需要数据对账与补偿 | 开关置 `false` 重启即回到直读 |

结论：ADR-0011 的否决条件（真源 + 强一致 + 当前规模不需要）在本场景不成立，两者不冲突。

## 后果

**正面**

- 默认榜单命中时不再占用数据库连接与 JPA 装配；后续写 API 与多实例部署有一个明确的读扩展点。
- 失效面被压到单 key 单入口，任何一个实现错误最多影响「默认榜单的 5 分钟新鲜度」。
- Redis 缺失不改变端点契约，`ApiContractSnapshotTest` 快照无需更新。

**负面 / 需要承担的代价**

- 10 行数据下收益可能不可测；本 ADR 的定位是「扩展点」，不可在此基础上继续叠加缓存复杂度（多级缓存、击穿互斥锁、命中率指标）而不重新评估。
- 多了一个外部运行时依赖与一份配置面（host/port/enabled/ttl），运维要先确认 Redis 可用性。
- 「改库后重启即刻生效」不再成立，验收时须按缓存窗口表述（规格已同步）。

**触发重新评估的条件**

- 出现景点写 API → 需要决定失效方式（evict vs 等窗口），并补对应规格。
- 默认榜单 P95 或数据库连接使用率成为瓶颈 → 考虑筛选组合缓存或本地二级缓存，需重新评估 key 基数。
- 需要跨环境共享缓存、多实例一致性变复杂 → 评估连接池、超时与集群配置。

## 关联

- 规格：`openspec/specs/attractions-catalog/spec.md`（缓存窗口、筛选实时、降级）
- 变更：`openspec/changes/add-attractions-ranking-cache/`（design D1–D9）
- 前序决策：ADR-0011（计数不入 Redis）、ADR-0009（分层包结构）
- 实现：`backend/src/main/java/com/learn/app/` 下 `service/AttractionRankingService`、`cache/`、`config/RankingCacheProperties`
- 规则：`.qoder/rules/backend-conventions.md`、`.qoder/rules/api-conventions.md`
