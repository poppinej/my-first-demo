# Proposal

## Why

`posts-api` 主规格已落地 17 条 Requirement（创建、编辑、软删除、公开列表、详情与草稿可见性、分页/标签边界、40301 无权操作），并在 Purpose 里写明这些端点是为「前端列表页、详情页与编辑器」服务的；但 `frontend/` 至今没有任何 `/posts` 路由，也没有任何页面引用这些端点。结果是一条完整的竖切只做了一半：站内用户写的 Markdown 攻略没有入口可读，作者也没有界面可写。

现在做的理由：契约快照、`api-schema.d.ts`、认证 cookie 链路（同源转发 + 401 续期）都已在位，补前端的边际成本最低；推迟的代价是创作者内容继续外流到外链平台，且越晚落地，`api-contract` 与前端派生类型越容易在无人消费的情况下漂移。

## What Changes

- 新增 `/posts` 列表页：服务端直连后端读取公开列表，支持分页与 `tag` 筛选，提供空态、错误态与骨架加载态。
- 新增 `/posts/[id]` 详情页：服务端渲染 Markdown 正文；已发布对所有人可读，草稿仅作者可见（服务端须转发访问凭证）；不存在的标识与非法标识统一走「帖子不存在」。
- 新增 `/posts/create` 发布页：服务端登录门禁 + 客户端表单，含标题、Markdown 正文编辑器（带工具栏）、封面图 URL、标签输入，提供「存草稿」与「发布」两个动作。
- 新增 `/posts/[id]/edit` 编辑页：载入已有内容后做部分更新，支持「发布」与「撤回为草稿」，非作者不得进入编辑态。
- 新增详情页作者操作区：编辑入口与「删除」两步内联确认，删除成功后回列表。
- 新增同源写代理 `app/api/posts`（POST）与 `app/api/posts/[id]`（PATCH / DELETE），浏览器不直连后端；不支持的方法返回统一信封的 405。
- 新增前端模块：服务端读封装（扩展 `lib/api.ts`）、浏览器写封装、表单校验与失败归一化（`data.fields` 驱动字段级提示）。
- **BREAKING（首页可观察行为）**：平台导航默认入口由三张外链卡变为四张入口卡，新增一张站内「社区攻略」卡；站内入口不得以新标签页打开，桌面端列数断点随之调整。
- 新增 ADR `docs/decisions/0010-markdown-editor-and-render-safety.md`，记录编辑器选型、被否决方案、渲染安全边界与样式豁免。

### Out of Scope

- 「我的帖子 / 我的草稿」列表：后端没有作者维度的列表端点（`GET /api/posts` 只返回已发布且无 `authorId` 过滤），本轮不新增该端点。
- 图片上传与附件：封面只接受 URL 文本，不做文件选择、裁剪或托管。
- 评论、点赞、收藏、关注作者。
- 正文内的站内链接改写、目录生成、站内搜索。
- 后端与契约的任何改动：`docs/api/openapi.json`、`lib/api-schema.d.ts` 均不重新生成。
- 草稿的「仅作者可见」判定逻辑：完全复用后端现状，前端只负责转发凭证与展示结果。

## Capabilities

### New Capabilities

- `posts-pages`: 站内攻略前端的五类页面行为（列表、详情、发布、编辑、删除），以及登录门禁、字段校验与错误分流、Markdown 渲染安全边界、空/错/加载态与无后端降级。

### Modified Capabilities

- `homepage-platform-nav`: 平台导航由「三张外链卡」改为「四张入口卡（含一张站内攻略入口）」，并明确站内项不得新标签打开、列数断点调整。

## Impact

- `frontend/` 子仓库：
  - 新增 `app/posts/**`（layout、列表、详情、发布、编辑、loading、not-found）
  - 新增 `app/api/posts/route.ts`、`app/api/posts/[id]/route.ts` 及其单测
  - 扩展 `lib/api.ts`（读：列表/详情，含可选凭证转发），新增 `lib/posts-client.ts`（写）、`lib/post-form.ts`（校验与失败归一化）
  - 新增 `components/posts/**`
  - 修改 `components/home/platforms.tsx`、`components/home/platform-nav.tsx`、`app/globals.css`（编辑器主题令牌映射）
  - 新增依赖 `@uiw/react-md-editor`、`@uiw/react-markdown-preview`（理由见 ADR-0010），编辑器须客户端动态载入
- `backend/` 子仓库：无改动。
- 顶层：本次变更产物、ADR-0010；可选新增 `tests/e2e/posts.real.spec.ts`（需本机运行 dev profile 后端）。
- 本地验证前提：`AUTH_MOCK` 只覆盖登录与注册，帖子页的所有验证必须依赖真实后端（8081）。
