# Design

## Context

见 `proposal.md - Why`。当前实现的两个约束点：

- `frontend/lib/one-time-query.ts` 的 `useOneTimeQueryFlag` 只在挂载时计算一次可见性，随后用 `router.replace` 移除地址栏参数，返回值不再变化。它被 `login-notice.tsx`（`login=success`）与 `verified-notice.tsx`（`verified=1`）共用。
- `frontend/components/auth/account-bar.tsx` 已登录态只有「邮箱本地部分 + 退出」，该组件同时挂在首页（`nextPath="/"`）与 `/posts` 布局（`nextPath="/posts"`）。
- `frontend/components/posts/post-list-view.tsx` 页头只有标题与总数，发布入口只存在于空态（「写第一篇」）；列表非空时无法从页面进入 `/posts/create`。

需求见 `specs/auth-pages/spec.md`、`specs/account-session/spec.md` 与 `specs/posts-pages/spec.md`（本 change 的 delta）。

## Goals / Non-Goals

- 目标：登录成功提示出现后 3 秒自动消失，且不改变「移除地址栏参数、刷新不重复显示」的既有行为。
- 目标：首页已登录账户区提供常驻的 `/posts` 入口。
- 目标：打通「登录 → 首页点进攻略列表 → 列表点进发布页」的点击动线，不依赖手输 URL。
- 非目标：不改登录成功后的缺省落点；不改 `verified=1` 提示的存续时长；不改 `/posts` 的返回首页与账户区结构；不改详情页与编辑页行为。

## Decisions

### 1. 计时器放在 `LoginNotice`，不改通用 hook

`useOneTimeQueryFlag` 与 `verified-notice.tsx` 共用，在 hook 里加自动隐藏会把「验证成功」提示一并改成 3 秒消失，属于本 change 范围外的验收标准变更。

- 选择：`LoginNotice` 用 `useState` 保存可见性，`useEffect` 里 `setTimeout` 3 秒后置为不可见，卸载时 `clearTimeout`。`useOneTimeQueryFlag` 原样保留。
- 否决：改 hook 增加 `autoHideMs` 参数——参数默认值一旦给出，`verified` 提示的时长就变成隐式约定，后续改一处会牵连另一处。

### 2. 用状态切换而非 CSS 动画做消失

`setTimeout` + 状态置 false 的消失时机可由 fake timers 精确断言；CSS `animation` 依赖样式与 `onAnimationEnd` 事件，测试里要么等待真实时钟、要么无法验证。

- 选择：组件卸载/状态切换驱动 DOM 移除。
- 代价：没有淡出过渡。可接受——规格只要求「移除」，加过渡会让「3 秒」的边界不可精确断言。若以后要过渡，应同时补一条可断言的行为（例如 `aria-hidden` 时机），再单独提 change。

### 3. 首页攻略入口由显式属性控制，不按 `nextPath` 推断

`AccountBar` 也用于 `/posts` 及其子页，那里本身就是攻略列表，不需要同指向的入口。

- 选择：`AccountBar` 新增可选属性 `showPostsLink?: boolean`（默认 `false`），仅 `frontend/app/page.tsx` 传 `true`。
- 否决：用 `nextPath === '/'` 判断——把展示逻辑绑到「登录回跳路径」上，后续任何改回跳的目标都会悄悄改掉导航，语义错配。
- 入口沿用账户区现有链接样式（`text-primary` + `hover:underline`），文案「攻略」，指向 `/posts`；必须带可见的 `focus-visible` 环（现有登录链接若只有浏览器默认环，本次一并补齐该类名，因为新入口要满足样式约定的可访问性红线）。

### 4. 提示的初始可见性仍由查询参数决定

`LoginNotice` 首帧可见性依旧只看 `useOneTimeQueryFlag` 的返回值（挂载时的 `login=success`），3 秒计时只负责关闭。刷新后参数已被 replace 移除，因此刷新不会重新计时或重新出现，与现有 Scenario 一致。

### 5. 发布入口放在列表页头，用户是否登录不影响是否显示

首页 → `/posts` 已有两条点击路径：未登录时的平台导航「社区攻略」与登录后的账户区「攻略」，不需要再加第三条。缺的是 `/posts` → `/posts/create`。

- 选择：在 `post-list-view.tsx` 页头的标题行右侧加「写攻略」链接（主按钮样式，指向 `/posts/create`），与标题同处一个 `justify-between` 容器。
- 选择：入口不判断登录态——列表页已是公开页，未登录点击后由 `/posts/create` 既有的服务端门禁跳 `/login?next=%2Fposts%2Fcreate`，避免为列表页额外读一次会话。
- 保留空态原有的「写第一篇」：两者文案与语境不同，且删它会同时改变 `posts-pages` 的既有验收标准，超出本 change 范围。
- 否决：把入口做成客户端组件按会话条件渲染——多一个 `'use client'` 边界与一次 `/api/auth/me` 依赖，而门禁已经在发布页兜底。

## Risks / Trade-offs

- [提示 3 秒可能读不完] → 文案只有「登录成功」四个字，且 `role="status"` 会由读屏播报；不额外做 hover 暂停。
- [自动消失后用户想再确认一次] → 地址栏参数已被移除，历史记录里也不存在该条，回退不会重现；这是既有「一次性」语义的延续。
- [页面上同时存在 `verified` 与 `login` 提示时行为不一致] → 两个提示出现在不同页面（`/login` 与 `/`），不共存；`verified` 提示时长另案处理。
- [列表为空时出现两个发布入口] → 页头「写攻略」与空态「写第一篇」共存，文案与语境不同；若产品要求单一 CTA，需另开 change 改 `posts-pages` 空态要求。
- [测试引入假时钟可能与既有 `login-notice.test.tsx` 的真实等待冲突] → 新用例统一 `vi.useFakeTimers()` 并在 `afterEach` 恢复；旧用例不动。

## Migration Plan

- 纯前端行为变更，无数据迁移、无接口变更、无缓存失效需求。
- 回滚：还原 `login-notice.tsx` 与 `account-bar.tsx`（及 `app/page.tsx` 的传参）即可，规格随 change 归档保持一致。

## Open Questions

无。
