# Design

## Context

- 首页景点端点 `GET /api/home/attractions` 目前由 `config/AttractionCatalog` 读取启动时加载的 `classpath:attractions.json`（10 条），完成 city/topic 过滤、评分降序与 limit 裁剪。
- 数据层已就绪：JPA + Flyway（`V1` users、`V2` posts、`V3` post interactions），`ddl-auto=validate`，`BaseEntity` 提供 `id / created_at / updated_at / deleted_at / version`，主键由应用生成雪花、时间列由数据库写入。
- 既有分层惯例：`entity/` 实体、`repository/` 的 Store 接口 + Jpa 实现、枚举以 `VARCHAR + CHECK` 存小写码值（`PostStatus` + Converter 先例）。
- 动机与范围见 `proposal.md`，验收口径见 `specs/attractions-catalog/spec.md`。

## Goals / Non-Goals

**Goals:**

- 城市与景点落库，景点通过 `city_id` 引用城市，消除「城市散落五处」的继续扩散。
- 首页景点端点改读数据库，响应形状、参数语义、排序与空数组行为零变化。
- 种子数据覆盖首期字段，直接支撑 Phase 2（列表）与 Phase 3（详情）消费。

**Non-Goals:**

- 不新增对外 API、不改前端、不重新生成契约快照。
- 不实现城市运营行为（停用级联隐藏、城市 API、城市页面）。
- 不让 `featured_rank` 参与排序（首页仍是评分降序）。
- 不做英文内容与国际化。

## Decisions

### D1 城市以最小表并入本 change

建 `cities` 表（`slug` 唯一、`name`、`name_en` 可空、`status`），种子只放现有景点用到的 5 个城市。

- 否决「继续 VARCHAR 枚举」：漂移已成事实（CITIES 缺 `hangzhou`），入库会固化。
- 否决「拆独立 change 先行」：城市表本 change 内不交付任何可观察行为，单独成 change 无法独立验证，徒增流程往返（用户已确认并入）。

### D2 表结构与字段类型

`cities`：`id BIGINT PK`（雪花）、`slug VARCHAR(64) NOT NULL UNIQUE`、`name VARCHAR(64) NOT NULL`、`name_en VARCHAR(128) NULL`、`status VARCHAR(16) NOT NULL`（`active` / `disabled`，CHECK）、审计五列。`slug` 用 kebab-case CHECK（与 Controller 的 kebab 正则同口径；注意库为 `utf8mb4_0900_ai_ci`，REGEXP 不区分大小写，CHECK 只防格式不防大写，引入写入路径时再收紧列 collation）。

`attractions`：`id BIGINT PK`、`slug VARCHAR(64) NOT NULL UNIQUE`、`name VARCHAR(128) NOT NULL`、`name_en VARCHAR(256) NULL`、`summary VARCHAR(512) NOT NULL`、`description MEDIUMTEXT NOT NULL`、`cover_image_url VARCHAR(2048) NOT NULL`、`city_id BIGINT NOT NULL`（`KEY idx_attractions_city_id`，无物理外键）、`topic VARCHAR(32) NOT NULL`（CHECK：`history` / `nature` / `city-walk` / `food`）、`rating DECIMAL(2,1) NOT NULL`（CHECK `0 ≤ rating ≤ 5`）、`address VARCHAR(512) NOT NULL`、`opening_hours VARCHAR(512) NOT NULL`、`ticket_price VARCHAR(128) NOT NULL`、`booking_url VARCHAR(2048) NOT NULL`、`status VARCHAR(16) NOT NULL`（`draft` / `published` / `archived`，CHECK）、`featured_rank INT NOT NULL DEFAULT 0`、审计五列；`KEY idx_attractions_list (status, deleted_at, rating)` 服务首页查询。

状态与主题均新增枚举 + `AttributeConverter`（存小写码值），沿用 `PostStatus` 先例；`deleted_at IS NULL` 由查询显式过滤（数据库约定：不挂全局过滤）。

### D3 迁移拆两条：结构一条、种子一条

- `V4__create_cities_and_attractions.sql`：建两张表与索引。
- `V5__seed_cities_and_attractions.sql`：5 城市 + 10 景点种子。
- 否决「单条迁移」：结构与数据混在一起，校验与回滚粒度不清。
- 种子行使用**固定小 ID**（城市 1–9、景点 101–199），与应用运行时雪花（远大于该段）不冲突；种子为演示内容，标注待运营替换。

### D4 读取路径：Controller → AttractionStore（repository 接口）

新增 `repository/AttractionStore`（`list(limit, citySlug, topic)` 返回 `List<AttractionSummaryDTO>`）与 `JpaAttractionStore`（JPQL join `cities`，按 `status='published' AND deleted_at IS NULL` 过滤、评分降序 + id 升序稳定排序、limit 裁剪）；`HomeController` 依赖改为 `AttractionStore`，其余不变。

- 否决「保留 `AttractionCatalog` 类名只换实现」：catalog 语义是静态目录，改名能显式表达数据源已换。
- 否决「加薄 Service 层」：纯只读查询无业务规则，与服务层职责（业务规则）不匹配；如果 Phase 2/3 出现跨聚合逻辑再引入。
- 查询仍返回既有 `AttractionSummaryDTO`（id 字符串化），形状与契约快照一致。

### D5 可见性与城市状态

端点为只读公开接口，只返回 `published` 且未软删除的景点。`cities.status` 列存在但首期**不参与**任何查询——「城市停用级联隐藏景点」是没有规格依据的新行为，不在本 change 发明。

### D6 featured_rank 只落库不生效

首页保持评分降序（`homepage-top-attractions` spec 不变）。`featured_rank` 为 Phase 4 运营排序预留下的列，避免二次迁移；本 change 无任何查询消费它。

### D7 删除 attractions.json

种子迁移完成后删除 `backend/src/main/resources/attractions.json` 与 `AttractionCatalog` 及其测试，避免文件与数据库双真源。`application.yml` 无 `app.attractions.location` 显式配置，删除无配置残留。

## Risks / Trade-offs

- [种子固定 ID 与该表未来的应用写入] → 雪花值远大于种子段，冲突概率为零；在迁移脚本注释与测试中固化该约定。
- [首页降级行为回归] → 保持既有「请求失败显示空态」的组件测试，并把端点集成测试改为测试库种子驱动。
- [种子内容为演示数据、占位图路径指向前端 `public/attractions/*`] → 在迁移注释标注；内容运营替换不在本期。
- [Flyway 迁移不可逆] → 回滚策略见 Migration Plan；工程上不写 down 迁移，与既有 V1–V3 一致。
- [删除 JSON 后旧测试夹具失效] → 同一任务内迁移测试夹具到 SQL/集成种子，避免中间状态红。

## Migration Plan

1. 部署即执行 `V4`、`V5`（结构与种子一次到位）；启动校验（`validate`）通过后首页立即可见。
2. 验证：`GET /api/home/attractions` 返回与旧数据集一致的排序与字段；前端无需任何改动。
3. 回滚：只回滚应用版本（旧包内含 `attractions.json`，不依赖新表）；`V4/V5` 已执行记录保留，新表对新旧版本均无副作用——前向兼容，无需数据库回退。

## Open Questions

（无。城市停用行为、featured_rank 生效时点已明确推迟到后续 change，不影响本设计。）
