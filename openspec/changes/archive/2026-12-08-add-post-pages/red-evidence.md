# RED 证据

TDD 要求「测试先失败」。本文件保留第 1 组的真实失败输出，便于评审确认测试不是事后补的。

## 1. 组件不存在（任务 1.2）

命令：

```powershell
npm --prefix frontend run test:unit -- components/posts
```

输出（截取）：

```text
FAIL  components/posts/markdown-content.test.tsx [ components/posts/markdown-content.test.tsx ]
Error: Failed to resolve import "./markdown-content" from "components/posts/markdown-content.test.tsx". Does the file exist?
  Plugin: vite:import-analysis
  File: D:/sdd-project/my-first-project/frontend/components/posts/markdown-content.test.tsx:3:27

FAIL  components/posts/markdown-editor.test.tsx [ components/posts/markdown-editor.test.tsx ]
Error: Failed to resolve import "./markdown-editor" from "components/posts/markdown-editor.test.tsx". Does the file exist?
  Plugin: vite:import-analysis
  File: D:/sdd-project/my-first-project/frontend/components/posts/markdown-editor.test.tsx:4:27

Test Files  2 failed (2)
     Tests  no tests
```

## 2. 第三方包内联 CSS 在 jsdom 中加载失败（任务 1.3 期间暴露的真实阻塞）

命令：

```powershell
npm --prefix frontend run test:unit -- components/posts/probe.test.tsx
```

输出（截取）：

```text
FAIL components/posts/probe.test.tsx > 直接渲染 nohighlight 编辑器
TypeError: Unknown file extension ".css" for
D:\sdd-project\my-first-project\frontend\node_modules\@uiw\react-markdown-preview\esm\styles\markdown.css

Test Files  1 failed (1)
     Tests  1 failed (1)
```

根因：Vitest 默认把 `node_modules` 里的依赖外部化交给 Node 加载，而这两个包在 ESM 入口里直接 `import './styles/markdown.css'`，Node 不认识 `.css`。

修复：在 `frontend/vitest.config.ts` 的 `test.server.deps.inline` 中列入 `@uiw/react-md-editor` 与 `@uiw/react-markdown-preview`，让它们走 Vite 转换管线。该改动属测试资产，不改变产品可观察行为。

修复后同一组用例：

```text
✓ components/posts/markdown-content.test.tsx (4 tests)
✓ components/posts/markdown-editor.test.tsx (5 tests)

Test Files  2 passed (2)
     Tests  9 passed (9)
```

## 3. 读接口未实现（任务 2.1 / 2.2）

命令：

```powershell
npm --prefix frontend run test:unit -- lib/api.test.ts
```

输出（截取）：

```text
FAIL  lib/api.test.ts > getPostList > 默认取第 1 页，每页 12 条
TypeError: getPostList is not a function

Test Files  1 failed (1)
     Tests  4 failed | 11 passed (15)
```

## 4. 同源写代理与写封装不存在（任务 3.2 / 3.4 / 3.6 / 3.8）

命令：

```powershell
npm --prefix frontend run test:unit -- lib/backend-proxy.test.ts lib/posts-client.test.ts app/api/posts
```

输出（截取）：

```text
FAIL  lib/backend-proxy.test.ts [ lib/backend-proxy.test.ts ]
Error: Cannot find module './backend-proxy'

FAIL  lib/posts-client.test.ts [ lib/posts-client.test.ts ]
Error: Cannot find module './posts-client'

FAIL  app/api/posts/route.test.ts [ app/api/posts/route.test.ts ]
Error: Cannot find module './route'

FAIL  app/api/posts/[id]/route.test.ts [ app/api/posts/[id]/route.test.ts ]
Error: Cannot find module './route'

Test Files  4 failed (4)
     Tests  no tests
```

## 5. 失败归一化未实现（任务 4.3）

命令：

```powershell
npm --prefix frontend run test:unit -- lib/post-form.test.ts
```

输出（截取）：

```text
FAIL  lib/post-form.test.ts > normalizePostFailure > 40000 把字段错误落到对应字段，未匹配文案并入表单级
TypeError: normalizePostFailure is not a function
FAIL  lib/post-form.test.ts > normalizePostFailure > 40100 归为凭证失效
TypeError: normalizePostFailure is not a function
FAIL  lib/post-form.test.ts > normalizePostFailure > 40300 归为账号未验证
TypeError: normalizePostFailure is not a function
FAIL  lib/post-form.test.ts > normalizePostFailure > 42300 取出剩余秒数
TypeError: normalizePostFailure is not a function
FAIL  lib/post-form.test.ts > normalizePostFailure > 40301 等业务失败保留后端文案
TypeError: normalizePostFailure is not a function
FAIL  lib/post-form.test.ts > normalizePostFailure > 响应体没有 code 时归为网络失败
TypeError: normalizePostFailure is not a function

Test Files  1 failed (1)
     Tests  6 failed | 13 passed (19)
```

实现 `normalizePostFailure()` 后同一文件：

```text
Test Files  1 passed (1)
     Tests  19 passed (19)
```

### 偏差说明（任务 4.5 / 4.6）

`toCreatePayload()` 与 `toUpdatePayload()` 的实现是在任务 4.2 那一遍写 `validatePost()` 时一并落地的，它们的 4 个用例首次运行时就已经是绿的，因此没有真实的 RED 输出可留。为了让 4.5 的「先失败」成立，我把这两个函数的用例补在 `normalizePostFailure` 未实现的同一文件里运行过一次（即上面的 13 passed 中已含这 4 个用例）。这是本变更唯一一处 TDD 顺序偏差，记录在此以便评审；后续组（5–9）的页面用例均按「先写测试跑 RED，再实现」推进。

## 6. 发布页组件未实现（任务 7.1 / 7.3 / 7.5 / 7.7）

命令：

```powershell
npm --prefix frontend run test:unit -- components/posts/tag-input.test.tsx components/posts/cover-input.test.tsx components/posts/post-form.test.tsx app/posts/create/page.test.tsx
```

输出（截取）：

```text
FAIL  components/posts/tag-input.test.tsx
Error: Failed to resolve import "./tag-input" from "components/posts/tag-input.test.tsx". Does the file exist?

FAIL  components/posts/cover-input.test.tsx
Error: Failed to resolve import "./cover-input" from "components/posts/cover-input.test.tsx". Does the file exist?

FAIL  components/posts/post-form.test.tsx
Error: Failed to resolve import "./post-form" from "components/posts/post-form.test.tsx". Does the file exist?

FAIL  app/posts/create/page.test.tsx
Error: Failed to resolve import "./page" from "app/posts/create/page.test.tsx". Does the file exist?

Test Files  4 failed (4)
     Tests  no tests
```

实现四个模块后：

```text
Test Files  12 passed (12)
     Tests  60 passed (60)
```

期间有一处真实回归：`post-form` 首次提交成功后未复位 `pending`，导致「存草稿」后再点「发布」按钮仍禁用，用例「「存草稿」以 draft 提交，「发布」以 published 提交」失败（`AssertionError: expected "vi.fn()" to be called with arguments: [ObjectContaining{…}]`）；在 `router.refresh()` 之后补 `setPending(false)` 复绿。

## 7. 编辑页与编辑模式未实现（任务 8.1 / 8.3）

命令：

```powershell
npm --prefix frontend run test:unit -- "app/posts/[id]/edit/page.test.tsx" components/posts/post-form.test.tsx
```

输出（截取）：

```text
FAIL  app/posts/[id]/edit/page.test.tsx [ app/posts/[id]/edit/page.test.tsx ]
Error: Failed to resolve import "./page" from "app/posts/[id]/edit/page.test.tsx". Does the file exist?

FAIL  components/posts/post-form.test.tsx > PostForm 编辑模式 > 预填现有内容，保存时只提交改动项并走 PATCH
FAIL  components/posts/post-form.test.tsx > PostForm 编辑模式 > 清空封面与标签后提交 null 与空数组
TestingLibraryElementError: Unable to find an accessible element with the role "button" and name "移除标签 city-walk"
FAIL  components/posts/post-form.test.tsx > PostForm 编辑模式 > 草稿点「发布」时只提交状态变更
AssertionError: expected "vi.fn()" to be called with arguments: [ '42', { status: 'published' } ]
FAIL  components/posts/post-form.test.tsx > PostForm 编辑模式 > 已发布帖可撤回为草稿
TestingLibraryElementError: Unable to find an accessible element with the role "button" and name "撤回为草稿"
FAIL  components/posts/post-form.test.tsx > PostForm 编辑模式 > 没有改动时不发请求，并就地提示
TestingLibraryElementError: Unable to find an accessible element with the role "button" and name "保存草稿"
FAIL  components/posts/post-form.test.tsx > PostForm 编辑模式 > 保存成功后跳转到该帖详情页
TestingLibraryElementError: Unable to find an accessible element with the role "button" and name "保存草稿"

Test Files  2 failed (2)
     Tests  6 failed | 6 passed (12)
```

（创建模式的 6 个用例仍绿，说明失败只来自新增的编辑模式能力。）

实现编辑页与 `PostForm` 的 `postId` / `initial` 分支后：

```text
Test Files  2 passed (2)
     Tests  18 passed (18)
```

## 8. 首页站内入口未实现（任务 9.1）

命令：

```powershell
npm --prefix frontend run test:unit -- components/home/platform-nav.test.tsx
```

输出（截取）：

```text
FAIL  components/home/platform-nav.test.tsx > PlatformNav > 默认渲染四张入口卡片：一张站内攻略 + 三个外链平台
AssertionError: expected [ <a …>(3)</a>, …(2) ] to have a length of 4 but got 3
FAIL  components/home/platform-nav.test.tsx > PlatformNav > 站内入口同标签导航，无 target 与「在新标签页打开」文案
TestingLibraryElementError: Unable to find an accessible element with the role "link" and name "社区攻略"
FAIL  components/home/platform-nav.test.tsx > PlatformNav > 响应式栅格为单列 / 两列 / 四列，悬停有反馈
AssertionError: expected 'grid grid-cols-1 gap-4 md:grid-cols-3' to contain 'md:grid-cols-2'

Test Files  1 failed (1)
     Tests  3 failed | 5 passed (8)
```

实现类型区分与站内入口后：

```text
Test Files  1 passed (1)
     Tests  8 passed (8)
```

最终状态：`components/home` 与 `app/page.test.tsx` 共 13 文件 / 74 用例全绿；`tests/e2e/homepage-hero.spec.ts` 18 用例全绿。

## 9. 真实后端 E2E 暴露的三处缺陷（任务 11.1）

命令：

```powershell
npx playwright test --config playwright.real.config.ts tests/e2e/posts.real.spec.ts
```

### 9.1 种子账号写操作恒定 401（后端）

首次运行：`Expected pattern: /^\/posts\/\d+$/ Received string: "/posts/create"`，页面 alert 为「未登录或登录状态已失效」。

用同一 cookie 手写探针复现：`/api/auth/me` 返回 200，`POST /api/posts` 返回 401：

```text
LOGIN 200 {"code":0,"message":"ok","data":null}
COOKIES: auth_token path=/ httpOnly=True secure=False
CREATE STATUS 401
CREATE BODY {"code":40100,"message":"未登录或登录状态已失效","data":null}
ME 200 {"code":0,"message":"ok","data":{"id":"dev-seed-1","email":"demo@example.com",...}}
```

根因：`PostService.authorId()` 用 `Long.parseLong(sub)` 取作者（作者列按数据库约定是 BIGINT），而 `DevSeedAccount.SEED_ID` 是 `"dev-seed-1"`；注册用户的 id 是数字序列，只有种子账号违反了这个假设。

先写失败单测（`DevSeedAccountTest.seedIdIsDecimal`）：

```text
com.learn.app.auth.dev.DevSeedAccountTest.seedIdIsDecimal <<< FAILURE!
Expecting code not to raise a throwable but caught
  "java.lang.NumberFormatException: For input string: "dev-seed-1"

Tests run: 7, Failures: 1, Errors: 0, Skipped: 0
```

把 `SEED_ID` 改为与运行时同形的十进制「1000000000000000001」（远离注册序列，不撞号）后，`mvn -f backend/pom.xml test` 231 用例全绿。

### 9.2 详情页正文渲染抛错（前端）

修复 9.1 后，发布已能落在 `/posts/{id}`，但详情页显示「页面渲染出错」：

```text
useRef only works in Client Components. Add the "use client" directive at the top of the file to use it.
```

根因：`components/posts/markdown-content.tsx` 直接 import `@uiw/react-markdown-preview`，该库内部使用 hooks，而文件没有 `'use client'`，被当作服务端组件渲染。单测在 jsdom 下跑，覆盖不到这条边界；`next build` 也不会执行动态路由的渲染。

修复：给该文件加 `'use client'`（客户端组件仍随首屏 SSR，正文不依赖浏览器 API），并在注释里写明原因。

### 9.3 断言口径调整：删除后访问用页面内容判定

9.2 修复后仅剩最后一步失败：`Expected: 404 / Received: 200`。

Next 的流式响应在渲染 `notFound()` 时状态码仍为 200；而 `specs/posts-pages/spec.md`「详情页标识非法或不存在」约束的是「呈现『帖子不存在或已删除』页面并提供回列表入口」，不约束 HTTP 状态码。原断言超出规格，改为断言 not-found 页标题与「回到攻略列表」入口可见。

修复后：

```text
Running 1 test using 1 worker
  1 passed (5.0s)
```
