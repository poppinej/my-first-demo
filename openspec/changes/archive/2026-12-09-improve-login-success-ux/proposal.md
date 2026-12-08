# Proposal

## Why

登录成功后有三个体验断点，用户实测确认：

1. 「登录成功」提示一旦出现就常驻首页，只有刷新或离开首页才消失。规格只要求「移除地址栏参数、刷新不再重复显示」，没有定义提示本身的存续时长，实现因此把它做成了永显。
2. 登录成功后按规格缺省回到首页，而首页进入帖子功能的入口只有中部的平台导航「社区攻略」，登录后没有直接可见的下一步，用户感到「登录完就断了」。
3. `/posts` 列表页只能在空态里看到「写第一篇」，有帖子时页头没有发布入口，用户只能手工输入 `/posts/create` 才能新增。

推迟的代价：这三个断点都在登录→浏览→发布的主动线上，每多一次「找不到入口」的停顿就多一次跳出，也会让帖子功能可用性的评估失真。

## What Changes

- 「登录成功」提示在出现后 3 秒自动消失；仍保留现有行为：读取到 `login=success` 后立即从地址栏移除该参数、保留其余查询参数、刷新页面不再重复显示。
- 首页账户区在已登录状态下新增指向 `/posts` 的「攻略」入口，与邮箱本地部分、「退出」按钮同排展示。
- `/posts` 列表页在页头常驻「写攻略」入口，指向 `/posts/create`；无论列表是否有内容、用户是否已登录都可见。未登录用户从该入口进入发布页时，仍按发布页门禁跳转登录并在登录后回到发布页。
- 登录成功后的缺省落点保持 `/` 不变（**不**改为 `/posts`），受保护页带来的 `next` 回跳逻辑不变。

## Out of Scope

- 不把登录成功缺省跳转改为 `/posts`，也不改 `resolveNextPath` 的白名单规则。
- 不给提示加手动关闭按钮；不做 hover/focus 暂停计时的交互。
- 不改首页平台导航现有的「社区攻略」入口，也不改 `/posts` 的返回首页与账户区结构。
- 不新增或修改帖子详情页、编辑页的入口与权限行为；不改发布页已有的登录门禁与回跳规则。
- 不改注册、验证、续期、退出等其他认证分支的提示与跳转行为。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `auth-pages`：修改「登录成功回到首页的一次性提示」，补充提示在出现后 3 秒自动消失的验收要求。
- `account-session`：修改「首页账户区按会话状态渲染」，已登录态的可见内容增加指向 `/posts` 的「攻略」入口。
- `posts-pages`：新增「列表页提供发布入口」，要求列表页头常驻指向 `/posts/create` 的入口。

## Impact

- 前端：`frontend/components/auth/login-notice.tsx`、`frontend/components/auth/account-bar.tsx`、`frontend/components/posts/post-list-view.tsx`、`frontend/app/page.tsx`（传入新属性）及各自测试。
- 规格：`openspec/specs/auth-pages/spec.md`、`openspec/specs/account-session/spec.md`、`openspec/specs/posts-pages/spec.md` 由本 change 的 delta 合并更新。
- 不改后端、不改接口契约、不新增依赖。
