# Design

## Context

动机见 `proposal.md - Why`，行为契约见 `specs/posts-pages/spec.md` 的 delta。这里只记录实施时需要知道的现状：

- 后端 `GET /api/posts` 已支持 `page` / `size` / `tag` / `sort` / `cursor`，`PostController` 强制「`cursor` 与 `page` 互斥」且「`cursor` 只与 `sort=latest` 组合」，违反时返回 `40000` + `data.fields[field=cursor]`。
- `nextCursor` 只在 `sort=latest` 且本页非空且 `hasMore` 时非空；`upvotes` / `comments` 的排序键是聚合计数子查询，恒为 `null`。
- 列表项 `PostListItemResponse` 已含 `upCount` / `commentCount` / `collectCount`，前端 `PostListItem` 类型已派生齐全，契约无需再生成。
- 现状列表是纯 SSR：`app/posts/page.tsx` 解析 `page` / `tag` → 调 `getPostList()` → 渲染 `PostListView` + `Pagination`。
- 浏览器侧已有同源取数先例：`app/api/posts/[id]/comments/route.ts` + `lib/interactions-client.ts` 的 `fetchComments()`；`app/api/posts/route.ts` 目前只导出 `POST`，`GET` 返回 405。
- 单测环境是 jsdom，没有 `IntersectionObserver`。

## Goals / Non-Goals

**Goals:**

- 首屏保持服务端渲染（不牺牲首屏与 SEO），追加在客户端完成。
- 翻页机制的选择收敛到一处，组件与页面都不各自判断 `cursor` / `page`。
- 追加加载、失败重试、到底提示、骨架占位都有可单测的落点（不依赖真实浏览器）。

**Non-Goals:**

- 不引入列表虚拟滚动、预取或请求去抖框架。
- 不做已加载屏数的会话内缓存（见 proposal 的 Out of Scope）。
- 不改 `lib/api-schema.d.ts`，不碰后端任何文件。

## Decisions

### D1 首屏 SSR + 客户端追加，而不是整体转成客户端取数

`app/posts/page.tsx` 继续是 async server component：解析 `sort` / `tag`、取第 1 页、把 `PostPage` 作为 `initialPage` 传给客户端容器。追加由容器经同源代理取。

- 否决「整体客户端取数」：与 `frontend-conventions` 的默认（页面是 server component）相悖，首屏会退化成骨架 + 客户端往返，也丢掉 SSR 的可读错误态。
- 否决「追加也走 server action」：action 返回 RSC 追加需要额外的流式设计，收益不抵复杂度。

### D2 翻页机制按排序分工（已由用户确认的方案 A）

```
sort=latest      -> 游标：带上一次的 nextCursor，不传 page
sort=upvotes     -> 页码：page = 已加载页数 + 1，不传 cursor
sort=comments    -> 页码：同上
```

判断只写在 `lib/feed.ts` 一个函数里（输入：当前 `sort`、`page`、`nextCursor`、`hasMore`；输出：下一次请求参数或 `null`），组件不感知机制差异。

- 否决「全部 offset」（方案 B）：放弃 `latest` 在并发发帖下的「不漏不重」，且与用户已确认的选择不符。
- 否决「后端给计数排序做游标」（方案 C）：排序键是随时变化的聚合计数，keyset 锚点本身不稳定，且要改 `PostJpaRepository`、`PostService`、契约快照与后端测试，超出「列表页增强」的范围。

### D3 排序状态放地址栏，Tab 是链接

`/posts`、`/posts?sort=upvotes`、`/posts?sort=comments`，与 `tag` 用同一套查询参数。Tab 渲染为 `next/link`，`latest` 时省略 `sort`（保持 URL 干净），选中项加 `aria-current="page"` + 主色。

- 否决「纯客户端 state 切 Tab」：URL 不可分享、后退键行为错乱，且无法复用 SSR 取数。
- 代价：切 Tab 是一次服务端往返。为保证「清空并回到顶部」，客户端容器以 `key={`${sort}:${tag ?? ''}`}` 挂载，切换即重挂载；进入新 `sort` 后由页面对 `window.scrollTo(0, 0)` 重置位置。

### D4 追加请求走同源 `GET /api/posts` 代理

在 `app/api/posts/route.ts` 增加 `GET`，复用 `lib/backend-proxy.ts` 的 `forwardBackendRequest(request, '/api/posts')`，其余方法仍走 `methodNotAllowed()`。

- 否决「浏览器直连 `BACKEND_URL`」：违反 ADR-0005 / 0006 与 `frontend-conventions` 的单入口约定，也会在浏览器暴露后端地址。
- 代理不解析查询串、原样转发，避免前端与后端参数口径漂移。

### D5 客户端状态模型：以 `initialPage` 为唯一真相起点

```
items: PostListItem[]        // 首屏 = initialPage.items
page: number                 // 已加载到的页码
nextCursor: string | null
hasMore: boolean
loadingMore / error          // 追加中 / 追加失败文案
```

- 追加成功后按 `id` 去重再合并（计数排序会漂移，重复是预期内的）；`hasMore` / `nextCursor` 以响应覆盖本地值。
- 「已经到底啦」的显示条件是 `items.length > 0 && !hasMore && 已成功追加过至少一次`，避免只有 3 篇帖子的小数据集一进页面就喊「到底」。
- 首屏取数失败仍是页面层的错误态 + `RetryButton`（沿用现状），不进容器。

### D6 自动加载用 hook，同时保留可聚焦的「加载更多」按钮

- `useInfiniteScroll({ disabled, onReachEnd })` 封装 `IntersectionObserver`，`disabled = !hasMore || loadingMore || error != null`。
- 底部同时渲染「加载更多」按钮：键盘用户与 `IntersectionObserver` 不可用的环境（含 jsdom 单测）用得上；哨兵可见时自动触发等价于点它，按钮在追加期间显示「加载中…」并禁用。
- 否决「只有哨兵、无按钮」：读屏与键盘用户没有触发手段，且 jsdom 下无法覆盖加载路径。
- 否决「引入第三方无限滚动库」：单点逻辑，不值得多一个依赖。

### D7 计数格式化独立成纯函数

`lib/format-count.ts` 导出 `formatCount(n)`：`≤999` 原样；`1000+` 取 `k`、`1e6+` 取 `m`，**截断**到一位小数，去掉结尾 `.0`；负值与非有限值按 `0` 处理（防御后端异常值）。卡片只调用它，量词与图表在卡片内以 `aria-hidden` + `sr-only` 文案提供。

### D8 组件切分

```
app/posts/page.tsx（server）  解析 sort/tag → getPostList → 错误态 或
  └─ components/posts/post-feed.tsx（client）
       ├─ SortTabs（client，纯链接 + aria-current）
       ├─ 卡片栅格：PostCard（含统计行，保持 server-safe 无状态）
       └─ 底部：骨架 x3 / 加载更多 / 失败重试 / 已经到底啦
```

`post-list-view.tsx` 的页头（标题、总数、当前筛选、写攻略）保留为纯展示并留在 `PostFeed` 内渲染；`EmptyState` 只保留「该标签下没有」与「还没有攻略」两支（页码越界态随 `page` 参数一起消失）。`pagination.tsx` 删除。

## Risks / Trade-offs

- [计数排序在滚动期间漂移] → 按 `id` 去重隐藏重复；被跳过的条目需要刷新，接受该损失（spec 已把它归为热度快照语义）。
- [返回详情后已加载的第 2、3 屏丢失] → 本版接受；后续若要补，用 `sessionStorage` 记录 `sort+tag` 的已加载条数并首屏补请求，不改本设计的接口形状。
- [哨兵反复进出视口造成重复请求] → hook 内部用 `loading` 锁与 `disabled` 双重拦截，请求未完成不再触发。
- [hydration 不一致] → 首屏条目完全来自 `initialPage` 的 props，不在 `useEffect` 里再取一次首屏。
- [移动端 390 三 Tab 溢出] → Tab 文案短、容器 `flex-wrap`，统计行不换行且数字已缩写。
- [jsdom 无 `IntersectionObserver`] → 测试里注入桩实现，或直接通过「加载更多」按钮覆盖加载路径；`format-count` 与 `lib/feed.ts` 是纯函数，单测不依赖浏览器。

## Migration Plan

- 纯前端改动，落在 `frontend/` 子仓库；先提交并推送 `main`，顶层再提交指针。
- 无数据库迁移、无契约变更，因此不需要 `sync-api-contract.mjs` 与 `api:types`。
- 兼容性：`/posts?page=2` 等旧链接降级为第 1 页（`page` 参数被忽略，不报错）；列表接口参数保持向后兼容。
- 回滚：`git revert` 对应前端提交即可，旧 `Pagination` 与 `page` 解析在同一个提交内恢复，无残留状态。
