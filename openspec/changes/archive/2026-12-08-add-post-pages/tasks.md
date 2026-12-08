# Tasks

> 复用的既有实现：`lib/http.ts` 的信封工具、`lib/session-client.ts` 的 `sessionFetch`、`components/retry-button.tsx`、`components/home/filter-options.ts` 的取值白名单写法。

## 1. 依赖与编辑器探针

- [x] 1.1 在 `frontend/package.json` 增加 `@uiw/react-md-editor` 与 `@uiw/react-markdown-preview`（优先 nohighlight 变体），验证：`npm --prefix frontend ls @uiw/react-md-editor @uiw/react-markdown-preview` 打印版本，`npm --prefix frontend run build` 通过
- [x] 1.2 新建 `frontend/components/posts/markdown-editor.test.tsx`：断言工具栏每个按钮具备可访问名称、`<script>` 与 `onerror` 不被执行、`[x](javascript:alert(1))` 不生成 `javascript:` 链接，验证：`npm --prefix frontend run test:unit -- components/posts/markdown-editor.test.tsx` 先失败（模块不存在）
- [x] 1.3 实现 `frontend/components/posts/markdown-editor.tsx`（`'use client'` + `next/dynamic` 载入编辑器），验证：1.2 的用例转绿
- [x] 1.4 实现 `frontend/components/posts/markdown-content.tsx`（正文只读渲染，复用同一引擎），验证：`markdown-content.test.tsx` 中危险输入与常规语法用例全绿
- [x] 1.5 新建 `openspec/changes/add-post-pages/red-evidence.md`，记录 1.2/1.4 的失败输出，验证：文件含至少两段真实失败日志

## 2. 服务端读封装

- [x] 2.1 在 `frontend/lib/api.test.ts` 追加用例：列表拼接 `page`/`size=12`/`tag`（无 tag 时不拼）、详情无凭证不带 `cookie` 头，验证：用例先失败（函数不存在）
- [x] 2.2 在 `frontend/lib/api.ts` 增加 `PostListItem`/`PostPage`/`PostDetail` 类型别名、`request()` 的可选 `headers`、`getPostList()` 与 `getPostDetail()`，验证：2.1 用例转绿且既有 api 用例不回归
- [x] 2.3 在 `frontend/lib/api.test.ts` 追加：传入凭证时 `fetch` 收到 `cookie: auth_token=...`、`cache: 'no-store'`，验证：用例转绿

## 3. 写封装与同源代理

- [x] 3.1 新建 `frontend/lib/backend-proxy.test.ts`：转发 method/body/cookie/content-type，上游不可达返回 502 与统一信封，验证：先失败
- [x] 3.2 抽出 `frontend/lib/backend-proxy.ts` 的 `forwardBackendRequest()`，并把 `frontend/lib/auth-proxy.ts` 改为委托，验证：`backend-proxy.test.ts` 与既有 `auth-proxy.test.ts`、8 个 `app/api/auth/**/route.test.ts` 全绿
- [x] 3.3 新建 `frontend/app/api/posts/route.test.ts`：POST 转发到 `/api/posts`；GET/PUT/PATCH/DELETE 返回 405 且响应体为 `{code,message,data}`，验证：先失败
- [x] 3.4 实现 `frontend/app/api/posts/route.ts`（`export const dynamic = 'force-dynamic'`），验证：3.3 转绿
- [x] 3.5 新建 `frontend/app/api/posts/[id]/route.test.ts`：PATCH/DELETE 转发到 `/api/posts/{id}`；GET/POST/PUT 返回 405，验证：先失败
- [x] 3.6 实现 `frontend/app/api/posts/[id]/route.ts`，验证：3.5 转绿
- [x] 3.7 新建 `frontend/lib/posts-client.test.ts`：三个写函数命中同源路径、带 `content-type: application/json`、401 时经 `sessionFetch` 续期后重放一次，验证：先失败
- [x] 3.8 实现 `frontend/lib/posts-client.ts`（浏览器侧，复用 `sessionFetch`），验证：3.7 转绿

## 4. 表单纯逻辑

- [x] 4.1 新建 `frontend/lib/post-form.test.ts`：标题空白/超长、正文空/超长、封面相对路径与 `javascript:`、标签超 8 项与非法格式，验证：先失败
- [x] 4.2 实现 `frontend/lib/post-form.ts` 的本地校验与标签规范化（小写、去重保序、最多 8），验证：4.1 转绿
- [x] 4.3 在 `frontend/lib/post-form.test.ts` 追加失败归一化用例：`40000` 按 `data.fields` 落到五个字段、未匹配文案并入表单级、`40300`、`42300` 取剩余秒数、无 `code` 归为网络失败，验证：先失败
- [x] 4.4 实现 `frontend/lib/post-form.ts` 的 `normalizePostFailure()`，验证：4.3 转绿
- [x] 4.5 追加用例：编辑态清空封面产出 `null`、清空标签产出 `[]`、未改动字段不出现在载荷，验证：先失败（顺序偏差见 `red-evidence.md` 第 5 节）
- [x] 4.6 实现 `toCreatePayload()` / `toUpdatePayload()`，验证：4.5 转绿

## 5. 列表页

- [x] 5.1 新建 `frontend/components/posts/post-card.test.tsx`：标题、标签链接到 `?tag=`、发布时间文本、无封面时布局不塌陷，验证：先失败
- [x] 5.2 实现 `frontend/components/posts/post-card.tsx`，验证：5.1 转绿
- [x] 5.3 新建 `frontend/components/posts/post-list-view.test.tsx`：空态文案与「写第一篇」入口、越界页「本页没有帖子」、首页禁用上一页、末页禁用下一页、当前筛选标签可见，验证：先失败
- [x] 5.4 实现 `frontend/components/posts/post-list-view.tsx` 与 `frontend/components/posts/pagination.tsx`（`cn()` 处理禁用样式），验证：5.3 转绿
- [x] 5.5 新建 `frontend/app/posts/page.test.tsx`：`?page=abc` 按 1 取数、`?tag=Food` 不透传、后端抛错时渲染错误态与重试，验证：先失败
- [x] 5.6 实现 `frontend/app/posts/page.tsx`、`frontend/app/posts/layout.tsx`（返回首页 + `AccountBar`）、`frontend/app/posts/loading.tsx`、`frontend/app/posts/actions.ts`（按路由 `revalidatePath`），验证：5.5 转绿

## 6. 详情页

- [x] 6.1 新建 `frontend/components/posts/post-detail-view.test.tsx`：正文渲染、标签、发布时间、草稿标记为文本、无封面不渲染封面区、匿名不出现作者操作区，验证：先失败
- [x] 6.2 实现 `frontend/components/posts/post-detail-view.tsx`，验证：6.1 转绿
- [x] 6.3 新建 `frontend/app/posts/[id]/page.test.tsx`：非十进制 id 调 `notFound()`、后端 404 调 `notFound()`、账号/网络错误渲染错误态而非「不存在」、有凭证时转发 cookie，验证：先失败
- [x] 6.4 实现 `frontend/app/posts/[id]/page.tsx` 与 `frontend/app/posts/[id]/not-found.tsx`，验证：6.3 转绿
- [x] 6.5 新建 `frontend/components/posts/post-actions.test.tsx`：点删除只展开确认、取消不发请求、确认只发一次、失败展示响应 `message` 且不跳转，验证：先失败
- [x] 6.6 实现 `frontend/components/posts/post-actions.tsx`（编辑入口 + 两步删除确认），验证：6.5 转绿，并接入 6.4 的页面

## 7. 发布页

- [x] 7.1 新建 `frontend/components/posts/tag-input.test.tsx`：回车与逗号生成、重复去重保序、非法格式就地提示、超过 8 项拒绝、可删除已有标签，验证：先失败
- [x] 7.2 实现 `frontend/components/posts/tag-input.tsx`，验证：7.1 转绿
- [x] 7.3 新建 `frontend/components/posts/cover-input.test.tsx`：非 http 地址就地提示、预览失败展示兜底占位、清空后不提交空字符串，验证：先失败
- [x] 7.4 实现 `frontend/components/posts/cover-input.tsx`，验证：7.3 转绿
- [x] 7.5 新建 `frontend/components/posts/post-form.test.tsx`：本地校验阻止提交、字段错误就地展示、提交中按钮禁用且只发一次请求、「存草稿」与「发布」分别产出 `draft`/`published`、成功后跳转详情，验证：先失败
- [x] 7.6 实现 `frontend/components/posts/post-form.tsx`（组合编辑器、标题、封面、标签与两个提交动作），验证：7.5 转绿
- [x] 7.7 新建 `frontend/app/posts/create/page.test.tsx`：未登录 `redirect('/login?next=%2Fposts%2Fcreate')`、已登录渲染表单且不出现登录页，验证：先失败
- [x] 7.8 实现 `frontend/app/posts/create/page.tsx`，验证：7.7 转绿

## 8. 编辑页

- [x] 8.1 新建 `frontend/app/posts/[id]/edit/page.test.tsx`：未登录跳登录并回跳、他人已发布帖呈现无权提示与回详情入口、他人草稿与不存在同形 `notFound()`、作者看到已预填的表单，验证：先失败
- [x] 8.2 实现 `frontend/app/posts/[id]/edit/page.tsx`（服务端取详情 + 作者判定 + 复用表单），验证：8.1 转绿
- [x] 8.3 在 `frontend/components/posts/post-form.test.tsx` 追加编辑模式用例：提交走 PATCH、载荷为增量字段（未改动项省略）、清空封面为 `null`、状态可在 `draft`/`published` 间切换，验证：先失败
- [x] 8.4 在 `frontend/components/posts/post-form.tsx` 接入编辑模式并转绿 8.3，验证：8.3 全绿且 7.5 不回归

> 口径修订：8.3 原写「载荷为全字段」，与 4.5/4.6 已实现的「未改动字段不出现在载荷」冲突。以后端 `PostUpdateRequest` 的 setter 语义为准（省略即保持原值、显式 `null` 才是清空），保留增量载荷：它是唯一能同时表达「清空封面」与「不动封面」的形态，也避免把用户未编辑的字段一并覆盖。规格「编辑页局部更新语义」的三个 Scenario 在该形态下均成立（仅改标题时载荷只有 `title`，其他字段由后端保持原值）。

## 9. 首页站内入口

- [x] 9.1 在 `frontend/components/home/platform-nav.test.tsx` 追加：默认渲染四张卡、站内项无 `target` 与「在新标签页打开」文案、外链项仍有 `noopener noreferrer`、可键盘触发，验证：先失败
- [x] 9.2 修改 `frontend/components/home/platforms.tsx`：入口类型区分站内与站外，默认列表加「社区攻略」站内项，验证：类型检查通过且 9.1 的默认四卡断言转绿
- [x] 9.3 修改 `frontend/components/home/platform-nav.tsx`：站内项用 `next/link`、外链项保持原行为，栅格改 `grid-cols-1 md:grid-cols-2 lg:grid-cols-4`，验证：9.1 全绿
- [x] 9.4 核对既有首页断言：`npm --prefix frontend run test:unit` 与 `npx playwright test tests/e2e/homepage-hero.spec.ts`，若存在卡片计数/列数断言，按 `specs/homepage-platform-nav/spec.md` 的 delta 更新并在本文件记录

> 9.4 结论：`tests/e2e/**` 检索 `grid-cols|YouTube|Reddit|平台|platform` 无命中，`homepage-hero.spec.ts` 只覆盖 HERO 搜索与背景兜底（18 用例全绿）；单测 392 用例全绿。旧口径（三张卡、`md:grid-cols-3`）只存在于 `platform-nav.test.tsx`，已按 delta 更新，无需改 E2E。

## 10. 样式令牌与豁免记录

- [x] 10.1 在 `frontend/app/globals.css` 把编辑器主题变量映射到既有令牌（如 `--color-canvas-default: var(--card)`），验证：`app/brand-colors.test.ts` 与 `npm --prefix frontend run test:unit` 全绿
- [x] 10.2 检查新增文件无 hex/rgb/oklch 字面量与 `text-[#...]` 类任意值，验证：`grep -rniE "#[0-9a-f]{3,8}|rgb\(|oklch\(" frontend/components/posts frontend/app/posts` 只命中令牌定义文件
- [x] 10.3 新建 `docs/decisions/0010-markdown-editor-and-render-safety.md`：选型与被否决方案、`<img>` 与主题映射豁免、不启用 `rehype-raw` 的安全边界，验证：文件存在且四段齐全
- [x] 10.4 在本文件追加「约定豁免记录」小节，逐条写明豁免点（正文图片不走 `next/image`、编辑器主题变量例外）与理由，验证：小节存在且与 10.3 结论一致

## 11. 集成验证

- [x] 11.1 新建 `tests/e2e/posts.real.spec.ts`：登录 → 发布 → 详情可见 → 编辑标题 → 撤回草稿 → 删除 → 列表不再出现，验证：后端 dev profile（8081）启动后 `npx playwright test --config playwright.real.config.ts tests/e2e/posts.real.spec.ts` 全绿

> 11.1 记录（详见 `red-evidence.md` 第 9 节）：
> 1. 首轮失败于发布后停在 `/posts/create`（40100）。根因是 dev 种子账号 id 为 `"dev-seed-1"`，而 `PostService.authorId()` 按数据库约定要求 `sub` 可解析为 BIGINT；注册用户的 id 本就是十进制序列。已在 `backend/` 修正 `DevSeedAccount.SEED_ID` 并补失败单测 `seedIdIsDecimal`（RED→GREEN，`mvn test` 231 用例全绿）。这是本次变更在集成验证阶段暴露的存量缺陷，改动仅限 dev 种子数据。
> 2. 修完后详情页报 `useRef only works in Client Components`：`components/posts/markdown-content.tsx` 未标 `'use client'` 却引入带 hooks 的 `@uiw/react-markdown-preview`。已加指令（客户端组件仍随首屏 SSR）。jsdom 单测与 `next build` 都覆盖不到这条边界。
> 3. 最后一步「删除后访问」原断言 HTTP 404，实际 Next 流式响应渲染 `notFound()` 时为 200；规格只约束「呈现同一页面并给回列表入口」，故改为断言 not-found 页标题与入口可见（口径调整，非弱化：仍断言页面内容正确）。
> 4. 因后端有改动，12 组需额外包含 `backend/` 子仓库提交与指针更新。

- [x] 11.2 浏览器目检桌面 1400：列表分页与标签筛选、详情正文排版、发布页编辑器分栏，验证：截图存档到 `.tmp-verify/posts-desktop-1400.png` 并逐项核对
- [x] 11.3 浏览器目检移动 390：列表单列、详情正文无横向滚动、编辑器工具栏不溢出，验证：截图存档到 `.tmp-verify/posts-mobile-390.png`
- [x] 11.4 人类检查点：首页导航四卡的移动单列 / 768 两列 / 1024 四列，验证：三个视口截图经用户确认放行

> 11.4 记录：脚本 `.tmp-verify/home-platform-audit.mjs` 在 390 / 768 / 1024 下读取导航栅格的 `grid-template-columns`，列数分别为 1 / 2 / 4，三视口 `overflow=0`；截图 `.tmp-verify/home-platform-390.png`、`home-platform-768.png`、`home-platform-1024.png` 经用户确认放行。

> 11.2 / 11.3 记录：脚本 `.tmp-verify/posts-audit.mjs` 先通过同源接口造 13 条已发布帖子（含标签与封面），再拓 8 张图（`.tmp-verify/posts-list-desktop-1400.png`、`posts-page2-desktop-1400.png`、`posts-tag-desktop-1400.png`、`posts-detail-desktop-1400.png`、`posts-create-desktop-1400.png`、`posts-list-mobile-390.png`、`posts-detail-mobile-390.png`、`posts-create-mobile-390.png`），同时用 `documentElement.scrollWidth - clientWidth` 量横向溢出、监听 `console`/`pageerror`：8 个页面均 `overflow=0`、控制台零错误。目检结论：桌面列表 3 列、每页 12 张、分页文案「第 N / M 页」与上/下一页禁用态正确；`?tag=city-walk` 顶部出现「当前筛选 + 清除筛选」且列表只剩带该标签的帖子；详情页封面 → 时间 → 标题 → 标签 → 作者操作区 → Markdown 正文（标题/列表/引用/代码块）顺序正确；发布页编辑器左右分栏且四个字段与两个提交动作可见；移动端列表单列、详情与编辑器无横向滚动，编辑器工具栏在 390 下换行但不溢出。补充观察：内容图地址不可达时保留浏览器原生破图（用户域名不可预知，已归入 ADR-0010 的豁免边界）。
- [x] 11.5 停后端验证降级：`/posts` 与 `/posts/{id}` 显示可读错误与重试、发布表单提交提示服务不可用且不丢内容，验证：截图与现象记录

> 11.5 记录：脚本 `.tmp-verify/posts-degraded.mjs` 在发布页填好标题与正文后从端口查到后端 PID 并 `Stop-Process`，确认 8081 不再监听后点「发布」。结果：表单底部出现 `role=alert`「服务暂时不可用，请稍后再试」，标题与正文原样保留（`titleKept=true`、`contentKept=true`）；`/posts` 渲染「攻略列表暂时打不开」+「重试」；详情页渲染「这篇攻略暂时打不开」+「重试」，且不含「帖子不存在或已删除」（与 404 区分）。截图：`posts-degraded-create.png`、`posts-degraded-list.png`、`posts-degraded-detail.png`。顶栏在后端不可用时从昵称+退出退化为「登录」入口，未白屏。
- [x] 11.6 运行门禁 `node .harness/gates/check.mjs` 与 `openspec validate --all --strict`，验证：退出码 0 且全绿

> 11.6 记录：首轮 format 门禁红在 `components/home/platform-nav.tsx` 与 `platform-nav.test.tsx`（组 9 重写后未跑 prettier），`npx prettier --write` 两个文件后重跑得「通过 10/10」：openspec 25 项全绿、format（spotless + prettier）、lint、typecheck（后端子仓 clean compile + 前端 tsc）、api-contract（快照 + 派生类型）、test（后端 231 + 前端 64 文件 / 393 用例）。

## 12. 提交与推送

- [x] 12.1 在 `frontend/` 子仓库按精确路径（`app/posts`、`app/api/posts`、`components/posts`、`components/home`、`lib`、`package.json`、`package-lock.json`、`app/globals.css`）提交并推送，验证：`git -C frontend log -1 --stat` 与 `git -C frontend status` 干净

> 12.1 记录：除任务原列路径外，本次还包含 `components/retry-button.tsx` 与 `retry-button.test.tsx`（重试按钮支持自定义文案，列表/详情错误态复用）与 `vitest.config.ts`（`@uiw/*` 转译白名单），提交 `3022c89`（58 files, +6308/−357），已推送 `43425ad..3022c89 main -> main`。**因 11.1 修了后端种子 id，backend 子仓库另行先提交推送**：`be4dfc4`（2 files, +18/−2），推送 `3fc814a..be4dfc4 main -> main`。两个子仓库 `status` 均干净。
- [x] 12.2 顶层提交子模块指针、`openspec/changes/add-post-pages/` 与 `docs/decisions/0010-*.md` 并推送，验证：`git status` 干净、`git submodule status` 指针已更新

> 12.2 记录：归档先于顶层提交执行，`openspec archive add-post-pages --yes` 将变更移至 `openspec/changes/archive/2026-12-08-add-post-pages/` 并把 delta 合入主规格（`homepage-platform-nav` +3/−3、新建 `posts-pages` +23，共 +26/−3）；归档后重跑 `openspec validate --all --strict` 得 25 项全过，`node .harness/gates/check.mjs` 再次 10/10 绿。顶层提交范围：两个子模块指针、归档后的 change 目录、`openspec/specs/posts-pages/` 与 `homepage-platform-nav/spec.md`、`docs/decisions/0010-*.md` 与索引 `README.md`、`tests/e2e/posts.real.spec.ts`。

## 约定豁免记录

以下两处是对 `.qoder/rules/styling-conventions.md` 的有意豁免，理由与边界与 ADR-0010 一致；除这两处外，新增文件仍按既有约定执行（颜色只用令牌、其它图片走 `next/image`、装饰图 `aria-hidden`）。

1. **用户内容图不走 `next/image`**（正文内图片、封面预览、列表/详情封面卡）。
   理由：图片来源是任意用户域名，`next/image` 的 `remotePatterns` 需要在构建前声明主机，无法预知。
   边界：只限用户提供的内容地址；自带静态资源与图标仍按原约定。所有内容图必须带描述性 `alt`（正文取 Markdown alt、封面取「封面预览」或帖子标题）。触发条件变化（改为自有图床域名）时改回 `next/image` + 固定 `remotePatterns`。
2. **第三方 Markdown 主题变量例外**。
   理由：`@uiw/react-md-editor` / `@uiw/react-markdown-preview` 自带宽高与主题变量，改它的产物或覆盖内部类名会在升级时碎。
   边界：只在 `frontend/app/globals.css` 的 `.posts-markdown` 作用域内映射库暴露的三个变量（`--color-canvas-default`、`--color-border-default`、`--color-fg-default`）到 `var(--background)` / `var(--border)` / `var(--foreground)`；组件与页面不写任何色值，令牌仍是唯一色源。

验证：`Select-String` 检索 `frontend/components/posts`、`frontend/app/posts`、`frontend/lib/post-form.ts`、`frontend/lib/format-date.ts` 无 `#hex` / `rgb(` / `oklch(` / `text-[#` 命中；`app/brand-colors.test.ts` 与 `lib/**` 共 13 文件 / 114 用例全绿。
