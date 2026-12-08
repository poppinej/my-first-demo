# Tasks

## 1. 登录成功提示 3 秒后自动消失

- [x] 1.1 在 `frontend/components/auth/login-notice.test.tsx` 增加用例：提示出现后推进 3 秒假时钟（`vi.useFakeTimers()`）提示被移除；未命中参数时不启动计时器；卸载后推进时钟不抛错，验证：`npm --prefix frontend run test:unit -- components/auth/login-notice.test.tsx` 新增用例失败（RED）
- [x] 1.2 实现 `frontend/components/auth/login-notice.tsx`：用 `useState` 保存可见性，`useEffect` 中 `setTimeout(3000)` 置为不可见、卸载时 `clearTimeout`；`lib/one-time-query.ts` 保持不变，验证：同命令转绿（GREEN）

## 2. 首页账户区的攻略入口

- [x] 2.1 在 `frontend/components/auth/account-bar.test.tsx` 增加用例：已登录且 `showPostsLink` 为真时渲染指向 `/posts` 的「攻略」链接；已登录但未传该属性时不渲染；未登录时不渲染，验证：该文件新增用例失败（RED）
- [x] 2.2 实现 `frontend/components/auth/account-bar.tsx` 的 `showPostsLink?: boolean` 属性与链接（沿用 `text-primary` 样式并补 `focus-visible` 可见环），并在 `frontend/app/page.tsx` 传入 `showPostsLink`；`frontend/app/posts/layout.tsx` 不传，验证：同命令转绿（GREEN）

## 3. 列表页的发布入口

- [x] 3.1 在 `frontend/components/posts/post-list-view.test.tsx` 增加用例：列表有帖子时页头渲染指向 `/posts/create` 的「写攻略」入口；列表为空时页头入口与空态「写第一篇」同时存在，验证：该文件新增用例失败（RED）
- [x] 3.2 实现 `frontend/components/posts/post-list-view.tsx`：在页头标题行右侧加入「写攻略」链接（指向 `/posts/create`，带 `focus-visible` 环）；不按登录态条件渲染，验证：同命令转绿（GREEN）

## 4. 验收

- [x] 4.1 前端四件套全绿：`npm --prefix frontend run typecheck`、`run lint`、`run test:unit`、`run format:check`
  - 实测：typecheck 0、lint 0、`test:unit` **401 passed / 64 files**、format:check 0
  - 备注：首次全量跑时 `components/posts/markdown-editor.test.tsx` 出现一次并行负载下的偶发失败（`role="textbox" name="正文"` 未就绪），单独跑与紧接着的全量复跑均绿，本次未改该文件
- [x] 4.2 浏览器实测完整动线（后端 8081 + 前端 5173 已起）：登录 → 首页提示在 3 秒内消失且地址栏变为 `/` → 点账户区「攻略」进入 `/posts` → 点页头「写攻略」进入 `/posts/create` → 发布后进入新帖详情页；另用未登录窗口点「写攻略」，确认跳 `/login?next=%2Fposts%2Fcreate` 且登录后回到发布页。桌面 1400 与移动 390 各截一张到 `.tmp-verify/`
  - 实测（Browser 子代理）：登录后地址为 `/`、出现「登录成功」提示，4 秒后该提示已不在 DOM；点账户区「攻略」→ `/posts`；点页头「写攻略」→ `/posts/create`；提交后进入 `/posts/388720722127618048`
  - 实测（未登录）：清 cookie 后访问 `/posts` 点「写攻略」→ `http://localhost:5173/login?next=%2Fposts%2Fcreate`
  - 截图：`.tmp-verify/{ux-home-after-login-1400,ux-posts-1400,ux-create-1400}.png`；真视口（Playwright，脚本 `.tmp-verify/ux-viewport.mjs`）：`.tmp-verify/{ux-posts-390,ux-create-390,ux-home-loggedin-390}.png`——移动首页账户区可见「demo 攻略 退出」，列表页头「写攻略」在 390 宽下仍可见
- [x] 4.3 `node .harness/gates/check.mjs` 退出 0，且 `openspec validate --all --strict` 通过
  - 实测：门禁 **10/10 通过，EXIT=0**（后端 `Tests run: 234, Failures: 0`，前端 `Tests 401 passed / Test Files 64 passed`）；`openspec validate --all --strict` → `Totals: 27 passed, 0 failed`，`EXIT=0`
  - 首次失败原因非代码问题：手工验收起的 dev 后端进程占用 `backend/target/backend-0.0.1-SNAPSHOT.jar`，`mvn clean` 无法删除导致 typecheck 退出 1；停掉该进程后原样重跑即全绿

## Workflow follow-up

- 前端改动在 `frontend/` 子仓库提交并推送到 `main`，再回顶层提交子模块指针。
- 全部任务勾选、门禁通过后，用 `openspec archive improve-login-success-ux` 归档并更新 `openspec/specs/`。
