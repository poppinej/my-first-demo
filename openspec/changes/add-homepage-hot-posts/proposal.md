# Proposal

## Why

首页热门帖子插槽目前仍渲染骨架占位，首页缺少第一个「带查询参数的内容单元」。运营卡片单元只验证了无参端点，`days` / `limit` / `city` / `topic` 这套参数语义、参数校验与错误码还没有任何接口承载；城市/主题筛选单元的验收几乎全部依赖热门帖子与热门景点的带参取数，没有它筛选器只能写一半测试。推迟的代价：后续热门景点与筛选器要各自重新定义参数规则，参数命名、校验口径、错误码容易分叉，筛选联动的验收也无法闭环。

## What Changes

- 新增后端端点 `GET /api/home/hot-posts`：读取静态数据集 `backend/src/main/resources/hot-posts.json`，默认返回近 7 日、按热度降序的前 5 条；支持 `days`（1–30，默认 7）、`limit`（1–50，默认 5）、`city` / `topic`（可选）查询参数。
- 参数非法（越界、非 kebab-case）时返回 HTTP 400 与 `code=40000` 的明确错误信息，不返回部分数据；响应沿用统一响应体 `{code, message, data}`，`data` 为 `PostSummaryDTO` 数组（仅 `id` / `title` / `source` / `heatScore` / `url`），`publishedAt`、`city`、`topic` 等内部字段不下发。
- 新增前端热门帖子区块：`hot-posts.tsx`（server component 按 `searchParams` 取数）+ `hot-posts-view.tsx`（纯展示），在 `frontend/app/page.tsx` 挂到 `HomeShell` 的 `hotPosts` 插槽；`lib/api.ts` 增加 `getHotPosts()`，仅在参数存在时拼入查询串。
- 空数据与请求失败时区块展示「暂无热门帖子」空态文案，不白屏、不进入错误页，首页其余区块正常渲染。
- 新增两端测试：`HotPostCatalogTest` / `HomeControllerTest#hotPosts`（MockMvc，含参数校验与过滤）与 `hot-posts-view.test.tsx` / `hot-posts.test.tsx` / `api.test.ts` 新增用例，先失败后实现。

**Out of Scope**

- 帖子详情页与站内正文渲染。
- 帖子抓取 / 聚合管道（数据集供给方式另行交付，本单元以静态数据集查询为界）。
- 分页、无限流与排序切换。
- 热度算法调优（热度取数据集中的既有字段，仅做降序与确定性兜底）。
- 数据入库（本单元为静态 JSON；接数据库时另立 spec，不改变 API 契约）。
- 筛选器 UI 与 URL 非法值清洗（属 `homepage-city-topic-filter` 单元；本单元只保证参数存在时透传）。
- 运营卡片、AI 入口的联动（已锁定不联动）。

## Capabilities

### New Capabilities

- `homepage-hot-posts`: 首页热门帖子的完整行为契约——后端按时间窗口、热度排序、数量与城市/主题过滤返回统一结构；前端列表渲染、新标签外链、空态与失败降级；筛选参数透传但不负责筛选 UI 本身。

### Modified Capabilities

无。`homepage-shell` 的 `hotPosts` 插槽契约不变（插槽内容由装配点传入），既有单元行为不变。

## Impact

- 后端：新增 `controller/PostSummaryDTO.java`、`config/HotPostConfig.java`、`config/HotPostCatalog.java`，新增资源 `resources/hot-posts.json`；`controller/HomeController.java` 增加 `hotPosts` 方法；`common/GlobalExceptionHandler.java` 补充参数校验异常的统一映射；测试新增 `HotPostCatalogTest`、扩展 `HomeControllerTest`。
- 前端：新增 `components/home/hot-posts.tsx`、`hot-posts-view.tsx` 及测试；修改 `app/page.tsx`（读取并透传 `searchParams`）；`lib/api.ts` 增加 `getHotPosts()`，`lib/api.test.ts` 增加用例。
- 依赖：无新增依赖；复用 Spring Boot Jackson、shadcn/ui `Card`、既有统一响应体与错误码。
- 数据：无数据库改动；静态 JSON 数据集，改数据需重启后端。
- 兼容性：仅新增端点与插槽内容，不改 `/api/health`、`/api/home/ops-cards` 与首页其他区块行为；首页 `page.tsx` 改为 async 读取 `searchParams`，运营卡片仍保持无参取数。
