# Proposal

## Why

列表页现在只有「上一页 / 下一页」和固定 12 条的页码翻页，卡片上看不到任何互动数据：用户在列表里无法判断一篇攻略值不值得点开，只能靠封面和标题。内容量增长后，按页码翻的「最新 12 条」也让历史好内容持续沉底。

后端已经把 `sort=latest|upvotes|comments`、`cursor` 翻页与 `commentCount` / `upCount` / `collectCount` 三个计数字段全部落地并归档（`posts-api` spec 已声明、`docs/api/openapi.json` 已含），前端一处都没消费，能力闲置。推迟的代价是：每多一轮内容运营，列表页的密度与可用性缺口都会被放大，而已声明的排序能力长期只有后端测试覆盖、没有真实页面验证。

## What Changes

- PostCard 底部增加互动统计行：赞数、评论数、收藏数；收藏数为 0 时整项不渲染；数字超过 999 以 `1.2k` / `1.2m` 呈现。
- 列表改为滚动增量加载：首屏仍由服务端渲染 12 条，底部哨兵进入视口时自动取下一页；加载中显示 3 张骨架卡，全部加载完显示「已经到底啦」，失败可就地重试。
- 翻页机制按排序分工：`sort=latest` 用 `cursor`，`sort=upvotes` / `sort=comments` 用 `page`（后端只对 `latest` 支持游标），每页固定 12 条，浏览器不直连后端，全部经同源 GET 代理。
- 列表顶部新增排序 Tab（最新 / 最热 / 最多讨论），选中态落在地址栏 `sort` 参数并保留当前 `tag`；切换时清空列表、滚回顶部、以骨架重新加载。
- **BREAKING**（页面行为）移除上一页 / 下一页分页组件与地址栏 `page` 参数：`/posts?page=2` 这类旧地址降级为第 1 页，不报错。

## Capabilities

### New Capabilities

（无。本次只改变既有列表页的呈现与加载行为，不引入新的系统能力。）

### Modified Capabilities

- `posts-pages`: 移除「列表分页」并新增「列表增量加载」（滚动追加、按排序选择翻页机制、到底与失败态、旧 `page` 地址降级）；另新增「列表排序切换」「列表项互动统计展示」「互动计数缩写」「列表读取经同源代理」四条要求（原「写请求经同源代理」保持不动，读取另立一条）。

## Out of Scope（不做）

- 后端任何改动：`sort`、`cursor`、三个计数字段、`hasMore` 均已就绪且被 `posts-api` spec 覆盖。
- 卡片上的投票 / 收藏操作：互动仍在详情页，卡片上的统计是只读信息。
- 计数排序的游标化：排序键是聚合计数、会随他人操作变化，需要聚合 keyset 与新的查询设计，另开 change。
- 从详情页返回时恢复已加载的屏数与滚动位置（会话内缓存）。
- 首页热门帖子的排序与计数展示。

## Impact

- 前端（`frontend/` 子仓库）：
  - 新增 `components/posts/post-feed.tsx`、`components/posts/sort-tabs.tsx`、`lib/feed.ts`、`lib/format-count.ts`
  - 改动 `components/posts/post-card.tsx`、`components/posts/post-list-view.tsx`、`app/posts/page.tsx`、`app/posts/loading.tsx`、`app/api/posts/route.ts`（补 `GET`）、`lib/api.ts`（列表取数增加 `sort` / `cursor`）
  - 删除 `components/posts/pagination.tsx`
- 规格：`openspec/specs/posts-pages` 移除「列表分页」并新增「列表增量加载」、「列表排序切换」、「列表项互动统计展示」、「互动计数缩写」、「列表读取经同源代理」五条要求；「写请求经同源代理」不改动。
- 契约：无变化——不重新生成 `docs/api/openapi.json` 与 `frontend/lib/api-schema.d.ts`。
- 测试：卡片、列表视图、页面、`lib/api.test.ts`、代理 GET、`format-count` 与增量加载逻辑都需要新增或调整；`tests/e2e/posts.real.spec.ts` 不再依赖 `page` 参数。
- 风险：计数排序在滚动期间会因他人投票 / 评论而漂移，按标识去重兜住重复，漏读需刷新；无限滚动与「可分享页码」天然冲突，链接只到首屏。
