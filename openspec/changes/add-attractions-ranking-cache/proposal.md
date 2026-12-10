# Proposal

## Why

首页热门景点排行榜（`GET /api/home/attractions` 默认 TOP8）是首页唯一高频重复读、又直接查 MySQL 的端点：当前每次请求都走 `HomeController` → `JpaAttractionStore` → 同一条 `ORDER BY rating DESC, id ASC LIMIT 8` 查询。数据量只有 10 行、查询本身在毫秒级以内，因此本变更**不是性能救火**，而是为后续景点写 API 与多实例部署预留读扩展点：把重复读从数据库摘出来，并把缓存失效的接入点提前定义清楚。

选择现在做，是因为当前还没有景点写接口——只有一条默认读路径需要缓存，key 单一、无失效依赖、改动面最小。推迟到景点写 API 上线后再补缓存，需要同时改读服务与写路径，回归面更大。

## What Changes

- 后端引入 `spring-boot-starter-data-redis` 与 Redis 连接配置（默认 `localhost:6379`，可由环境变量覆盖）
- 新增 `service/AttractionRankingService`：默认 TOP8 请求先读缓存，未命中回源 `AttractionStore` 并回写；携带 `city` / `topic` 或自定义 `limit` 的请求直查数据库，完全不经过缓存
- 新增缓存端口与两个实现：Redis 实现（生产）与内存实现（测试、以及关闭缓存开关时使用）
- 缓存 key 固定为 `spot:ranking:default`，TTL 默认 5 分钟（`app.ranking-cache.ttl` 可覆盖）；不提供主动失效入口
- Redis 不可用时 fail-open：异常不外抛、回源数据库，端点仍返回 HTTP 200 且 `code=0`
- `HomeController` 的委派目标由 `AttractionStore` 改为 `AttractionRankingService`；响应形状与字段集合不变
- 修改 `attractions-catalog` 规格：默认榜单的实时性口径由「数据库唯一实时真源」改为「缓存窗口内最终一致」，并新增缓存窗口与 Redis 故障降级两条场景

## Out of Scope

- 不缓存筛选组合（`city` / `topic`）与自定义 `limit` 的结果
- 不做主动失效：不建清缓存端点、不接 `@CacheEvict`、不改景点写路径（景点写 API 尚不存在）
- 不缓存分页列表 `GET /api/attractions` 与景点详情
- 不缓存热门帖子与运营卡片（仍读静态目录）
- 不做多级缓存（本地 Caffeine + Redis）、不做查询优化或索引调整
- 不做 Redis 集群 / 哨兵 / 密码鉴权，只支持单机连接
- 前端零改动（缓存对调用方不可见）

## Capabilities

### New Capabilities

（无新增能力）

### Modified Capabilities

- `attractions-catalog`: 「景点目录以数据库为唯一数据源」的实时性口径改变——首页默认 TOP8 允许最长 5 分钟延迟，带筛选或自定义条数的请求仍实时反映数据库；新增 Redis 不可用时降级到数据库的行为要求与对应场景。

## Impact

- `backend/pom.xml`：新增 `spring-boot-starter-data-redis`
- `backend/src/main/resources/application.yml`：新增 Redis 连接与 `app.ranking-cache` 配置
- 新增代码：`service/AttractionRankingService`、`cache/` 下的缓存端口与两个实现、`config/` 下的缓存属性类
- 改造：`controller/HomeController` 的委派目标与其测试
- 测试环境：`mvn test` 不得依赖运行中的 Redis（6379 当前未监听），需以内存实现或关闭开关通过
- 运维：生产需提供 Redis 实例；缺失时端点仍可用，但每次回源数据库
- 契约：`GET /api/home/attractions` 的响应形状与字段不变，`ApiContractSnapshotTest` 快照不需要更新
- 文档：新增 `docs/decisions/0012-attractions-ranking-cache.md`，说明与 ADR-0011「计数不放 Redis」的取舍差异与回退方式
