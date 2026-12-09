# Proposal

## Why

景点数据已落库（`add-attractions-persistence`，2026-12-09 归档），但站内仍没有景点浏览面：首页热门景点卡片整卡跳 `example.com` 外链，用户离开站点；前端城市筛选常量只有 4 个城市且缺杭州，与库内 5 个城市已经漂移。数据地基已就绪，现在补列表页与列表/城市 API，才能让景点成为可站内消费、可被后续详情页复用的内容面。推迟的代价：首页持续把流量送出站外，城市选项漂移会随运营数据扩大。

## What Changes

- 新增 `GET /api/attractions` 景点分页列表端点：`city` / `topic` 可选过滤（交集语义），按评分降序、同分按库内主键升序，`page` / `size` 分页（`page` 从 1，`size` 默认 20、上限 50），响应 `{items, page, size, total, hasMore}`
- 新增 `GET /api/cities` 城市选项端点：只返回启用中的城市，按 `id` 升序，供筛选下拉使用
- 新增 `/attractions` 列表页：卡片网格（封面、名称、简介、城市与主题标签、评分）、城市与主题筛选（URL 查询参数、可分享）、页码翻页、空态/错误态/加载态、SEO metadata
- 列表页卡片沿用「新标签页打开 `url` 外链」，与首页现状一致（站内跳转属下一个 change）
- 首页热门景点区块新增「查看全部景点」入口，链到 `/attractions`
- 前端城市筛选选项改为从 `/api/cities` 取真源（列表页先行）；主题选项仍为前端常量（后端枚举固定 4 值）
- 重新生成契约快照 `docs/api/openapi.json` 与前端派生类型 `lib/api-schema.d.ts`

**Out of Scope**（本 change 不做）：

- 景点详情页 `/attractions/[slug]` 与首页/列表卡片改站内跳转 —— 下一个 change（`add-attraction-detail`）交付
- 城市/景点写入与管理 API、运营后台 —— 无运营需求前不做
- 首页筛选（`city-topic-filter`）切换城市真源与 `CITIES` 常量退役 —— 留到首页筛选专项 change；推迟代价：本 change 后首页筛选仍缺杭州，属已知缺口
- `featured_rank` 运营位、图片画廊、多语言/英文内容、坐标与交通字段 —— 均无数据来源或需求

## Capabilities

### New Capabilities

- `attractions-api`: 景点分页列表端点与城市选项端点的契约行为（过滤、排序、分页边界、响应形状、空集语义）
- `attractions-pages`: `/attractions` 列表页的页面行为（筛选交互、翻页、状态呈现、SEO、首页入口）

### Modified Capabilities

- `homepage-top-attractions`: 区块新增「查看全部景点」站内入口（原有外链卡片、空态与降级行为不变）

## Impact

- **backend（submodule）**：新增 `AttractionController`、`CityOptionDTO` / `AttractionListItemDTO` / `AttractionPageResponse`；`AttractionStore` 增加分页查询方法，新增 `CityStore` / `JpaCityStore` / `CityJpaRepository`；`ApiContractSnapshotTest` 快照更新
- **frontend（submodule）**：`lib/api.ts` 新增 `getAttractionList` / `getCityOptions` 及类型；新增 `app/attractions/page.tsx`、`components/attractions/*`；`components/home/top-attractions-view.tsx` 加入口链接；契约类型重新生成
- **契约与文档**：`docs/api/openapi.json`、`frontend/lib/api-schema.d.ts` 重新生成；归档时 `attractions-api` / `attractions-pages` 并入主 specs
- **兼容性**：`GET /api/home/attractions` 与首页既有行为不变；新增端点不触碰既有契约
