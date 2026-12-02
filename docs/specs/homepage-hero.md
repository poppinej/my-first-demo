# Homepage Hero — Spec 文档

> **一句话描述**：品牌主视觉背景 + 标语 + 副标题 + 搜索框（仅作跳转入口）。
> **数据依赖**：静态（文案与图片为静态资源；搜索仅跳转，不请求任何 API）。
> **独立交付**：可独立开发、独立测试、独立交付（纯前端组件）。
> **技术约束**：React 19 + Next.js App Router（next 16）+ TypeScript strict + Tailwind CSS + shadcn/ui + next/image，mobile-first 响应式。

## 1. 模块边界

### 1.1 包含的功能

| 功能 | 说明 |
|---|---|
| 品牌 wordmark | 标语上方的品牌名「WanderChina」，小屏不折行 |
| 品牌主视觉背景区 | 使用 `next/image`（`fill` 模式）渲染背景图，作为首屏 LCP 优先加载（`priority`），叠加深色遮罩保证文字可读 |
| 品牌标语 | 首屏大字号标题，静态文案 |
| 副标题 | 标语下方一行说明文字，静态文案 |
| 搜索框 | 输入框 + 提交按钮，提交后跳转 `/search?q=<关键词>`，不请求搜索 API |
| 响应式布局 | mobile-first：移动端全宽单列，桌面端居中限宽 |

### 1.2 不包含的功能（Out of Scope）

- 搜索结果页本身（`/search` 页面由其他单元交付；未落地前提交跳转为 404，属已声明的交付边界，不是本单元缺陷）。
- 搜索联想词 / 热搜词推荐。
- 搜索 API（本单元零后端依赖）。
- 搜索历史记录与持久化。
- 页面布局骨架（由 `homepage-shell` 单元提供 hero 插槽；本单元可先行开发，最终挂入插槽）。
- 多语言 / 主题切换。

### 1.3 前置依赖与假设

- **shadcn/ui 尚未安装**：本单元实现前需先执行 `npx shadcn@latest init` 并引入 `Input`、`Button` 组件（新依赖理由：技术约束明确指定 shadcn/ui 作为表单组件基座）。
- 背景图放置于 `frontend/public/` 下作为静态资源。
- 组件为受控输入的客户端交互 + 可 SSR 的静态结构（文案与背景服务端可渲染）。

## 2. 核心场景

### 正常路径

#### Scenario 1: 首屏完整渲染

- **WHEN** 用户访问首页 `/`
- **AND** 页面加载完成
- **THEN** HERO 区显示背景图、品牌标语、副标题与搜索框
- **AND** 背景图经 `next/image` 优化加载（`priority` 生效，出现在 LCP 中）

#### Scenario 2: 提交搜索关键词

- **WHEN** 用户在搜索框输入 `Chengdu`
- **AND** 点击提交按钮（或按 Enter）
- **THEN** 路由跳转至 `/search?q=Chengdu`
- **AND** 关键词首尾空白在编码前被去除
- **AND** 关键词经过正确的 URL 编码

#### Scenario 3: 移动端响应式渲染

- **WHEN** 视口宽度 < 768px（含 640–767px 区间）
- **AND** HERO 区渲染完成
- **THEN** 搜索框与按钮全宽单列排布
- **AND** 标语、副标题、搜索框垂直堆叠且不被裁切

#### Scenario 4: 桌面端响应式渲染

- **WHEN** 视口宽度 >= 768px
- **THEN** HERO 内容水平居中，搜索框限宽（如 `max-w-md` 级别）
- **AND** 背景图覆盖整个 HERO 区不拉伸变形（`object-cover`）

### 异常路径

#### Scenario 5: 空关键词提交

- **WHEN** 搜索框为空（或仅含空白字符）
- **AND** 用户提交
- **THEN** 不发生路由跳转
- **AND** 输入框保持焦点，不显示报错弹层

#### Scenario 6: 关键词含特殊字符

- **WHEN** 用户输入含 `&`、`?`、`#`、中文等字符（如 `Chengdu & Xi'an`）
- **AND** 提交
- **THEN** 跳转 URL 对关键词做完整 URL 编码（`encodeURIComponent`）
- **AND** query 参数结构不被破坏

#### Scenario 7: 背景图加载失败

- **WHEN** 背景图资源加载失败（404 / 网络错误）
- **THEN** HERO 区渲染兜底深色背景（如品牌色渐变）
- **AND** 标语、副标题、搜索框仍完整可读、可交互

#### Scenario 8: 超长输入

- **WHEN** 用户输入超过 100 个字符
- **THEN** 输入框阻止继续输入（`maxLength=100`）
- **AND** 已输入内容正常参与提交跳转

## 3. 数据结构

### 3.1 组件 Props 定义

```typescript
/** HERO 区静态内容，默认值由 DEFAULT_HERO_CONTENT 提供 */
export interface HeroContent {
  /** 品牌标语，1–60 字符，必填 */
  slogan: string;
  /** 副标题，1–120 字符，必填 */
  subtitle: string;
  /** 背景图地址：/public 静态路径或合法 http(s) URL，必填 */
  imageUrl: string;
  /** 背景图替代文案，用于无障碍访问，必填 */
  imageAlt: string;
  /** 搜索框占位提示文案，1–40 字符，必填 */
  searchPlaceholder: string;
}

export interface HeroProps {
  /** 静态文案与图片；缺省时使用 DEFAULT_HERO_CONTENT */
  content?: HeroContent;
  /** 追加到根节点的样式类，可选 */
  className?: string;
}
```

### 3.2 约束表

| 字段 | 类型 | 必填 | 约束 | 默认值（`DEFAULT_HERO_CONTENT`） |
|---|---|---|---|---|
| `slogan` | `string` | 是 | 1–60 字符，非空 | `"Explore China the Local Way"`（示例，待品牌定稿替换） |
| `subtitle` | `string` | 是 | 1–120 字符，非空 | `"One home for the best of China travel"`（示例） |
| `imageUrl` | `string` | 是 | 合法静态路径或 http(s) URL | `"/hero-bg.jpg"`（需放入 `frontend/public/`） |
| `imageAlt` | `string` | 是 | 非空 | `"WanderChina 品牌主视觉背景"` |
| `searchPlaceholder` | `string` | 是 | 1–40 字符 | `"Search attractions, posts, cities…"` |
| `className` | `string` | 否 | 合法 Tailwind 类名串 | — |

### 3.3 组件行为接口

```typescript
// 组件签名（frontend/components/home/hero.tsx）
export default function Hero({ content = DEFAULT_HERO_CONTENT, className }: HeroProps): JSX.Element
```

- 内部状态：搜索关键词 `keyword: string`（本地受控 state，`onChange` 裁剪至 100 字符，同时保留 `maxLength=100`）。
- 提交行为：`trim()` 后为空则回焦输入框、不跳转、不显示报错弹层（Scenario 5）；否则 `router.push('/search?q=' + encodeURIComponent(trimmed))`。
- 键盘提交：输入框位于 `<form>` 内、提交按钮 `type="submit"`，按 Enter 触发隐式提交（Scenario 2）。
- 图片尺寸声明：`sizes="(min-width: 768px) 1152px, 100vw"`，与 `homepage-shell` 的 `max-w-6xl` 对齐。
- 文件位置：组件 `frontend/components/home/hero.tsx`，测试 `frontend/components/home/hero.test.tsx`。

## 4. 验收标准（ACCEPTANCE Checklist）

### 功能验收

- [ ] 首屏渲染品牌 wordmark、背景图、标语、副标题、搜索框（Scenario 1）
- [ ] 背景图使用 `next/image`、`priority` 生效，且 `sizes` 与 shell 限宽一致（桌面 1152px、移动 100vw）
- [ ] 点击按钮与按 Enter 均可提交并跳转 `/search?q=<URL 编码后的关键词>`（Scenario 2、6）
- [ ] 空关键词 / 纯空白关键词提交不发生跳转，输入框保持焦点且无报错弹层（Scenario 5）
- [ ] 超过 100 字符的输入被裁剪至 100 字符，裁剪后内容正常参与跳转（Scenario 8）

### 异常路径验收

- [ ] 背景图加载失败时渲染兜底深色背景，文案可读且仍能提交跳转（Scenario 7）
- [ ] 含特殊字符的关键词正确 URL 编码，不破坏 query 结构（Scenario 6）

### 响应式与可访问性

- [ ] mobile-first：移动端（<768px，含 640–767px）全宽单列、无裁切（Scenario 3）
- [ ] 桌面端（>=768px）内容居中、搜索框限宽、背景 `object-cover`（Scenario 4）
- [ ] 搜索框带 `aria-label`（或可见 label），提交按钮可通过键盘触发
- [ ] 背景图提供 `imageAlt` 替代文案

### 技术约束验收

- [ ] 表单控件使用 shadcn/ui `Input` + `Button`（实现前完成 shadcn 初始化）
- [ ] 样式全部使用 Tailwind 类，无自定义 CSS 文件
- [ ] TypeScript strict 下通过 `npm --prefix frontend run typecheck`

### TDD 纪律

- [ ] RED：先写 `frontend/components/home/hero.test.tsx`，运行确认失败并保留失败证据
- [ ] GREEN：最小实现通过全部用例，且全量套件 `npm --prefix frontend run test:unit` 无回归
- [ ] 门禁：`node .harness/gates/check.mjs` 退出码为 0
