# Tasks

## 1. 服务端读函数（`lib/api.ts`）

- [x] 1.1 在 `frontend/lib/api.test.ts` 新增失败用例：`getInteractions(id, token)` 携带凭证请求 `/api/posts/{id}/interactions`；`getComments(id, token, page)` 携带 `page`/`size` 且凭证随 cookie 转发；无凭证时不带 cookie 头。运行 `npm --prefix frontend run test:unit -- lib/api.test.ts` 确认 RED。
- [x] 1.2 在 `frontend/lib/api.ts` 实现 `getInteractions`、`getComments` 与自 `CommentPageResponse` 派生的 `Comment` / `CommentPage` 类型（`items` 元素显式声明，理由同 `PostPage`）。同命令转 GREEN。

## 2. 同源代理路由

- [x] 2.1 新增 `frontend/app/api/posts/[id]/vote/route.test.ts`：POST 转发到上游同路径并带走 `cookie` 与 `content-type`，GET/PUT/DELETE 返回 405 统一信封；确认 RED。
- [x] 2.2 新增 `frontend/app/api/posts/[id]/collect/route.test.ts`：POST 转发，其余方法 405；确认 RED。
- [x] 2.3 新增 `frontend/app/api/posts/[id]/comments/route.test.ts`：GET 透传 `page`/`size` 查询、POST 转发请求体，PUT/DELETE 405；确认 RED。
- [x] 2.4 新增 `frontend/app/api/comments/[commentId]/route.test.ts`：DELETE 转发到 `/api/comments/{id}`，GET/POST 405；确认 RED。
- [x] 2.5 实现 `frontend/app/api/posts/[id]/vote/route.ts`（复用 `forwardBackendRequest` + `methodNotAllowed`），运行 `npm --prefix frontend run test:unit -- app/api/posts` 转 GREEN。
- [x] 2.6 实现 `frontend/app/api/posts/[id]/collect/route.ts`，同上命令确认该文件用例 GREEN。
- [x] 2.7 实现 `frontend/app/api/posts/[id]/comments/route.ts`（GET 与 POST 各一个导出），运行 `npm --prefix frontend run test:unit -- app/api/posts` 转 GREEN。
- [x] 2.8 实现 `frontend/app/api/comments/[commentId]/route.ts`，运行 `npm --prefix frontend run test:unit -- app/api/comments` 转 GREEN。

## 3. 客户端写函数

- [x] 3.1 新增 `frontend/lib/interactions-client.test.ts` 失败用例：`votePost`（POST JSON `{type}`）、`collectPost`（POST 无体）、`createComment`（POST JSON，`parentCommentId` 省略时不出现该键）、`fetchComments`（GET 带 `page`/`size`）、`deleteComment`（DELETE）各自命中同源路径且经 `sessionFetch`；确认 RED。
- [x] 3.2 实现 `frontend/lib/interactions-client.ts`，运行 `npm --prefix frontend run test:unit -- lib/interactions-client.test.ts` 转 GREEN。

## 4. 投票与收藏组件

- [x] 4.1 新增 `frontend/components/posts/vote-buttons.test.tsx`：匿名计数可见且两个按钮均未选中；已投 `up` 时赞按钮 `aria-pressed=true`；点击赞/踩分别回调「投出」「改投」意图；`pending` 时按钮禁用。确认 RED。
- [x] 4.2 实现 `frontend/components/posts/vote-buttons.tsx`（图标 + 计数 + 可访问名称），运行同文件用例转 GREEN。
- [x] 4.3 新增 `frontend/components/posts/bookmark-button.test.tsx`：未收藏渲染空心图标与可访问名「收藏」，已收藏渲染填充图标与「取消收藏」；点击回调一次。确认 RED。
- [x] 4.4 实现 `frontend/components/posts/bookmark-button.tsx`（`Bookmark` / `BookmarkCheck`），同文件用例转 GREEN。
- [x] 4.5 新增 `frontend/components/posts/post-interactions.test.tsx`：点击后请求未返回即已高亮且计数 +1；请求失败回滚并出现 `role="alert"`；成功响应计数与本地预测不同时显示服务端值；在途期间再点击只发一次请求；`code=40100` 时提示登录已过期并给出登录链接。确认 RED。
- [x] 4.6 实现 `frontend/components/posts/post-interactions.tsx`（持有唯一快照、手写乐观回滚、渲染两个受控子组件），运行 `npm --prefix frontend run test:unit -- components/posts` 转 GREEN。

## 5. 评论区

- [x] 5.1 新增 `frontend/components/posts/comment-item.test.tsx`：渲染首字徽标、`authorName`、正文（保留换行）与本地时间；他人评论无删除入口，本人评论有；`deleted=true` 时显示「该评论已删除」且不渲染昵称与正文；点击「回复」展开内联输入框。确认 RED。
- [x] 5.2 实现 `frontend/components/posts/comment-item.tsx`，同文件用例转 GREEN。
- [x] 5.3 新增 `frontend/components/posts/comment-input.test.tsx`：空白正文就地提示且不回调；2001 字符提示超长；换行原样进入回调；提交中按钮禁用且只回调一次；失败后输入内容仍在。确认 RED。
- [x] 5.4 实现 `frontend/components/posts/comment-input.tsx`（含本地长度校验），同文件用例转 GREEN。
- [x] 5.5 新增 `frontend/components/posts/comment-list.test.tsx`：顶层顺序按传入数组、回复内联正序；无评论显示空态文案；「加载更多」触发回调并追加、按 `id` 去重、加载完不再可触发；加载失败显示可读文案与重试。确认 RED。
- [x] 5.6 实现 `frontend/components/posts/comment-list.tsx`，同文件用例转 GREEN。
- [x] 5.7 新增 `frontend/components/posts/comment-section.test.tsx`：发表成功后新评论出现在最前并替换为服务端返回的作者名；回复某条顶层评论后其回复数 +1；删除本人评论需两步确认、取消不发请求、成功后移除或转占位；未登录渲染登录链接且无输入框；提交失败展示响应 `message`。确认 RED。
- [x] 5.8 实现 `frontend/components/posts/comment-section.tsx`（列表状态 + 加载更多 + 乐观插入/回滚），运行 `npm --prefix frontend run test:unit -- components/posts` 转 GREEN。

## 6. 详情页装配

- [x] 6.1 在 `frontend/app/posts/[id]/page.test.tsx` 新增用例：已发布帖子并行请求快照与评论第一页并把凭证传下去；草稿不请求互动快照与评论、不渲染互动区；匿名不传凭证且渲染登录入口；快照失败时正文仍渲染并出现互动区错误态；评论失败时正文与互动区仍渲染。确认 RED。
- [x] 6.2 修改 `frontend/app/posts/[id]/page.tsx`：`published` 时 `Promise.all` 取快照与评论第一页并装配 `PostInteractions` 与 `CommentSection`，失败降级为区域错误态；运行 `npm --prefix frontend run test:unit -- app/posts` 转 GREEN。

## 7. 集成验证

- [x] 7.1 运行 `npm --prefix frontend run typecheck`、`npm --prefix frontend run lint`、`npm --prefix frontend run test:unit`、`npm --prefix frontend run format:check`，四项全绿。
- [x] 7.2 启动 dev 后端（8081）与前端（5173），用浏览器在 1400 与 390 两个视口实际走通：投票投出/取消/改投、收藏切换、发表顶层评论、回复、删除本人评论、未登录点击跳 `/login?next=%2Fposts%2F{id}` 且登录后回跳、草稿详情无互动区；截图存 `.tmp-verify/`。
- [x] 7.3 新增 `tests/e2e/interactions.real.spec.ts`（投票与收藏切换、发表与删除评论、状态刷新后保持），运行 `npx playwright test --config playwright.real.config.ts tests/e2e/interactions.real.spec.ts` 通过。
- [x] 7.4 运行 `node .harness/gates/check.mjs` 与 `openspec validate --all --strict`，退出码均为 0。

## Workflow follow-up

- 在 `frontend/` 子仓库提交并推送到 `main`，再回顶层提交子模块指针。
- 评审无 Critical / High 问题后归档 `add-post-interactions-ui`。
