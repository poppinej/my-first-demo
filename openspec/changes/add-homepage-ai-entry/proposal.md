# Proposal

## Why

首页六个插槽已交付 HERO 与平台导航，但产品规划中的 AI 助手入口仍缺失：用户没有进入对话的统一入口，`/assistant` 路由也不存在。补齐该单元后，B1 首页单元全部落地，后续真实对话能力（独立 spec）才有稳定的挂载点。

推迟的代价：`/assistant` 缺失会阻塞后续对话能力的所有前端工作（路由、布局、消息结构都要重新约定），且首页导航闭环始终缺一角。

## What Changes

- 新增首页悬浮 AI 入口：固定在视口右下角，滚动任意位置可见，点击跳转 `/assistant`；入口仅在首页挂载，不改动 `HomeShell` 的六插槽结构。
- 新增 `/assistant` 独立路由对话页骨架：消息列表区（自适应高度、滚动到底部）+ 底部输入区（输入框 + 发送按钮）。
- 本地占位对话：发送后追加用户消息与固定占位应答两条，零网络请求；空白消息不发送，输入上限 500 字符；消息仅存于组件 state，刷新清空。
- 对话页页头新增「返回首页」链接，一键回到 `/`；后续从首页进入的子页面沿用该约定。
- 输入区由单行改为多行自适应：随内容增高（约 1–6 行），超过上限后内部滚动；`Enter` 发送、`Shift+Enter` 换行，输入法组合中不误发；仍保留 500 字符上限。
- 更新 `frontend/app/page.tsx`：在 `HomeShell` 之外并列渲染悬浮入口。
- 新增两组单元测试（入口 + 对话页），保留 RED 证据，门禁全绿。

### Out of Scope

- 真实 AI 对话、对话 API、流式输出与错误重试（后续独立 spec）。
- 对话历史持久化、多会话管理、登录态与配额。
- 入口在非首页页面的全局挂载；对话页的多语言、主题切换。
- 对话建议词、上下文记忆、消息 Markdown 渲染等增强特性。

## Capabilities

### New Capabilities

- `homepage-ai-entry`: 首页悬浮 AI 入口与 `/assistant` 本地占位对话页的行为契约（可见性、跳转、骨架布局、消息回显、输入校验、移动端适配）。

### Modified Capabilities

（无：`HomeShell` 六插槽与既有 HERO、平台导航行为均不变。）

## Impact

- 代码：新增 `frontend/components/home/ai-entry.tsx`、`frontend/app/assistant/page.tsx`、`frontend/components/ui/textarea.tsx` 及对应测试；修改 `frontend/app/page.tsx`。
- 依赖：无新增；复用 `Button`、`Card` 与 `lucide-react` 的 `Bot` / `Send` 图标；多行输入使用纯 Tailwind 实现的 shadcn 风格 `Textarea`。
- 后端与 API：无改动，零网络请求。
- 规格：新增 `openspec/specs/homepage-ai-entry/spec.md`（归档时同步）。
