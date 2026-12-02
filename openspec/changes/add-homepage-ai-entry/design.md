# Design

## Context

见 `proposal.md` 的 Why。当前约束：首页由 `app/page.tsx` 装配 `HomeShell` 六插槽（HERO、平台导航已就绪），`/assistant` 路由不存在；测试栈为 Vitest + jsdom，`ui-foundation` 已提供 `Button`、`Input`、`Card`，图标来自 `lucide-react`（`Bot`、`Send` 均可用）。jsdom 未实现 `Element.prototype.scrollIntoView` 与软键盘。

## Goals / Non-Goals

**Goals**

- 入口与对话页均为纯前端、零后端依赖，可在 jsdom 中完整验证。
- 悬浮入口不侵入 `HomeShell` 的六插槽契约。
- 移动端「列表自适应 + 输入区贴底」结构在软键盘唤起时仍可输入、可看到已发送消息。

**Non-Goals**

- 真实对话、流式输出、持久化与多会话（后续独立 spec）。
- 对话页的全局导航（返回首页入口、站点 header）——留待真实对话 spec 一并设计。
- 虚拟滚动、消息 Markdown 渲染等性能/增强特性。

## Decisions

### D1 入口挂载在 `page.tsx`，不新增 Shell 插槽

入口是覆盖在内容之上的浮动控件，不是内容区块。装配为 `<> <HomeShell …/> <AiEntry /> </>`。

- 拒绝：新增 `HomeShell` 插槽——会污染首页布局契约，且插槽空态骨架对浮动按钮无意义。
- 拒绝：挂到 `app/layout.tsx`——spec 明确只在首页挂载，挂在 layout 会扩散到 `/health` 等路由。

### D2 入口用 `Link` + `Button asChild`，而非 `router.push`

```tsx
<Button asChild size="icon-lg" aria-label="AI 助手"
  className="fixed right-4 bottom-4 z-50 rounded-full shadow-lg md:right-6 md:bottom-6">
  <Link href="/assistant"><Bot aria-hidden /></Link>
</Button>
```

- 理由：语义上是导航，`<a>` 原生可聚焦、可右键新标签打开，测试无需 mock `next/navigation`；`Button` 已支持 `asChild`。
- 拒绝：`useRouter().push`——与 HERO 搜索一致但需要全局 mock，且丢失链接语义。

### D3 `/assistant` 为客户端页面，`h-dvh` 三段式布局

页面标记 `'use client'`（需要本地 state），结构：`header`（左侧「返回首页」链接 + 标题 + 副标题说明本地占位）→ 消息区 `flex-1 overflow-y-auto` → `footer` 输入表单。

- 用 `h-dvh` 而非 `h-screen`：移动端软键盘/地址栏变化时 dvh 跟随视口，输入区保持可见。
- 拒绝：Radix `ScrollArea`——其 Viewport 内部滚动容器不受 `endRef.scrollIntoView` 直接控制，测试与滚动逻辑更复杂；原生 `overflow-y-auto` 已满足需求。
- 消息区 `role="log" aria-live="polite" aria-label="对话消息"`，新增消息可被读屏播报。

### D4 消息模型与 id 生成

`ChatMessage { id, role: 'user' | 'assistant', content, createdAt }`；组件内 `useRef(0)` 计数器生成 `${role}-${n}`。

- 拒绝：`crypto.randomUUID()`——jsdom/旧浏览器兼容性不确定，且测试断言 id 无收益。
- `createdAt = Date.now()`，仅用于数据完整性，不在 UI 展示。

### D5 发送逻辑与占位应答

`PLACEHOLDER_REPLY = '（AI 回复能力即将上线）'` 作为模块常量导出；提交时先 `trim()`，为空直接 return；否则一次 `setMessages` 追加用户消息与占位应答，然后清空输入。零 `fetch`。

- 拒绝：`setTimeout` 模拟延迟——spec 要求“立即”，延迟会引入测试定时器复杂度。
- 未使用 `Card` 包裹消息气泡：用轻量 `div` + 左右对齐气泡即可；`Card` 留给后续真实消息卡片场景（避免为用而用）。

### D6 滚动到最新

`useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }) }, [messages.length])`，以可选调用守卫 jsdom 缺失实现；测试中 `vi.spyOn(Element.prototype, 'scrollIntoView')` 注入并断言调用次数随发送增长。

### D7 多行自适应输入

新建 `components/ui/textarea.tsx`（shadcn 风格：`data-slot="textarea"`、`min-h-8 w-full rounded-lg border …`、`resize-none`），替代单行 `Input`。

- 自适应：输入变化后执行 `el.style.height = 'auto'`，再设为 `Math.min(el.scrollHeight, MAX_INPUT_HEIGHT)px`；`MAX_INPUT_HEIGHT = 144`（约 6 行），超过上限由 `overflow-y-auto` 内部滚动。
- 发送：`Enter` 发送并阻止默认换行，`Shift+Enter` 换行；`event.nativeEvent.isComposing` 为真时不发送（中文候选词确认）。
- 发送后清空 draft，高度随复位 effect 回到单行。
- 拒绝：仅加宽单行 `Input`——长提示词仍需横向滚动，看不清全貌；拒绝固定 `rows={4}`——短消息浪费空间且不随内容变化。

### D8 测试策略（两组，均无网络）

- `components/home/ai-entry.test.tsx`：入口为 `link` 且可读名称为「AI 助手」；`href="/assistant"`；根节点含 `fixed`、`bottom-*`、`right-*`、`z-50`；含 1 个 `svg`。
- `app/assistant/page.test.tsx`：骨架渲染（标题、消息区、输入框、发送按钮、页头「返回首页」链接 `href="/"`）；输入 `hi` 发送 → 出现用户消息与占位应答各一条、输入清空、`scrollIntoView` 被调用；纯空白发送 → 消息数不变；`maxLength === 500` 且输入 500 字符可发送；消息区 `role="log"`；多行输入控件为 `textarea`，stub `scrollHeight` 后输入使 `style.height` 更新；`Enter` 发送、`Shift+Enter` 只换行不发送、`isComposing` 的 `Enter` 不发送。
- `app/page.tsx` 的装配通过 `ai-entry` 测试覆盖组件本身，装配行由 build/目检确认。

## Risks / Trade-offs

- [悬浮入口遮挡首页右下内容] → 放在 `right-4 bottom-4`（桌面 `right-6 bottom-6`），首页 `main` 有 `px-4 py-6` 内边距；目检确认，若仍遮挡由后续首页布局 change 处理。
- [jsdom 无 `scrollIntoView`] → 可选调用守卫 + 测试显式 spy，避免 TypeError 干扰用例。
- [`h-dvh` 在旧浏览器不支持] → 目标为现代移动端浏览器；如需兼容可补 `min-h-screen` 回退，本 change 不做。
- [占位应答被误认为真实能力] → 文案「即将上线」+ 页头副标题明确“本地占位、零网络请求”。
- [aria-live 重复播报整块消息] → 使用 `role="log"` 限定增量播报，目检键盘与读屏流程。
- [自适应高度依赖 `scrollHeight`，jsdom 无布局] → 测试 stub `scrollHeight` 验证高度写入与上限；真实浏览器的高度变化由目检确认。
- [中文输入法 Enter 误发送] → 发送判断 `isComposing`，并补组合状态用例防止回归。

## Migration Plan

无数据与接口迁移。合并后新增 `/assistant` 路由并更新首页装配；回滚 = 删除两个新组件文件与测试、还原 `app/page.tsx`，无残留状态。

## Open Questions

无。返回首页与多行输入已在本 change 决定；后续从首页进入的子页面沿用「页头返回首页」约定，不改变本 change 的规格与任务拆分。
