# Design

## Context

- 前置能力已就绪：`add-attractions-persistence`（2026-12-09 归档）建立了 `cities` / `attractions` 两表、种子数据（5 城市 / 10 景点）、`AttractionStore.list(limit, city, topic)` 与首页端点 `GET /api/home/attractions`（契约 `AttractionSummaryDTO = {id, imageUrl, name, rating, url}`，slug 作为 `id`）。
- 前端先例：帖子列表页 `app/posts/page.tsx` 为 async server component，收敛 URL 参数 → 直连 `lib/api.ts` → 客户端组件渲染，错误态用 `role="alert"` + `RetryButton`，`loading.tsx` 骨架；首页 `city-topic-filter` 用 URL 参数联动。
- 现存漂移：`frontend/components/home/filter-options.ts` 的 `CITIES` 只有 4 城市（缺杭州），库内种子有 5 个；首页筛选仍依赖该常量（本 change 不改首页筛选）。
- 后端约定：controller 只做绑定 + `@Valid` + 委派；参数级校验用 `@Pattern` / `@Min` / `@Max` + `@Validated`，失败统一 400 + 40000（`HomeController` 先例）。

## Goals / Non-Goals

**Goals**

- `GET /api/attractions` 分页列表端点与 `GET /api/cities` 城市选项端点，契约可被快照测试锁定。
- `/attractions` 列表页：卡片网格、城市/主题筛选（URL 可分享）、页码翻页、三种状态呈现、SEO metadata。
- 首页热门景点区块加「查看全部景点」入口。
- 列表页城市选项来自真源，消除该页面的漂移。

**Non-Goals**

- 详情页 `/attractions/[slug]`、卡片改站内跳转（下一个 change）。
- 首页筛选（`city-topic-filter`）切真源、`CITIES` 常量退役（首页筛选专项 change）。
- 景点/城市写入 API、运营后台、`featured_rank` 生效、图片画廊、多语言。

## Decisions

### D1 分页用页码 `page` / `size`，不用游标

理由：`api-convention` 规定新增分页接口沿用 `page`/`size`（`page` 从 1、`size` 默认 20 上限 50）；景点目录按 `rating` 稳定排序，运营调整评分不是高频写入，offset 抖动风险低；页码可分享、对 SEO 与「回到第 N 页」友好。

被否决：

- 游标分页（posts 先例）：游标解决的是信息流插入导致的翻页重复/漏项，代价是不可跳页、`nextCursor` 契约复杂；景点目录无此问题。
- 页内无限追加（`PostFeed` 模式）：需要客户端组件承载 fetch 与状态机，超出最小实现，且与「页码可分享」目标冲突。

### D2 新增 `AttractionListItemDTO`（9 字段），不扩 `AttractionSummaryDTO`

列表项：`id`（slug）、`name`、`summary`、`imageUrl`、`rating`、`citySlug`、`cityName`、`topic`、`url`。

理由：列表卡片需要 `summary` / 城市 / 主题做展示与标签；首页契约保持零变化（快照只新增 schema，不改旧 schema），前端 `AttractionSummary` 派生类型不受影响。

被否决：

- 扩展 `AttractionSummaryDTO`：会改动首页契约快照与前端既有类型变更面，收益仅是少一个 DTO。
- 列表直接下发实体：违反后端约定（实体不出网关）。

### D3 城市端点独立成 `CityStore` / `JpaCityStore`

理由：城市是独立实体与独立真源（列表页筛选、后续帖子城市维度都可复用）；`GET /api/cities` 返回 `CityOptionDTO {slug, name}`，只含 `status=active` 且未软删除的行，按库内主键升序（种子顺序即产品城市顺序）。

被否决：

- 把城市选项塞进列表响应：污染分页形状、筛选选项与分页数据耦合。
- 前端继续用 `CITIES` 常量：正是本 change 要消除的漂移。

### D4 过滤值的宽松/严格两级语义

- 格式非法（非 kebab-case）→ 400 + `data.fields`（与首页一致，`@Pattern` 直接实现）。
- 格式合法但无匹配（未知城市/主题）→ 200 + 空页（`total=0`），与首页「未知城市返回空数组」一致。

被否决：未知城市返回 404/400——筛选下拉是受控枚举，URL 被手改属常态，空结果比报错更符合浏览页语义。

### D5 列表查询在 `AttractionStore` 扩展分页方法，`CityStore` 单独取

`AttractionStore` 增加返回 `{items, total}` 的分页查询（JPQL 复用 `findVisible` 的过滤条件与排序，加 `Pageable`/count 查询）；controller 组装 `AttractionPageResponse`（`page`/`size` 回显、`hasMore = page * size < total`）。城市名通过 join `CityEntity` 一次查出，避免 N+1。

被否决：controller 直接调 `AttractionJpaRepository`——破坏 HomeController 已建立的 Store 抽象。

### D6 列表页为 async server component，页码翻页用链接

`app/attractions/page.tsx`：解析 `searchParams`（`city`/`topic`/`page`）→ 先请求 `getCityOptions()`、以选项清单校验 `city`（规格要求未知城市按未筛选处理且不透传后端），再请求 `getAttractionList(...)` → 渲染。筛选与翻页控件生成 `Link`（保留其余参数），无需客户端状态；`loading.tsx` 骨架、错误态 `role="alert"` + `RetryButton`（`actions.ts` + `retryAttractions`，复刻 posts 先例）。

城市选项请求失败时降级为「仅主题筛选可用」（城市下拉隐藏），`city` 参数同按未筛选处理；列表请求失败才进入错误态——区块级降级语义与首页一致。

被否决：客户端组件取数（`useEffect` + fetch）——列表页无交互状态机，server component 更简、更快、可 SEO。

### D7 首页入口放在区块标题行

`top-attractions-view.tsx` 的 `CardHeader` 内标题右侧加 `Link`（文字「查看全部景点」），复用 `text-sm text-primary` 与 `focus-visible` 环；空态/降级时入口照常渲染（`TopAttractionsView` 纯展示层，不依赖数据）。

被否决：入口放页面级导航——本 change 不引入全局导航改造。

### D8 契约与测试

- 后端：`AttractionControllerTest`（MockMvc，覆盖分页默认值/越界 400/筛选交集/未知取值空页/字段集合/城市端点形状与顺序）、`JpaAttractionStoreTest` 增加分页与 total 用例、`JpaCityStoreTest` 新增；`ApiContractSnapshotTest` 快照更新（新增两个端点与三个 schema，旧 schema 不变）。
- 前端：`app/attractions/page.test.tsx`（参数收敛、错误态/空态文案、翻页链接保留筛选）、`components/attractions/*` 组件测试（卡片、筛选、分页控件）、`top-attractions-view.test.tsx` 补入口断言。
- 契约同步：`node .harness/scripts/sync-api-contract.mjs` 重写快照，`npm --prefix frontend run api:types` 重生成类型，两文件随各自子仓库提交。

被否决：Playwright E2E 冒烟——需要真实后端 + 浏览器环境，列表页无复杂交互状态机，组件级 + dev 手工验证已覆盖；成本高于收益。

## Risks / Trade-offs

- **契约快照变更面**：新增 2 端点 + 3 schema。缓解：`ApiContractSnapshotTest` 锁定旧 schema 不变；快照与 `api-schema.d.ts` 在同一次提交内更新。
- **`hasMore = page * size < total` 的语义**：`page` 超出末页时 `items=[]`、`hasMore=false`（`page*size ≥ total`），规格已锁定。若未来引入并行删除/插入，offset 分页存在已知抖动——当前景点无写入路径，风险为零。
- **城市选项失败降级**：城市下拉不可用时用户损失一个筛选维度，但页面仍可浏览；取舍记录于此，若运营要求强一致改为整页错误态即可。
- **跨端点城市可见性口径（评审 Low 4，记录不改）**：`GET /api/cities` 只列 `status=active` 且未软删除的城市；`GET /api/attractions` 的城市过滤 join 只排除软删除城市、不校验 `status`——城市被置为 `disabled` 后选项端点不再展示，但手改 URL 仍能查到该城市下的已发布景点（软删除城市则两端一致地不可见）。首页端点同样如此，属运营维度的既有缺口；本 change 接受并记录，统一裁决归属后续「首页筛选真源 / 城市运营」change。
- **首页入口与 Phase 3 冲突**：下一 change 把卡片改站内详情后，「查看全部」入口位置不变，无返工。
- **回滚**：删除两个端点与页面目录、还原 `top-attractions-view.tsx` 即回到本 change 前状态；无数据迁移、无开关。

## Migration Plan

无数据库迁移（V4/V5 已覆盖表与种子）。上线顺序：后端先行（新增端点不影响旧前端），前端随后；两者同属一个 change，按 tasks 顺序一次交付。

## Open Questions

无。详情页与首页筛选真源的问题已显式列入 Out of Scope，归属后续 change。
