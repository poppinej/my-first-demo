# Proposal

## Why

帖子详情页目前只有正文与作者操作区。后端三个互动能力（投票、收藏、评论，共七个端点）已在 `2026-12-09-add-post-interactions` 归档并并入主规格，但前端没有任何调用方——读者读完一篇攻略既不能表态、也不能收藏、更不能讨论。该变更当时的 Out of Scope 已明确把「前端详情页的互动 UI」推迟到本 change，现在补的是这一块。

推迟的代价是具体的：后端已交付的互动端点没有验收路径，`posts-pages` 的详情页能力永远停留在「只读展示页」，而互动计数、我的选择、评论层级这些只有在页面上才看得见的行为，任何一处口径错误都没有人会发现。

## What Changes

- 详情页新增**互动区**：投票按钮组（👍 / 👎 计数、登录用户当前票高亮、相同票再点即取消）与收藏按钮（Lucide `Bookmark` / `BookmarkCheck` 切换）；两者共用同一份互动快照状态。
- 详情页新增**评论区**：顶层评论分页（最新在前）+ 每条内联全部回复；发表顶层评论、对顶层评论内联回复、删除自己的评论；已删除但仍带回复的评论以占位呈现。
- 详情页首屏由服务端**并行**取「帖子详情 + 互动快照 + 评论第一页」，三者同一次渲染；更多评论由客户端「加载更多」按页追加。
- 新增四条同源代理路由，浏览器不直连后端：`POST /api/posts/{id}/vote`、`POST /api/posts/{id}/collect`、`GET|POST /api/posts/{id}/comments`、`DELETE /api/comments/{commentId}`。
- 新增前端客户端取数模块（写端点 + 评论读端点），全部经 `sessionFetch` 携带凭证并自动续期一次。
- 投票、收藏、发表评论采用**乐观更新 + 失败回滚**：先改 UI 再发请求；成功后用服务端返回值整体覆盖本地状态，失败回滚并就地展示可读文案。
- 未登录时投票、收藏、回复入口仍可见，点击跳转 `/login?next=/posts/{id}`；评论区底部给登录引导，不渲染输入框。
- 草稿帖不渲染互动区与评论区（后端对草稿互动返回 `40001`）。
- 规格修改 `posts-pages`：新增详情页互动区要求，并把「写请求经同源代理」扩展到互动端点。

**Out of Scope**

- 「我的收藏」页面：`GET /api/me/collections` 在本 change 内没有前端调用方。
- 昵称与头像能力：评论展示名继续由后端 `authorName` 下发，头像用展示名首字徽标，不新增字段、不上传图片。
- 帖子作者删除他人评论的「版主权」、评论举报与审核、通知与 @ 提及。
- 评论的 Markdown 渲染与富文本：评论按纯文本展示，不引入第二套 sanitize（ADR-0010 只覆盖帖子正文）。
- 回复折叠分页与评论编辑：回复继续全量内联。
- 互动计数冗余列、热门排序、谁赞了我等衍生能力。
- 后端与接口契约：不改 `backend/`、不改 `docs/api/openapi.json`、不重新生成 `api-schema.d.ts`。

## Capabilities

### New Capabilities

无。本 change 只补既有能力的页面表达，不引入新的系统行为。

### Modified Capabilities

- `posts-pages`: 详情页新增互动区与评论区——投票/收藏切换与个人状态、评论两层展示与分页追加、本人删除评论、未登录门禁、草稿不渲染、已删除评论占位；「写请求经同源代理」覆盖投票、收藏与评论写端点。

## Impact

- 前端新增：`lib/interactions-client.ts`；`app/api/posts/[id]/vote/route.ts`、`app/api/posts/[id]/collect/route.ts`、`app/api/posts/[id]/comments/route.ts`、`app/api/comments/[commentId]/route.ts`；`components/posts/post-interactions.tsx`（快照状态容器）、`vote-buttons.tsx`、`bookmark-button.tsx`、`comment-section.tsx`、`comment-list.tsx`、`comment-item.tsx`、`comment-input.tsx` 及各自同名测试文件。
- 前端修改：`app/posts/[id]/page.tsx`（并行取快照与评论第一页、装配互动区）、`lib/api.ts`（新增两个服务端读函数）。
- 测试资产：新增 `tests/e2e/interactions.real.spec.ts`（需 dev 后端与种子账号）。
- 后端、数据库、接口契约、门禁配置：均不改动。
- 依赖：无新增；`lucide-react` 已在 `frontend/package.json` 中。
