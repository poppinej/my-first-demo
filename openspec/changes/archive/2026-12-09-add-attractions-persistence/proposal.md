# Proposal

## Why

首页热门景点的数据目前是启动时加载的静态文件 `backend/src/main/resources/attractions.json`：加一条、改一条都要改代码重新部署，字段只有展示层 7 个（id/name/imageUrl/rating/url/city/topic），且 `url` 是 example.com 外链。完整景点模块（列表页、详情页、实用信息、购票入口）需要 12 个以上字段与可运营的数据落点，JSON 无处安放。

同时，城市目前散落在五处事实来源（`attractions.json`、`hot-posts.json`、前端 `filter-options.ts` 的 CITIES、`homepage-city-topic-filter` 规格、Controller 的 kebab-case 正则），已经出现漂移：CITIES 只有 4 个城市，而景点数据含 `hangzhou`，首页筛选永远选不到杭州。若景点继续以 VARCHAR 存城市，漂移会被固化进新表。

现在必须做的理由：列表页与详情页（后续两个 change）都需要新字段的数据地基；城市引用完整性只能在建表时一次做对。推迟的代价是每加一个景点都发一次版、城市漂移继续扩大、后续迁移需要重复返工。

## What Changes

- 新增 `cities` 表（最小列：`slug` 唯一、`name`、`name_en` 可空预留、`status`、审计字段），种子预置现有景点用到的 5 个城市（beijing / shanghai / chengdu / xian / hangzhou），不留空城市。
- 新增 `attractions` 表：首期字段 `slug`（唯一）、`name`（中文，首批内容语言）、`name_en`（可空预留）、`summary`、`description`（Markdown）、`cover_image_url`、`city_id`（非空引用 + 索引）、`topic`、`rating`、`address`、`opening_hours`、`ticket_price`、`booking_url`、`status`、`featured_rank`，继承 `BaseEntity`。
- 迁移脚本完成建表与种子；种子将现有 10 条景点迁入并补齐首期字段内容（中文）。
- `GET /api/home/attractions` 改为读数据库：响应形状、查询参数、评分降序、`limit` 裁剪、无匹配空数组全部保持不变（**前端零改动**）。
- 删除 `attractions.json`，避免文件与数据库双真源。
- 不新增任何对外 API。

## Capabilities

### New Capabilities

- `attractions-catalog`: 景点与城市的持久化目录——城市引用完整性、景点首期字段约束、种子预置，以及首页景点端点以数据库为数据源。

### Modified Capabilities

（无。`homepage-top-attractions` 描述的是端点行为：排序、过滤、裁剪、空数组。读源从文件换成数据库不改变任何验收口径，因此不需要 delta。）

## Out of Scope（不做）

- 景点列表 / 详情 API 与页面（Phase 2 `add-attractions-list`、Phase 3 `add-attraction-detail` 各独立 change）。
- 城市 API（`GET /api/cities`）、城市页面、首页筛选选项切换真源（Phase 2 / Phase 4）。
- 帖子挂城市或关联景点；真实帖子表当前没有城市维度。
- 图库、坐标（lat/lng）、最佳季节等后续字段；英文内容与国际化（首期中文内容，`name_en` 仅预留列）。
- 运营后台（vision 非目标）。

推迟代价：列表页与详情页无法开工（没有字段与数据落点）；城市漂移继续存在；每新增一个景点仍需发版。

## Impact

- 后端（`backend/` 子仓库）：新增 `City` / `Attraction` 实体与 Repository、两个 Flyway 迁移（建表 + 种子）；`AttractionCatalog` 改为查库（或由 Service 承担）；删除 `attractions.json`；调整对应单元/集成测试。
- 数据库：新增 `cities`、`attractions` 两张表；`ddl-auto=validate` 下实体与迁移必须一致。
- 前端（`frontend/` 子仓库）：无改动。
- 契约：`docs/api/openapi.json` 与 `lib/api-schema.d.ts` 无变化，不重新生成。
- 风险：首页景点区块的既有降级行为（请求失败显示空态）必须保持；种子内容为演示数据，后续由内容运营替换。
