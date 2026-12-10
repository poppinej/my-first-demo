# Tasks

## 1. 依赖与配置骨架

- [x] 1.1 在 `backend/pom.xml` 加入 `spring-boot-starter-data-redis`；验证：`mvn -f backend/pom.xml -q -DskipTests compile` 退出码 0
- [x] 1.2 在 `backend/src/main/resources/application.yml` 加 `spring.data.redis.host/port`（由 `REDIS_HOST` / `REDIS_PORT` 覆盖，默认 `localhost:6379`）与 `app.ranking-cache.enabled` / `app.ranking-cache.ttl`（默认 `5m`）；验证：`mvn -f backend/pom.xml -q -Dtest=HomeControllerTest test` 在 6379 未监听时仍绿
- [x] 1.3 在 `backend/src/test/resources/config/application.yml` 加 `app.ranking-cache.enabled: false`；验证：同上测试仍绿，且启动日志无 Redis 连接重试
- [x] 1.4 新增 `docs/decisions/0012-attractions-ranking-cache.md`，写明与 ADR-0011 的范围差异、一致性窗口与开关回退方式；验证：文件存在，`openspec validate --all --strict --no-interactive` 仍绿

## 2. 缓存端口与配置属性（测试先行）

- [x] 2.1 先写 `backend/src/test/java/com/learn/app/config/RankingCachePropertiesTest.java`：默认 `enabled=true`、`ttl=5m`，并可用 `app.ranking-cache.ttl=90s` 覆盖；验证：`mvn -f backend/pom.xml -q -Dtest=RankingCachePropertiesTest test` 失败（RED）
- [x] 2.2 新增 `backend/src/main/java/com/learn/app/config/RankingCacheProperties.java`（`@ConfigurationProperties("app.ranking-cache")`，`Duration ttl` 默认 5 分钟）；验证：2.1 的测试转绿
- [x] 2.3 新增 `backend/src/main/java/com/learn/app/cache/RankingCache.java` 端口（`get` / `put`，值类型 `List<AttractionSummaryDTO>`）与 `backend/src/test/java/com/learn/app/support/FakeRankingCache.java`；验证：`mvn -f backend/pom.xml -q test-compile` 退出码 0

## 3. 默认榜单缓存判定（测试先行）

- [x] 3.1 先写 `backend/src/test/java/com/learn/app/service/AttractionRankingServiceTest.java`：默认路径未命中时调 store 一次并 put 一次、命中时不调 store、`city`/`topic` 非空与 `limit=5` 时既不 get 也不 put、缓存值为空列表时命中且不回源；验证：`mvn -f backend/pom.xml -q -Dtest=AttractionRankingServiceTest test` 失败（RED）
- [x] 3.2 新增 `backend/src/main/java/com/learn/app/service/AttractionRankingService.java`（构造注入 `AttractionStore` 与 `RankingCache`，key 固定 `spot:ranking:default`，只有 `city==null && topic==null && limit==8` 走缓存）；验证：3.1 的测试转绿
- [x] 3.3 重构 service 的命中判定为单一私有方法并保持测试绿；验证：`mvn -f backend/pom.xml -q -Dtest=AttractionRankingServiceTest test` 退出码 0

## 4. Redis 适配器与降级（测试先行）

- [x] 4.1 先写 `backend/src/test/java/com/learn/app/cache/RedisRankingCacheTest.java`（mock `StringRedisTemplate`）：`put` 写入 JSON 且传入 5 分钟 TTL、`get` 命中反序列化、未命中返回空、模板抛异常时 `get` 返回空且 `put` 不抛；验证：`mvn -f backend/pom.xml -q -Dtest=RedisRankingCacheTest test` 失败（RED）
- [x] 4.2 新增 `backend/src/main/java/com/learn/app/cache/RedisRankingCache.java`（`ObjectMapper` + `TypeReference`，读写异常只记 warn 并按未命中处理）；验证：4.1 的测试转绿
- [x] 4.3 新增 `backend/src/main/java/com/learn/app/cache/NoOpRankingCache.java` 并按 `app.ranking-cache.enabled` 条件装配两个实现；验证：`mvn -f backend/pom.xml -q -Dtest=RedisRankingCacheTest,HomeControllerTest test` 退出码 0

## 5. 控制器接线与契约回归（测试先行）

- [x] 5.1 先写 `backend/src/test/java/com/learn/app/controller/HomeRankingCacheIntegrationTest.java`（`@SpringBootTest` + `@Primary` `FakeRankingCache`）：连续两次请求默认排行榜后 `FakeRankingCache` 恰好收到一次 `put`，且第二次响应与第一次一致；验证：该测试失败（RED，controller 仍直连 store）
- [x] 5.2 把 `backend/src/main/java/com/learn/app/controller/HomeController.java` 的景点委派目标改为 `AttractionRankingService`，响应形状不变；验证：5.1 转绿
- [x] 5.3 回归既有契约与筛选行为；验证：`mvn -f backend/pom.xml test` 全绿（含 `HomeControllerTest`、`AttractionControllerTest`、`ApiContractSnapshotTest`），且 `docs/api/openapi.json` 无需变更

## 6. 验收与门禁

- [x] 6.1 无 Redis 场景人工验证：停用 6379 启动后端，`curl http://localhost:8081/api/home/attractions` 返回 HTTP 200、`code=0`、8 条数据，日志出现缓存降级 warn；验证：响应与日志（本机已有 Redis 服务在跑，改用 `REDIS_PORT=6390` 模拟不可达，等价于 6379 无服务：HTTP 200 / `code=0` / 8 条，日志两条 WARN `RedisConnectionFailureException`）
- [x] 6.2 有 Redis 场景人工验证：`docker run --rm -d -p 6379:6379 redis:7-alpine` 后启动后端，连续两次请求默认排行榜，第二次命中缓存（日志或耗时对比）；再请求 `?city=beijing` 确认未命中缓存键；验证：两次请求输出与日志（docker 不可用，直接用本机 Redis 6379：首次请求后 key 出现 `ttl=300`，3s 后第二次请求 `ttl=297` 只递减未重置，`?city=beijing` 后 `ttl` 仍 297；两次响应 SHA256 一致；city 响应 3 条、形状不变）
- [x] 6.3 运行完整门禁；验证：`node .harness/gates/check.mjs` 退出码 0（结果：`[gate] 通过 10/10`，日志 `.tmp-verify/gate-final-cache.log`）

## Workflow follow-up

- 在 `backend/` 子仓库提交并推送到 `main`，再回顶层提交子模块指针。
- 评审通过后归档变更：`openspec archive add-attractions-ranking-cache`。
