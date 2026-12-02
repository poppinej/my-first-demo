# Design

## Context

见 `proposal.md`。当前 `frontend/components/home/` 已有 `home-shell.tsx`（六插槽骨架）、`hero.tsx`（客户端组件），`app/page.tsx` 为装配点；`components/ui/card.tsx` 提供 Card/CardHeader/CardTitle/CardDescription；`lucide-react` 已在依赖中，但**品牌图标（Youtube/Twitter）已被该版本移除**，仅剩通用图标。

规格来源：`docs/specs/homepage-platform-nav.md`，本设计只回答「怎么做」。

## Goals / Non-Goals

**Goals:**

- 平台导航为纯静态、可独立测试的服务端组件（无需 `'use client'`）。
- 三卡片整卡可点、新标签外链、安全属性齐全，键盘可达。
- 图标缺失可兜底；列表项数变化不报错。
- 移动端单列、≥768px 三列，符合 shell 半宽列的既有版式。

**Non-Goals:**

- 不做平台内容抓取/站内展示、在线状态检测、配置化管理（API 下发）。
- 不改 `HomeShell` 栅格（半宽列）与全局样式。
- 不引入图标/图片素材，不加新依赖。

## Decisions

### D1 数据与类型同目录静态化

`components/home/platforms.tsx` 导出 `PlatformEntry`（id/name/icon/url/description）与 `PLATFORMS`（3 项占位：YouTube / Reddit / X）。`icon` 为 `ReactNode`（可选），`url` 为 `https://` 绝对地址。

- 备选：远程配置/JSON 文件下发 —— 被 Out of Scope 排除，且增加运行时失败面。
- 备选：`icon` 用图片路径 —— 需生成/托管素材，且引入加载失败分支；内联 SVG 更轻。

### D2 图标用 lucide 通用图标

该版本 lucide 不提供品牌图标，采用语义近似：YouTube→`Play`、Reddit→`MessageSquare`、X→`AtSign`，统一 `size={24}` + `aria-hidden`（名称已由文字承担）。

- 备选：引入 `simple-icons` 或生成品牌 PNG —— 新增依赖/素材，收益仅是视觉拟真，否决。

### D3 兜底图标：`icon` 缺省渲染 `Globe`

内联 SVG 不存在网络加载失败，故把规格中的「图标加载失败」映射为「条目未提供图标」（规格已按此表述）。兜底图标同样 `aria-hidden`，不影响链接可读名。

### D4 整卡外链：`<a>` 包 `<Card>`

`Card` 是 `div` 且不支持 `asChild`，故由 `<a href target="_blank" rel="noopener noreferrer">` 包裹 `Card`。链接 `aria-label` 为「平台名（在新标签页打开）」，卡内名称/简介仍对读屏可见。悬停反馈用 `transition hover:ring-foreground/25`（Card 自带 `ring-1`）。

- 备选：卡内放 Button + `window.open` —— 右击、中键、无 JS 场景失效，无障碍差，否决。
- 备选：`<a>` 只包标题 —— 点击热区小，不满足「整卡可点」。

### D5 响应式：`grid-cols-1 md:grid-cols-3` + `Card size="sm"`

外层 `grid grid-cols-1 gap-4 md:grid-cols-3`，卡片 `size="sm"`，简介 `line-clamp-2` 控制高度。

- 备选：`sm:grid-cols-3` —— 在 <768px 时 shell 仍是单列全宽，三列过早挤；`md` 与规格「≥768px 三列」一致。

### D6 测试策略（Vitest + Testing Library）

组件纯静态、无路由跳转，无需 mock `next/navigation`。用例：

1. 默认渲染 3 张卡片（`role=link` 数量、名称、简介、`svg` 图标存在）；
2. 传入 2 项 / 4 项时按项数渲染；
3. 每张链接的 `href`、`target="_blank"`、`rel` 含 `noopener noreferrer`；
4. 链接可聚焦（`tabIndex === 0`）；
5. 某条目缺 `icon` 时渲染兜底图标（`[data-testid="platform-icon-fallback"]` 或 `svg` 存在）且链接仍可用；
6. 根节点含 `grid-cols-1`、`md:grid-cols-3`，卡片含 `hover:` 类。

## Risks / Trade-offs

- [shell 在 `md` 起把平台导航放入半宽列，768–900px 时三列卡片偏窄] → `size="sm"` + 简介 `line-clamp-2` 缓解；若目检仍拥挤，另立 change 调整 shell 栅格，不在本变更内改。
- [占位平台名单（YouTube/Reddit/X）与最终产品名单不一致] → 集中在 `PLATFORMS` 常量，替换只改一处；规格已声明名单待产品定稿。
- [整卡 `<a>` 内嵌 Card 导致读屏重复朗读名称与 aria-label] → `aria-label` 用「平台名（在新标签页打开）」，简介内容在链接内可见，实际朗读为标签覆盖，可接受。
- [兜底图标掩盖数据错误] → 仅兜底不缺省数据，缺图标属可接受降级，测试覆盖。

## Migration Plan

- 纯新增 + 装配点一行修改，无数据迁移；回滚只需把 `page.tsx` 的 `platformNav` 插槽去掉，即恢复骨架占位。
- 归档时把 delta 合并进 `openspec/specs/homepage-platform-nav/spec.md`。
