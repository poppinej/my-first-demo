## Why

首页悬浮 AI 入口固定在视口右下角（48×48，`bottom-4/6 right-4/6`），而 `HomeShell` 根节点底部只有 `py-6`（24px）留白。实测在 1024×800、768×900、700×900 与 390×844 四档视口滚动到底部时，悬浮入口与「热门景点」最后一个卡片重叠 760–1290 px²，遮挡卡片跳转区域，违反 `docs/specs/homepage-shell.md` 1.1「AI 入口挂载点…仅保证不遮挡布局」的约定。

## What Changes

- `HomeShell` 根节点底部留白由 24px 提升为 96px（`pb-24`），为悬浮入口预留安全区，其余内边距不变。
- 新增测试锁定「根节点包含 `pb-24`」，并以浏览器 CDP 在五档视口复测遮挡面积为 0。
- 同步 `docs/specs/homepage-shell.md`：明确 AI 入口由首页根级渲染，骨架负责预留底部安全区。

## Impact

- Affected specs: `homepage-shell`
- Affected code: `frontend/components/home/home-shell.tsx`、`frontend/components/home/home-shell.test.tsx`
- 不影响其余区块与 assistant 页面（其使用独立的 `h-dvh` 布局）。
