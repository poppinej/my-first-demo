# Design

## Context

动机见 `proposal.md`。约束来自现状：

- 契约侧已完备：`docs/api/openapi.json` 与 `lib/api-schema.d.ts` 均含 `PostDetailResponse`、`PostPageResponse`、`PostCreateRequest`、`PostUpdateRequest`，本变更不重新生成。
- 认证侧已完备：`auth_token` 为 HttpOnly cookie；浏览器写请求必须经 `app/api/auth/**` 那套同源转发；`lib/session-client.ts` 的 `sessionFetch` 已实现「401 先续期、成功后重放一次」。
- 取数侧已定型：`lib/api.ts` 的 `request<T>()` 只用于服务端，直连 `BACKEND_URL`，**不转发 cookie**。
- 帖子写端点属性：`status` 省略即 `draft`；`coverImage` 为 `null` 才表示清空（`""` 过不了后端的 `https?://` 正则）；草稿详情仅作者可见，其他人得到与不存在同形的 404。
- 前端测试基线：Vitest + Testing Library，与源码同目录同名；`vitest.config.ts` 已开 `tsconfigPaths`。

## Goals / Non-Goals

**Goals:**

- 三个读/写页面全部走同一条取数原则：读在服务端直连，写在浏览器经同源代理。
- 页面层不出现后端地址、不手写响应信封形状、不自行拼装 `code` 文案。
- 详情页与编辑器预览使用同一套 Markdown 渲染能力，消除"编辑器里什么样、发出来什么样"的偏差。

**Non-Goals:**

- 不引入作者维度的列表端点，不做「我的帖子」。
- 不为帖子页引入新的全局状态管理或数据缓存层（无 SWR/React Query）。
- 不改动认证链路（未验证账号在 `getCurrentUser()` 中仍等价于未登录）。

## Decisions

### D1 路由用普通嵌套 `app/posts/**`，不用 `(posts)` 路由分组

App Router 的路由分组不贡献 URL 段：`app/(posts)/page.tsx` 解析到 `/`，与既有 `app/page.tsx` 冲突，`next build` 直接失败；`app/(posts)/[id]/page.tsx` 会变成根级动态段 `/[id]`。

最终形态：`app/posts/layout.tsx`（页头：返回首页 + 账户区）、`app/posts/page.tsx`、`app/posts/loading.tsx`、`app/posts/create/page.tsx`、`app/posts/[id]/page.tsx`、`app/posts/[id]/not-found.tsx`、`app/posts/[id]/edit/page.tsx`。

被否决：`(posts)` 分组——它只在「多个无公共前缀的 URL 共享外壳」时有价值（`(auth)` 正是这种情形），posts 三个页面天然共享 `/posts` 前缀，分组只剩副作用。

### D2 读走服务端直连，写走同源代理（两侧模块显式分开）

```
读   page.tsx (server)  -> lib/api.ts request() -> BACKEND_URL
写   表单 (client)      -> /api/posts[/{id}]    -> Route Handler -> forwardBackendRequest() -> BACKEND_URL
```

被否决：全部走代理——读会多一跳，且会让现有的 `request()`、`ApiError`、错误态组件全部闲置。被否决：浏览器直接请求后端——违反「浏览器不直连后端」红线，HttpOnly cookie 也无法跨源携带。

### D3 从 `auth-proxy.ts` 抽出通用转发器，保留原函数作为薄委托

`forwardAuthRequest` 实际只做「转发 method/body/cookie/content-type + 回传 set-cookie + 上游故障降级 502」，与 auth 无关。抽出 `lib/backend-proxy.ts` 的 `forwardBackendRequest(request, path)`，`forwardAuthRequest` 改为一行委托。

被否决：直接在 posts 代理里 `import { forwardAuthRequest }`——可用但命名会长期误导；被否决：复制一份实现——两份降级逻辑会漂移（50200 文案、`getSetCookie` 兼容分支）。

### D4 详情页必须转发访问凭证

`request<T>()` 增加可选 `headers`（或等价的 `cookie` 参数）；`app/posts/[id]/page.tsx` 从 `cookies()` 取 `auth_token`，拼成 `cookie: auth_token=...` 转发，与 `lib/session.ts` 的做法一致。

不转发会导致：作者打开刚保存的草稿得到 404，而规格要求作者能看自己的草稿。被否决：详情页改成客户端取数——丢失 SSR、首屏骨架抖动，且草稿判定会变成两处逻辑。

### D5 Markdown 编辑器与渲染器：`@uiw/react-md-editor` + `@uiw/react-markdown-preview`

理由：它是**Markdown 源码编辑器**（契约存的正是 Markdown 原文），内置工具栏（标题、加粗、列表、链接、代码）与分栏预览；样式通过 CSS 变量暴露，可在 `globals.css` 映射到项目令牌；`peerDependencies` 为 `react >= 16.8`，与本项目 React 19.3 无冲突。预览组件与编辑器同源，详情页复用同一个引擎。

被否决：
- `@mdxeditor/editor`：WYSIWYG（Lexical）语义，实际存储仍需转 Markdown；依赖面极大（lexical + codemirror + 8 个 radix 包 + react-hook-form），样式改造成本高于收益。若产品后续明确要「所见即所得写作」，另开变更替换。
- 自研 textarea + 工具栏 + `react-markdown`：命令插入、选区处理、预览同步都要自己维护，且渲染器与编辑器仍是两套。
- `easymde` / `react-markdown-editor-lite`：无一线 React 19 支持。

### D6 编辑器只存在于客户端叶子，页面保持 server component

`app/posts/create/page.tsx`、`app/posts/[id]/edit/page.tsx` 负责门禁与取数，表单组件加 `'use client'`，编辑器用 `next/dynamic(..., { ssr: false })` 载入。

被否决：把整页设成客户端组件——会把门禁与首屏一并推到浏览器，丢掉 `redirect()` 与服务端 404 的能力。

### D7 渲染安全边界

正文按 Markdown 渲染，**不启用 `rehype-raw`**，内联 HTML 按文本呈现；渲染结果里不得出现 `javascript:` 可执行链接（由渲染器的默认 URL 变换保证，并有断言守住）。测试用 `MDEditor.Markdown`（或其底层预览组件）直接渲染危险输入断言输出，而不是断言库内部行为。

### D8 样式红线豁免（两处，需在 tasks 记录理由）

1. **第三方编辑器主题**：不在组件里写任何色值，而是在 `globals.css` 里把它暴露的变量映射到项目令牌（如 `--color-canvas-default: var(--card)`、`--color-border-default: var(--border)`）。令牌仍是唯一色源。
2. **用户内容图片**：正文内图片与封面图来自任意用户域名，无法满足 `next/image` 的 `remotePatterns`（也无法预知主机），改用原生 `<img>`，并显式给出 `alt`（正文图取 Markdown 的 alt 文本，封面取标题）。

这两条是对 `styling-conventions.md`「图片走 `next/image`」「不写任意色值」的有意豁免，理由与边界写入 `tasks.md` 与 ADR-0010。

### D9 时间格式化固定 `Asia/Shanghai`

`publishedAt` / `createdAt` / `updatedAt` 是 UTC、带 `Z`、毫秒精度。统一用 `Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', ... })` 在服务端格式化后输出文本，避免服务端与浏览器时区不同导致 hydration 警告。

### D10 草稿的可达性由「创建/编辑成功后的跳转」兜住

后端没有作者维度的列表端点，因此草稿的唯一入口是：创建或编辑成功后跳转到 `/posts/{id}`，详情页对作者显示「草稿」标记与编辑入口；用户仍无法从"列表"找回自己的草稿。这是本轮已知的体验缺口，记录在 `proposal.md` 的 Out of Scope 中，由后续「我的帖子」变更补齐。

### D11 删除用两步内联确认，不新增 dialog 组件

`components/ui/` 没有 dialog，`radix-ui` 已在依赖里但仍需新增封装与交互测试。删除按钮点击后原地展开「取消 / 确认删除」两个按钮，确认后才发请求。

被否决：`window.confirm`——不可样式化、无 `focus-visible` 环、测试要 mock 全局。

### D12 登录门禁沿用 `getCurrentUser()`，接受「未验证 ≈ 未登录」

`/api/auth/me` 对未验证账号返回 403，`getCurrentUser()` 一律返回 `null`。因此未验证用户访问 `/posts/create` 会去登录页；登录表单自身对 403 有「去验证页」的分流，用户不会卡死。

被否决（本轮）：新增三态会话读取（匿名 / 未验证 / 正常）——那是对 `account-session` 能力的修改，与本变更主题无关。

### D13 首页平台导航改为「外链项 / 站内项」两种形态

`PlatformEntry` 需要能表达站内入口：站内项用站内路径、外链项用 https URL。`platform-nav.tsx` 对站内项渲染 `next/link`（同标签、无 `target`），对外链项保持既有 `<a target="_blank" rel="noopener noreferrer">` 与「（在新标签页打开）」可访问名称。栅格改为 `grid-cols-1 md:grid-cols-2 lg:grid-cols-4`。

被否决：把站内入口塞进外链列表并靠 `href` 前缀判断——类型上不区分「必须 https」的既有约束，会削弱对默认数据的校验；被否决：新增独立区块——首页六插槽结构已定，加第七块改动面更大。

### D14 错误态重试按路由注册，不复用 `retryHealth`

现有 `retryHealth` 的 `revalidatePath('/')` 作用域只有首页。posts 三个页面需要各自的重新取数入口（`app/posts/actions.ts` 或页面内联 server action），不得让重试按钮看起来有效而实际什么都不做。

### D15 分页每页 12 条，越界页给回第 1 页入口

`total` 参与末页计算；`page` 非法（非数字、小于 1）按 1 处理；`page` 超出末页时后端仍返回空 `items`，前端呈现「本页没有帖子」而非「还没有攻略」。

### D16 校验与失败归一是纯函数，和 UI 解耦

`lib/post-form.ts` 放：本地校验（标题 1–200、正文 1–50000、封面绝对 http(s) ≤2048、标签 ≤8 且 kebab）、标签规范化（小写化、去重保序）、失败归一化（`40000` → 按 `data.fields` 落到五个字段 + 未匹配文案并入表单级；`40100`/`40300`/`42300`/网络 → 各自分支）。字段集合与顺序直接从契约派生，不在 UI 里写死中文键名映射。

## Risks / Trade-offs

- [首页视觉变更] 默认入口 3 → 4、栅格 3 列 → 2/4 列，会打破既有首页截图脚本与可能的 E2E 断言（如卡片计数）。→ 实施时先跑现有首页 E2E 与审计脚本，逐个核对断言；断言口径的变化必须落在本变更的 delta spec 里，不得直接改测试让它变绿。
- [第三方编辑器可访问性未知] 工具栏按钮的 `aria-label` 由库提供，未必达标。→ 第一个实施任务先做探针：渲染编辑器，断言工具栏内每个按钮都有可访问名称；不达标则加包装或降级到自研工具栏，并回写 design。
- [第三方 CSS 体积] 编辑器样式与高亮可能拉高首屏资源。→ 优先用 `@uiw/react-md-editor/nohighlight` 变体；发布页首屏是表单，影响可控；用 build 产物核对。
- [Vitest 与 CSS 导入] 组件 import 编辑器样式时 jsdom 环境可能报错。→ 实施时先验证，必要时在测试里 mock 样式或调整 vitest 配置（属测试资产，无需额外 change）。
- [hydration] 日期格式化若不固定时区会在 SSR/CSR 间不一致（D9）。
- [本地验证前提] `AUTH_MOCK` 只覆盖登录与注册，帖子页所有验证必须连真实后端（8081）；E2E 需 `--project` 对应 `playwright.real.config.ts` 的 dev profile。
- [草稿体验缺口] 无作者列表 → 存了草稿只能靠 URL 或紧接的跳转找回（D10）。
- [回滚] 纯前端新增 + 两处首页文件修改，回滚即 revert `frontend/` 提交；无数据迁移、无后端契约变更，回滚后不影响既有 `/`、`/login` 等页面。

## Migration Plan

1. `frontend/`：先提交依赖与纯逻辑（`lib/post-form.ts`、`lib/api.ts` 扩展、代理模块），再提交页面与组件，最后提交首页导航改动（可单独回滚）。
2. 门禁：`npm --prefix frontend run typecheck|lint|test:unit|format:check` + `node .harness/gates/check.mjs`。
3. 顶层：更新子模块指针 + 本变更产物 + ADR-0010。
4. 兼容性：契约与 `api-schema.d.ts` 不变；`docs/api/openapi.json` 不动，故 `api-contract` 门禁无需重跑生成。

## Open Questions

- 首页导航第四张卡的文案与图标（暂定「社区攻略」，简介一句话）待产品定稿，变更内可按暂定值实施，文案替换不影响规格。
