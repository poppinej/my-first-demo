# ADR-0010：帖子页的 Markdown 编辑器选型与渲染安全边界

- 状态：已采纳（accepted）
- 日期：2026-12-08
- 决策者：项目维护者 + AI 编码代理

## 背景

站内攻略的正文以 Markdown 原文存储（后端契约 `PostCreateRequest.content` / `PostUpdateRequest.content`），前端同时需要三件事：

1. **写作**：标题、加粗、列表、链接、代码块等格式化能力，且能边写边看效果。
2. **阅读**：详情页把同一份 Markdown 渲染成排版后的正文。
3. **不偏差**：编辑器预览与详情页必须是一套渲染管线，否则「编辑器里是什么样、发出来是什么样」无法保证。

同时有两条既有红线会被这个能力撞上：

- `styling-conventions.md` 要求「颜色只来自 `globals.css` 的令牌」「图片走 `next/image`」。
- `frontend-conventions.md` 要求第三方能力尽量收在客户端叶子，不把整页变成客户端组件。

安全方面，正文来自用户输入，渲染时必须排除内联 HTML 执行面（`<script>`、`onerror` 等）与 `javascript:` 协议链接。

## 决策

**选型：`@uiw/react-md-editor`（编辑器）+ `@uiw/react-markdown-preview`（只读渲染），两者同源，均用 `nohighlight` 变体。**

具体做法：

- **客户端边界**：编辑器走 `next/dynamic(..., { ssr: false })`，只有表单组件是 `'use client'`；`/posts/create`、`/posts/[id]/edit` 页面本身仍是 server component，负责门禁与取数（清单见 D6）。
- **渲染安全**：不启用 `rehype-raw`。用 `remarkPlugins: [escapeRawHtml]`（`lib/markdown.ts`）在 mdast 阶段把 `html` 节点改写成纯文本或段落，由 React 转义后原样显示；用 `urlTransform: safeUrlTransform` 只放行 `http:` / `https:` / `mailto:` 与无协议地址（相对路径、锚点），其余协议一律替换为空串。两条都在编辑器预览与详情页渲染上同时挂载。
- **样式豁免一（第三方主题变量）**：组件里不写任何色值，改为在 `globals.css` 用 `.posts-markdown` 作用域把库暴露的三个变量指向项目令牌：
  ```css
  .posts-markdown {
    --color-canvas-default: var(--background);
    --color-border-default: var(--border);
    --color-fg-default: var(--foreground);
  }
  ```
  令牌仍是唯一色源，明暗主题跟随 `.dark`；没有修改第三方产物，也没有新增全局变量。
- **样式豁免二（用户内容图片）**：正文内图片与封面图来自任意用户域名，`next/image` 的 `remotePatterns` 无法预知主机，因此使用原生 `<img>`，并强制 `alt`：正文图取 Markdown 的 alt 文本，封面预览取「封面预览」，卡片封面取帖子标题。纯装饰图标继续 `aria-hidden`。
- **读写分侧**：读走服务端 `lib/api.ts` 直连后端（详情页需要看自己草稿时从 `cookies()` 取 `auth_token` 显式转发）；写由浏览器请求本站 `/api/posts` 与 `/api/posts/{id}`，Route Handler 再转给后端，复用 `forwardBackendRequest()` 与 `sessionFetch()` 的 401 续期（ADR-0005 / ADR-0006）。

这两条是有限豁免，不是放弃红线：新增的其它图片与颜色仍按 `styling-conventions.md` 执行；豁免点与理由同步写在 `openspec/changes/add-post-pages/tasks.md` 的「约定豁免记录」。

## 备选方案与取舍

| 方案 | 优点 | 代价 | 为什么未采纳 |
| --- | --- | --- | --- |
| `@uiw/react-md-editor` + `@uiw/react-markdown-preview`（本决策） | 源码编辑器语义与契约一致；内置工具栏与分栏预览；预览与只读渲染同一引擎；`peerDependencies` 为 `react >= 16.8`，与 React 19.3 兼容 | 样式自带宽高与主题变量，需要一次令牌映射；工具栏可访问性由库决定 | — |
| `@mdxeditor/editor` | 所见即所得，写作体验最接近文档软件 | WYSIWYG（Lexical）语义，实际仍要转 Markdown；依赖面大（lexical + codemirror + 8 个 radix 包 + react-hook-form），改造成本高于收益 | 存储语义与依赖规模都不划算；若产品明确要「所见即所得写作」，另开变更替换 |
| 自研 `textarea` + 工具栏 + `react-markdown` | 依赖最少，样式完全可控 | 命令插入、选区处理、预览同步都要自己维护；编辑器与详情页仍是两套渲染 | 维护成本落在自己身上，且「不偏差」目标更难保证 |
| `easymde` / `react-markdown-editor-lite` | 体积小、API 简单 | 无一线 React 19 支持 | 技术栈不匹配 |
| 使用 `rehype-raw` 支持内联 HTML | 作者可以写 HTML 片段 | 直接打开 XSS 面（事件属性、`javascript:`、样式注入） | 与「正文按 Markdown 渲染、内联 HTML 按文本呈现」的规格冲突 |
| 全部请求走同源代理 | 只有一条链路 | 读多一跳；`request()`、`ApiError` 与既有错误态组件闲置 | 服务端直连是既有取数原则，没必要为统一而退化 |
| 浏览器直连后端 | 少一跳 | 违反「浏览器不直连后端」红线，HttpOnly cookie 无法跨源携带，还需 CORS/CSRF | 与 ADR-0006 的同域单源决策直接冲突 |
| 编辑器客户端静态导入 | 实现简单 | SSR 阶段触碰 DOM 会报错，页面被迫降级为客户端组件 | 会连带丢掉门禁的 `redirect()` 与服务端 404 |
| 正文图片改用 `next/image` + 通配 `remotePatterns` | 统一走框架图片优化 | 需要对任意远程主机开白名单，等于放弃域名边界 | 安全收益为负；豁免并保留原生 `<img>` 更可控 |
| 修改 `@uiw` 的 CSS 产物或覆盖其内部类名 | 视觉可完全对齐 | 依赖内部类名，升级即碎；等同于把第三方实现细节写进自己代码 | 变量映射是库公开的定制点，稳定性更高 |

## 后果

**正面**

- 写作与阅读共用一套渲染管线，「编辑器里什么样、详情页什么样」不再靠人工对齐。
- 危险输入在 markdown 阶段就被降级为文本，且 URL 白名单集中在 `lib/markdown.ts` 一处，可被单测直接覆盖。
- 第三方主题只经由 `globals.css` 的三个变量接入令牌，组件与页面中不出现色值，明暗主题自动一致。

**负面 / 需要承担的代价**

- 编辑器包体积与首屏资源高于纯 `textarea`：用 `nohighlight` 变体缓解，且只出现在发布/编辑页，不影响列表与详情首屏。
- 工具栏按钮的可访问名称由库提供，项目无法在测试里逐一断言其文案；如需完全掌控，只能换成自研工具栏。
- `escapeRawHtml` 是项目自维护的 mdast 变换，升级 `@uiw` 系列时若上游改掉 `html` 节点形态，需要重新核对。
- 原生 `<img>` 失去 `next/image` 的自动优化（尺寸、格式、懒加载策略需手写），用户内容图可能较大。
- 内容图地址不可达时保留浏览器原生破图，展示组件不额外挂 `onError` 占位：列表卡与详情都是服务端组件，为了兜底而整棵改成客户端组件，收益不抵代价；可访问性仍由必填 `alt` 兜底。封面输入框属客户端组件，已自带预览失败占位。
- 一次豁免就是一次先例：后续再遇到「用户提供远程图片」时，应按本 ADR 的边界处理，而不是逐页发明。

**触发重新评估的条件**

- 产品明确要求「所见即所得写作」，而不接受 Markdown 源码编辑。
- `@uiw` 系列出现 React 20 不兼容，或超过半年无维护。
- 引入图片上传并托管到自有域名：届时可改回 `next/image` + 固定 `remotePatterns`，正文图片豁免失效。

## 关联

- 规格：`openspec/specs/posts-pages/spec.md`（渲染安全、正文图片、编辑器工具栏）
- 上游契约：`openspec/specs/posts-api/spec.md`（正文字段约束）、`docs/api/openapi.json`
- 前序决策：ADR-0005 / ADR-0006（同源转发与 cookie 语义）、ADR-0003（Next.js 服务端渲染）
- 变更：`openspec/changes/add-post-pages/`（含 `design.md` D5 / D7 / D8 与 `tasks.md`「约定豁免记录」）
- 实现：`frontend/components/posts/markdown-editor.tsx`、`frontend/components/posts/markdown-content.tsx`、`frontend/lib/markdown.ts`、`frontend/app/globals.css`
- 规则：`.qoder/rules/styling-conventions.md`、`.qoder/rules/frontend-conventions.md`
