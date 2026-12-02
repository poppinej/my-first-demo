# Homepage Shell — Spec 文档

> **一句话描述**：首页布局骨架，提供六个区块插槽、响应式栅格与空插槽骨架占位。
> **数据依赖**：静态（无 API）。
> **独立交付**：可独立开发、独立测试、独立交付（纯前端组件）。
> **技术约束**：React 19 + Next.js App Router（next 16）+ TypeScript strict + Tailwind CSS + shadcn/ui（Skeleton），mobile-first 响应式。

## 1. 模块边界

### 1.1 包含的功能

| 功能 | 说明 |
|---|---|
| 六个具名插槽 | hero、platform-nav、ops-cards、city-topic-filter、hot-posts、top-attractions，按固定顺序排布 |
| 响应式栅格 | mobile-first：移动端单列；桌面端内容区多列栅格、限宽居中 |
| 空插槽骨架占位 | 未传入内容的插槽渲染 shadcn `Skeleton` 占位，不塌陷 |
| AI 入口挂载点 | 悬浮 AI 入口由首页根级（`app/page.tsx`）渲染在骨架之外；骨架负责在内容底部预留 96px（`pb-24`）安全区，保证入口不遮挡最后一个区块的卡片与链接 |

### 1.2 不包含的功能（Out of Scope）

- 各区块自身的业务内容与取数逻辑（由其余单元分别交付）。
- SSR 数据聚合（各内容单元自行取数）。
- 顶部全站导航栏 / 页脚（属未来 `site-shell` 单元）。
- 区块顺序的配置化（顺序在本单元写死）。

### 1.3 前置依赖与假设

- shadcn/ui 需引入 `Skeleton` 组件（与 hero 单元的 `Input`/`Button` 一次性初始化）。
- 本单元先行交付时，各插槽均可为空，首页以骨架占位形态上线。

## 2. 核心场景

### 正常路径

#### Scenario 1: 完整插槽渲染

- **WHEN** 六个插槽均传入内容
- **THEN** 页面自上而下依序渲染 hero → platform-nav → ops-cards → city-topic-filter → hot-posts → top-attractions
- **AND** 各区块间有统一纵向间距（Tailwind space-y 约定）

#### Scenario 2: 桌面端栅格

- **WHEN** 视口宽度 >= 1024px
- **THEN** 内容区限宽居中（如 `max-w-6xl mx-auto`）
- **AND** 相邻小区块（platform-nav、ops-cards、hot-posts、top-attractions）按栅格多列排布
- **AND** 两列栅格自 `md` 断点（768px）起生效，因此 >= 1024px 时必然为多列（768–1023px 已提前进入两列）

#### Scenario 3: 移动端单列

- **WHEN** 视口宽度 < 768px
- **THEN** 全部区块单列纵排
- **AND** 无横向滚动条

### 异常路径

#### Scenario 4: 单个空插槽

- **WHEN** hot-posts 插槽未传入内容
- **AND** 其余插槽均有内容
- **THEN** hot-posts 位置渲染 Skeleton 骨架占位
- **AND** 其余区块正常渲染且顺序不变

#### Scenario 5: 多个空插槽

- **WHEN** hero 与 ops-cards 均未传入内容
- **THEN** 两个位置分别渲染骨架占位
- **AND** 已传入内容的区块不受影响

#### Scenario 6: 全部空插槽

- **WHEN** 所有插槽均为空（首页骨架单元先行上线时）
- **THEN** 页面渲染六个骨架占位区块，布局不塌陷、不空白

#### Scenario 7: 悬浮 AI 入口不遮挡底部内容

- **WHEN** 用户滚动到页面底部（任意视口宽度）
- **THEN** 最后一个区块的卡片与固定在右下角的 AI 入口无重叠
- **AND** 卡片跳转链接的点击区域完整可用

## 3. 数据结构

### 3.1 组件 Props 定义

```typescript
import type { ReactNode } from 'react';

export interface HomeShellProps {
  /** HERO 区插槽内容，可选，缺省渲染骨架占位 */
  hero?: ReactNode;
  /** 平台功能导航插槽内容，可选 */
  platformNav?: ReactNode;
  /** 运营卡片插槽内容，可选 */
  opsCards?: ReactNode;
  /** 城市/主题筛选器插槽内容，可选 */
  cityTopicFilter?: ReactNode;
  /** 热门帖子 TOP5 插槽内容，可选 */
  hotPosts?: ReactNode;
  /** 热门景点 TOP8 插槽内容，可选 */
  topAttractions?: ReactNode;
  /** 追加到根节点的样式类，可选 */
  className?: string;
}
```

### 3.2 约束表

| 字段 | 类型 | 必填 | 约束 |
|---|---|---|---|
| 六个插槽 | `ReactNode` | 否 | 任意可渲染内容；缺省时该位置渲染 `Skeleton` |
| `className` | `string` | 否 | 合法 Tailwind 类名串 |

### 3.3 组件行为接口

```typescript
// 组件签名（frontend/components/home/home-shell.tsx）
export default function HomeShell(props: HomeShellProps): JSX.Element
```

- 插槽顺序为组件内部固定常量，不随传入内容的多少改变。
- 空插槽判定：`slot === undefined || slot === null` 时渲染 `Skeleton`。
- 根节点底部固定预留 `pb-24`（96px）安全区，覆盖悬浮入口的 48px 尺寸与 24px 底部偏移（见 Scenario 7）。

## 4. 验收标准（ACCEPTANCE Checklist）

### 功能验收

- [ ] 六个插槽按固定顺序渲染（Scenario 1）
- [ ] 空插槽渲染 Skeleton 占位，布局不塌陷（Scenario 4、5、6）
- [ ] 全部插槽为空时首页骨架可正常上线（Scenario 6）

### 响应式与可访问性

- [ ] mobile-first：移动端（<768px）单列、无横向溢出（Scenario 3）
- [ ] 桌面端（>=1024px）限宽居中、多列栅格（Scenario 2）
- [ ] 底部预留 96px 安全区，悬浮 AI 入口不遮挡最后区块（Scenario 7）
- [ ] 各区块为语义化标签（`<section>` + 可读标题或 `aria-label`）

### 技术约束验收

- [ ] 骨架占位使用 shadcn/ui `Skeleton`
- [ ] 样式全部使用 Tailwind 类，无自定义 CSS 文件
- [ ] TypeScript strict 下通过 `npm --prefix frontend run typecheck`

### TDD 纪律

- [ ] RED：先写 `frontend/components/home/home-shell.test.tsx`，运行确认失败并保留失败证据
- [ ] GREEN：最小实现通过全部用例，全量套件 `npm --prefix frontend run test:unit` 无回归
- [ ] 门禁：`node .harness/gates/check.mjs` 退出码为 0
