# RED 证据（enhance-posts-feed）

按 `tasks.md` 的 TDD 顺序记录「实现前先失败」的实测输出片段，命令统一为
`npm --prefix frontend run test:unit -- <pattern>`。

## 组 1 互动统计与计数缩写

1. `format-count`：测试文件已建、实现缺失 → `Failed to resolve import "./format-count"`（模块解析失败，无用例执行）。
2. `post-card`：统计行用例先失败，报 `Unable to find an element with the text: 12 个赞`（卡片尚未渲染统计行）。

## 组 2 翻页参数一处收敛

1. `lib/feed`：`Failed to resolve import "./feed"`。
2. `lib/api.test`：游标/排序用例失败，实际请求仍是 `…?page=1&size=12`（缺 `sort` / `cursor`）。

## 组 3 同源列表读取代理

1. `app/api/posts/route.test`：`Tests 3 failed | 3 passed`，`expected 405 to be 502`——`GET` 仍走 `methodNotAllowed`。
2. `lib/posts-client`：`Tests 2 failed | 5 passed`，`TypeError: fetchPostPage is not a function`。

## 组 4 排序 Tab 与页面参数

1. `sort-tabs`：`Failed to resolve import "./sort-tabs"`。
2. `app/posts/page.test`：`Tests 5 failed | 1 passed`，实际调用仍是 `{ page: 1, tag: undefined }`，缺 `sort`。

## 组 5 无限滚动容器

1. `use-infinite-scroll`：`Failed to resolve import "./use-infinite-scroll"`。
2. `post-feed`：`Failed to resolve import "./post-feed"`。

## 组 6 集成验证（GREEN 证据）

- `typecheck` / `lint` / `test:unit` / `format:check` 四项全绿；`test:unit` 81 个文件 501 条用例通过。
- 浏览器（CDP 精确视口）：
  - 1400×900 `/posts?tag=e2e-feed`：`innerWidth=1400, scrollWidth=1400`，触底后卡片 14 张、出现「已经到底啦」。
  - 390×844 `/posts`：`innerWidth=390, scrollWidth=390`（无横向溢出），触底后卡片由 12 张增至 19 张、出现「已经到底啦」，三个排序入口均可见。
  - 排序切换：`/posts?sort=upvotes&tag=e2e-feed` 与 `?sort=comments&tag=e2e-feed` 均重置为 12 张，`aria-current` 落在当前项。
  - 空态：`/posts?tag=no-such-tag` → 「该标签下还没有攻略」；旧链接 `/posts?page=2` 按第 1 页渲染，无分页控件。
- 失败降级：停掉后端后 `GET http://localhost:5173/api/posts?sort=latest` → `502 {"code":50200,"message":"服务暂时不可用，请稍后再试","data":null}`；容器侧失败文案与「重试」由 `post-feed.test.tsx` 覆盖。
- 说明：本地追加请求过快，浏览器未捕捉到 3 张骨架的中间帧（骨架与「加载中…」状态由 `post-feed.test.tsx` 断言）。
- 临时数据：验证用的 14 篇 `e2e-feed` 临时帖子已全部删除，列表回到 5 篇真实数据。

## 评审修复（代码评审无 Critical / High）

1. 追加骨架塌陷：`FeedSkeletons` 在 `items-center` 的纵向 flex 里被压成细线（Chromium 实测每张约 2px），补 `w-full`；切换排序处的截图已确认三张整宽骨架。
2. 切换态可能卡死：不再用 effect 里同步 `setSwitching`（触发了 `react-hooks/set-state-in-effect`），改为「点击时记下地址，当前地址仍等于它即处于切换中」的派生状态，并用 `popstate` 处理后退中止。
3. 到底文案与规格不一致：实现要求「追加过至少一次」，delta spec 已同步改场景，并新增「首屏即无更多数据」场景与对应用例。
4. 浏览器复验（CDP 精确视口，500ms 网络延迟放大切换窗口）：
   - 1400×900：点击「最热」→ `cards=0, skeletons=3`，落地后 `?sort=upvotes&tag=e2e-feed`、14 张卡片、「最热」带 `aria-current`；`scrollWidth=innerWidth=1400`。
   - 390×844：点击「最热」→ `cards=0, skeletons=3`，落地后 12 张、加载更多入口仍在；`scrollWidth=innerWidth=390`。
   - 复跑完整门禁：10/10 通过；`test:unit` 503 条用例全绿。
