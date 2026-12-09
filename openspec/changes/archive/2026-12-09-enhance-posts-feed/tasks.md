# Tasks

## 1. 互动统计与计数缩写

- [x] 1.1 [RED] 新建 `frontend/lib/format-count.test.ts`：覆盖 0、999、1000、1099、1234、1234567、负数与 `NaN`；运行 `npm --prefix frontend run test:unit -- format-count` 确认失败
- [x] 1.2 [GREEN] 新建 `frontend/lib/format-count.ts` 实现截断式 `k` / `m` 缩写；同命令转绿
- [x] 1.3 [RED] 在 `frontend/components/posts/post-card.test.tsx` 增加四条断言：三项计数齐、收藏为 0 时不渲染收藏项、赞与评论为 0 仍显示、统计项不是按钮或链接；运行该测试确认失败
- [x] 1.4 [GREEN] 改 `frontend/components/posts/post-card.tsx` 增加统计行（图标 `aria-hidden` + `sr-only` 量词，数字走 `formatCount`）；测试转绿

## 2. 翻页参数一处收敛

- [x] 2.1 [RED] 新建 `frontend/lib/feed.test.ts`：`latest` 返回游标参数、`upvotes` / `comments` 返回 `page+1`、`hasMore=false` 或无游标时返回 `null`，以及合并时按 `id` 去重保序；运行确认失败
- [x] 2.2 [GREEN] 新建 `frontend/lib/feed.ts` 实现上述两个纯函数；测试转绿
- [x] 2.3 [RED] 改 `frontend/lib/api.test.ts`：`getPostList({ page: 2, tag, sort: 'upvotes' })` 与 `getPostList({ cursor: 'abc', sort: 'latest' })` 的请求地址断言；运行确认失败
- [x] 2.4 [GREEN] 改 `frontend/lib/api.ts` 的 `getPostList` 支持 `sort` / `cursor`（`size` 固定 12、`cursor` 时不传 `page`）；测试转绿

## 3. 同源列表读取代理

- [x] 3.1 [RED] 在 `frontend/app/api/posts/route.test.ts` 增加 `GET` 用例：转发到 `/api/posts` 且保留 `sort` / `tag` / `cursor` / `page` 查询串、上游不可达返回 502 统一信封；运行确认失败
- [x] 3.2 [GREEN] 改 `frontend/app/api/posts/route.ts` 导出 `GET` 复用 `forwardBackendRequest`，其余方法仍走 `methodNotAllowed`；测试转绿
- [x] 3.3 [RED] 在 `frontend/lib/posts-client.test.ts` 增加 `fetchPostPage` 用例：同源地址、`readEnvelope` 解包分页载荷；运行确认失败
- [x] 3.4 [GREEN] 在 `frontend/lib/posts-client.ts` 新增 `fetchPostPage(params)`；测试转绿

## 4. 排序 Tab 与页面参数

- [x] 4.1 [RED] 新建 `frontend/components/posts/sort-tabs.test.tsx`：三个入口的 `href`（`latest` 省略 `sort`、其余带 `sort=`）、选中项有 `aria-current`、有 `tag` 时链接保留该参数；运行确认失败
- [x] 4.2 [GREEN] 新建 `frontend/components/posts/sort-tabs.tsx`（链接 + 主色选中态）；测试转绿
- [x] 4.3 [RED] 改 `frontend/app/posts/page.test.tsx`：缺省与非法 `sort` 按 `latest` 取数、`sort=comments` 透传、`?page=2` 不再改变请求；运行确认失败
- [x] 4.4 [GREEN] 改 `frontend/app/posts/page.tsx` 解析 `sort`、忽略 `page`，把排序与首屏数据交给容器；测试转绿

## 5. 无限滚动容器

- [x] 5.1 [RED] 新建 `frontend/lib/use-infinite-scroll.test.ts`（桩 `IntersectionObserver`）：哨兵进入视口触发一次、`disabled` 时不触发、请求未完成期间不重复触发；运行确认失败
- [x] 5.2 [GREEN] 新建 `frontend/lib/use-infinite-scroll.ts`；测试转绿
- [x] 5.3 [RED] 新建 `frontend/components/posts/post-feed.test.tsx`：首屏 12 条、点「加载更多」追加且重复 `id` 不重复渲染、追加中显示 3 张骨架、`hasMore=false` 后显示「已经到底啦」、失败显示可重试文案、空列表不出现到底文案；运行确认失败
- [x] 5.4 [GREEN] 新建 `frontend/components/posts/post-feed.tsx`（`initialPage` + `fetchPostPage` + hook + 去重）；测试转绿
- [x] 5.5 改 `frontend/components/posts/post-list-view.test.tsx` 去掉分页断言、保留页头与空态断言，再改 `post-list-view.tsx` 只留页头与两支空态；测试转绿
- [x] 5.6 删除 `frontend/components/posts/pagination.tsx`，确认 `grep -r pagination frontend/components frontend/app` 无引用且 `npm --prefix frontend run test:unit` 仍绿
- [x] 5.7 改 `frontend/app/posts/loading.tsx`：加 Tab 与卡片骨架、去掉底部分页条；`npm --prefix frontend run typecheck` 通过

## 6. 集成验证

- [x] 6.1 运行 `npm --prefix frontend run typecheck`、`lint`、`test:unit`、`format:check`，四项全绿
- [x] 6.2 起前后端后浏览器实测 1400 与 390 两个视口：切换三个 Tab、滚动触底看骨架与追加、看到「已经到底啦」、停掉后端看追加失败与重试、访问 `?tag=` 无结果标签看空态；截图存 `.tmp-verify/enhance-posts-feed-*.png`
- [x] 6.3 检查 `tests/e2e/posts.real.spec.ts` 与 `tests/e2e/support/` 是否依赖 `page` 参数，如有则同步并运行 `npx playwright test tests/e2e/posts.real.spec.ts --config playwright.real.config.ts`
- [x] 6.4 运行 `node .harness/gates/check.mjs` 与 `openspec validate --all --strict`，两者通过
- [x] 6.5 按代码评审修复三处 Medium：追加骨架补 `w-full`（居中容器里原本塌成细线）、切换态改为「点击地址 == 当前地址」派生 + `popstate` 归位、到底文案条件与 spec 对齐（spec 同步改场景并补「首屏即无更多数据」）；复跑门禁 10/10，浏览器复验切换骨架（截图 `.tmp-verify/enhance-posts-feed-sort-1400.png` / `-390.png`）

## Workflow follow-up

- 在 `frontend/` 子仓库提交改动并推送到 `main`，再回顶层提交子模块指针。
- 代码评审无 Critical / High 后归档本变更。
