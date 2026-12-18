# Homepage AI Assistant Entry — Spec 文档

> **一句话描述**：可从首页任意位置一键唤起的 AI 助手入口（悬浮按钮 + 独立前端对话页骨架）。
> **数据依赖**：无后端依赖（入口与对话页均为纯前端，占位应答；真实对话能力由后续独立 spec 交付）。
> **独立交付**：可独立开发、独立测试、独立交付（纯前端）。
> **技术约束**：React 19 + Next.js App Router（next 16）+ TypeScript strict + Tailwind CSS + shadcn/ui（Button、Textarea、Card、ScrollArea），mobile-first 响应式。

> **状态说明（2026-12-18）**：本文档记录的是首页 AI 助手入口与对话页的初始占位设计；其中「本地占位对话」「零网络请求」等约定已被 `add-assistant-chat` 变更的真实流式对话取代（入口、布局与输入交互仍沿用本文档）。当前行为以归档后的 `assistant-chat` 与 `homepage-ai-entry` 能力规格（`openspec/specs/assistant-chat/spec.md`、`openspec/specs/homepage-ai-entry/spec.md`）为准。

## 1. 模块边界

### 1.1 包含的功能

| 功能 | 说明 |
|---|---|
| 悬浮入口按钮 | 首页固定悬浮（fixed 定位），任意滚动位置可见可点 |
| 跳转独立对话页 | 点击入口跳转 `/assistant` 独立路由页面 |
| 返回首页入口 | 对话页页头提供「返回首页」链接（`/`），键盘可达 |
| 对话页骨架 | 消息列表区 + 输入框，纯前端本地状态 |
| 本地占位对话 | 发送消息追加至本地列表并立即收到占位应答，零网络请求 |

### 1.2 不包含的功能（Out of Scope）

- 真实 AI 对话能力、对话 API、流式输出（后续独立 spec）。
- 对话历史持久化、多会话管理。
- 入口在非首页页面的全局挂载（仅首页）。
- 对话建议词、上下文记忆等智能特性。

### 1.3 前置依赖与假设

- shadcn/ui 需引入 `Button`、`Textarea`、`Card`（可选 `ScrollArea`）；`Textarea` 由 ui-foundation 单元追加，用于多行消息输入。
- 占位应答文案为固定常量（如 `"（AI 回复能力即将上线）"`），不模拟任何真实语义。
- 消息仅存于组件本地 state，刷新即清空。

## 2. 核心场景

### 正常路径

#### Scenario 1: 悬浮入口可见

- **WHEN** 用户浏览首页任意滚动位置
- **THEN** 悬浮 AI 入口按钮固定可见（fixed 定位，不随内容滚动消失）
- **AND** 按钮带 AI 标识与可读标签（如 "AI Assistant"）

#### Scenario 2: 点击跳转

- **WHEN** 用户点击悬浮入口按钮
- **THEN** 路由跳转至 `/assistant` 独立对话页

#### Scenario 3: 对话页骨架渲染

- **WHEN** 用户进入 `/assistant`
- **THEN** 页面渲染消息列表区域与输入框
- **AND** 布局为「列表区自适应 + 输入区固定底部」结构（`h-dvh` + flex：列表区 `flex-1 overflow-y-auto`，输入区为贴底 `footer`）

#### Scenario 4: 发送消息并获得占位应答

- **WHEN** 用户输入 "hi" 并发送
- **THEN** 消息列表追加用户消息一条
- **AND** 立即追加本地占位应答一条（无任何网络请求）
- **AND** 输入框清空、列表滚动至最新消息
- **AND** 支持 `Enter` 发送、`Shift+Enter` 仅换行不发送、输入法组合期间 `Enter` 不发送

### 异常路径

#### Scenario 5: 空消息不发送

- **WHEN** 输入框为空或仅空白字符
- **AND** 用户触发发送
- **THEN** 不追加任何消息，不产生占位应答

#### Scenario 6: 超长输入

- **WHEN** 用户输入超过 500 字符
- **THEN** 输入框阻止继续输入（`maxLength=500`）
- **AND** 已输入内容可正常发送
- **AND** 输入框为多行控件，随内容自动增高（上限约 6 行，达到上限后内部滚动）

#### Scenario 7: 移动端键盘遮挡

- **WHEN** 移动端聚焦输入框唤起软键盘
- **THEN** 输入区保持可见（根节点使用 `h-dvh` 动态视口高度，适配视口变化）
- **AND** 已发送消息不被遮挡丢失

## 3. 数据结构

### 3.1 数据模型与 Props 定义

```typescript
/** 本地消息（仅存于组件 state，无持久化） */
export interface ChatMessage {
  /** 消息唯一标识（自增/随机），必填 */
  id: string;
  /** 角色：用户或助手 */
  role: 'user' | 'assistant';
  /** 消息内容，1–500 字符，必填 */
  content: string;
  /** 时间戳（ms），必填 */
  createdAt: number;
}

/** 悬浮入口按钮 Props */
export interface AiEntryProps {
  /** 追加到根节点的样式类，可选 */
  className?: string;
}

/** 对话页 Props（本地 state，无外部数据注入） */
export interface AssistantPageProps {
  /** 占位应答文案；缺省使用 PLACEHOLDER_REPLY 常量 */
  placeholderReply?: string;
}
```

### 3.2 约束表

| 字段 | 类型 | 必填 | 约束 | 默认值 |
|---|---|---|---|---|
| `id` | `string` | 是 | 唯一 | 生成时分配 |
| `role` | `'user' \| 'assistant'` | 是 | 枚举二值 | — |
| `content` | `string` | 是 | 1–500 字符（`maxLength=500`） | — |
| `createdAt` | `number` | 是 | Unix ms 时间戳 | 生成时分配 |
| `placeholderReply` | `string` | 否 | 1–100 字符 | `"（AI 回复能力即将上线）"` |

### 3.3 组件行为接口

```typescript
// 悬浮入口（frontend/components/home/ai-entry.tsx，挂在首页，客户端组件）
export default function AiEntry({ className }: AiEntryProps): JSX.Element

// 对话页（frontend/app/assistant/page.tsx，独立路由，客户端组件）
export default function AssistantPage(props: AssistantPageProps): JSX.Element
```

- 入口以 `next/link` 渲染为链接（`href="/assistant"`），等价于 `router.push('/assistant')`，并支持右键/中键在新标签打开。
- 对话页 state：`messages: ChatMessage[]`；发送行为：trim 为空则忽略（Scenario 5），否则追加用户消息 + 占位应答两条。
- 文件位置：`frontend/components/home/ai-entry.tsx`、`frontend/app/assistant/page.tsx`，测试 `ai-entry.test.tsx`、`frontend/app/assistant/page.test.tsx`。

## 4. 验收标准（ACCEPTANCE Checklist）

### 功能验收

- [ ] 悬浮入口按钮在首页任意滚动位置可见（Scenario 1）
- [ ] 点击入口跳转 `/assistant`（Scenario 2）
- [ ] 对话页渲染消息列表 + 输入框骨架（Scenario 3）
- [ ] 发送消息追加用户消息与占位应答，零网络请求（Scenario 4）

### 异常路径验收

- [ ] 空消息 / 纯空白消息不发送（Scenario 5）
- [ ] 输入限制 500 字符（Scenario 6）
- [ ] 移动端软键盘不遮挡输入区（Scenario 7）

### 响应式与可访问性

- [ ] mobile-first：移动端对话页全宽、入口按钮不遮挡主要内容
- [ ] 入口按钮与输入框带 `aria-label`，键盘可完成「唤起 → 输入 → 发送」全流程

### 技术约束验收

- [ ] UI 使用 shadcn/ui `Button` / `Textarea` / `Card`
- [ ] 样式全部使用 Tailwind 类，无自定义 CSS 文件
- [ ] TypeScript strict 下通过 `npm --prefix frontend run typecheck`

### TDD 纪律

- [ ] RED：先写 `ai-entry.test.tsx` 与 `frontend/app/assistant/page.test.tsx`，运行确认失败并保留失败证据
- [ ] GREEN：最小实现通过全部用例，全量套件 `npm --prefix frontend run test:unit` 无回归
- [ ] 门禁：`node .harness/gates/check.mjs` 退出码为 0
