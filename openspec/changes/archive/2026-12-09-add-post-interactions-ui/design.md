# Design

## Context

后端三个互动能力已归档（见 proposal.md），契约与派生类型已就绪：`PostInteractionResponse`、`CommentResponse`、`CommentPageResponse` 以及四条写端点。前端缺的是调用方。

现有约束（决定本设计形态）：

- `lib/api.ts` 只在服务端直连后端（`BACKEND_URL`），浏览器写操作统一走 `app/api/**` 同源代理（ADR-0005 / ADR-0006），代理入口只有 `forwardBackendRequest`。
- `app/posts/[id]/page.tsx` 已经是 async server component，已读 `auth_token` 与 `getCurrentUser()`；作者区靠 `PostDetailView` 的 `actions` 插槽注入，`PostDetailView` 本身不取数。
- 客户端交互一律 `useState` + `sessionFetch`（见 `post-actions.tsx`），仓库没有状态库，也没有 `useEffect` 取数的先例。
- `app/api/posts/[id]/route.ts` 的 `GET` 已被显式 405 占用，新增评论读路由必须挂在更具体的子路径上。

## Goals / Non-Goals

**Goals:**

- 详情页首屏同时拿到正文、互动快照与评论第一页，无次级加载态、无 CLS。
- 投票、收藏、发表评论有即时反馈，失败可回滚且状态终态与服务端一致。
- 浏览器不直连后端：写操作与「加载更多」都经同源端点。
- 组件边界与仓库一致：服务端组件负责取数，客户端组件只持交互状态。

**Non-Goals:**

- 不引入客户端数据层（SWR / TanStack Query）或全局状态。
- 不改后端、不改接口契约、不重新生成 `api-schema.d.ts`。
- 不做「我的收藏」页、昵称头像、评论编辑、回复折叠。

## Decisions

### D1 首屏数据在 `page.tsx` 并行取

`page.tsx` 在拿到 `post` 之后用 `Promise.all` 取互动快照与评论第一页（均转发同一份访问凭证），把结果作为 props 传给客户端组件。

- 否决「客户端挂载后各自 `useEffect` 取数」：详情页会出现「正文已到、互动区还在转」的次级加载态，且引入仓库首例 `useEffect` 取数。
- 否决「让 `PostDetailView` 自己取数」：它现在是纯展示组件，注入取数会破坏 `actions` 插槽已经建立的边界。

取数失败不与详情失败混为一谈：详情失败沿用既有整页错误态；快照或评论失败时正文照常渲染，对应区域显示可读错误与重试（对应 spec「互动区与评论区的取数失败降级」）。

### D2 互动区由一个客户端容器持有唯一快照

新增 `PostInteractions`（`'use client'`）持有 `PostInteractionResponse` 状态，向下渲染受控的 `VoteButtons` 与 `BookmarkButton`。

- 否决「两个按钮各自持状态」：投票与收藏的写端点都返回**完整快照**，独立状态会在「先收藏再投票」时出现两份漂移的 `collectCount`。
- `VoteButtons` / `BookmarkButton` 保持无请求逻辑，只接收快照与回调，便于单测覆盖三种切换语义。

### D3 乐观更新手写，不用 `useOptimistic`

每个操作按 `rollback = 当前快照 → setSnapshot(预测) → await 请求 → 成功 setSnapshot(服务端返回值) / 失败 setSnapshot(rollback)` 执行。

- 否决 `useOptimistic`：它要求把写操作包进 async transition，失败路径的可观测行为（回滚时机、错误冒泡到 error boundary）比手写更难在 Testing Library 下断言；且无论用哪种，都要在客户端复刻「相同取消 / 不同切换」的预测规则。
- 预测规则只用于过渡态，**任何成功响应都用服务端返回值整体覆盖**，避免本地规则与后端口径长期分叉。
- 请求在途时按钮禁用（与 `post-actions.tsx` 一致），防止连点把「改投」变成「取消」。

### D4 评论的写入与分页

- `CommentSection` 持 `items` / `page` / `hasMore` / `pending` 状态；第一页来自服务端 props。
- 「加载更多」经 `GET /api/posts/[id]/comments?page=n&size=20` 同源代理，结果按 `id` 去重后追加（防止与期间发表的新评论重复）。
- 否决「加载更多走 Server Action」：会触发 RSC 重渲染并覆盖客户端列表状态，竞态比一次普通 GET 更难解释。
- 删除顶层评论后不重算 `total`，也不重新拉取：按 spec 的可见性，删除后该条要么消失、要么转为「该评论已删除」占位，两种都能由本地状态直接表达。

### D5 乐观插入的评论用占位身份

新评论先以「我 · 发布中…」插入列表顶部，成功后替换为服务端返回的 `CommentResponse`（含真实 `authorName`、`id`、`createdAt`）。

- 否决「前端复刻 `用户{后 6 位}` 派生规则」：展示名规则属于后端契约（`post-comments` spec），前端复刻等于第二份真源。

### D6 未登录的门禁形态

按钮可见、点击跳 `/login?next=/posts/{id}`；评论区底部渲染登录链接而不是输入框。

- 否决「按钮禁用 + tooltip」：与发布页、编辑页已有的「跳登录并回跳」口径不一致，且禁用态对键盘用户不可发现。
- `next` 参数与 `AccountBar` 使用同一编码口径（`encodeURIComponent`）。

### D7 草稿不渲染互动区

`page.tsx` 只在 `post.status === 'published'` 时装配互动区与评论区。后端对草稿互动返回 `40001`，渲染入口只会产生必然失败的请求。

### D8 删除评论纳入本 change

spec `post-comments` 已定义 `DELETE /api/comments/{commentId}` 与 `40302`；没有删除入口时评论区只能单向增长。入口仅对 `authorId === viewerId` 的评论可见，沿用 `PostActions` 的两步内联确认交互。

### D9 头像用展示名首字

`authorName` 首字符渲染为圆形徽标（`aria-hidden`），昵称文本紧随其后。无头像数据，不新增上传能力。

### D10 代理路由形状

| 同源路径 | 方法 | 上游 |
| --- | --- | --- |
| `/api/posts/[id]/vote` | POST | `POST /api/posts/{id}/vote` |
| `/api/posts/[id]/collect` | POST | `POST /api/posts/{id}/collect` |
| `/api/posts/[id]/comments` | GET + POST | `GET` / `POST /api/posts/{id}/comments` |
| `/api/comments/[commentId]` | DELETE | `DELETE /api/comments/{commentId}` |

全部复用 `forwardBackendRequest`；未声明方法显式导出 405（`methodNotAllowed`），与既有路由一致。`GET /api/posts/[id]` 的 405 不受影响——新路由挂在更具体的子路径上。

### D11 类型派生

服务端读函数返回 `Payload<'PostInteractionResponse'>` 与自 `CommentPageResponse` 派生的分页类型（`items` 元素显式声明为 `Payload<'CommentResponse'>` 的变体，理由同 `PostPage`：`Payload` 只去顶层可选）。客户端写函数返回原始 `Response`，由调用方按 `code` / `message` 分流，与 `posts-client.ts` 一致。

## Risks / Trade-offs

- [客户端复刻投票预测规则与后端不一致] → 成功响应整体覆盖；单测覆盖首次投票、相同取消、改投、收藏切换四个路径。
- [详情页 TTFB 增加两次后端请求] → 三者并行取数；快照与评论失败互不阻塞正文。
- [加载更多与乐观插入交错造成重复条目] → 追加前按 `id` 去重。
- [401 续期失败后按钮静默无反应] → `sessionFetch` 续期失败时按 `code=40100` 展示「登录已过期」并提供登录入口。
- [E2E 依赖本地 dev 后端与种子账号] → 用例沿用 `posts.real.spec.ts` 的前置健康探测与 `beforeEach` 失败策略，不接入 `node .harness/gates/check.mjs`。
- [删除评论后占位状态与服务端不一致] → 删除成功后本地按「有无回复」决定移除或占位；刷新页面时以服务端列表为准。

## Migration Plan

- 纯前端增量：不动数据库、接口与既有路由，无需数据迁移。
- 回滚方式：移除 `page.tsx` 中互动区装配即可回到当前只读详情页；新增路由与组件无外部调用方，删除不影响其它页面。
- 兼容性：既有详情、列表、发布、编辑用例不受影响；仅在 `published` 详情页新增区域。

## Open Questions

- 无。评论输入框是否常驻展开、加载更多的按钮文案等属于实现细节，可在任务实施时按既有视觉令牌决定。
