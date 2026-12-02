# Homepage Platform Nav — Spec 文档

> **一句话描述**：三大平台入口卡片组成的功能导航栏。
> **数据依赖**：静态（平台名称、图标、外链均为本地常量）。
> **独立交付**：可独立开发、独立测试、独立交付（纯前端组件）。
> **技术约束**：React 19 + Next.js App Router（next 16）+ TypeScript strict + Tailwind CSS + shadcn/ui（Card、Button），mobile-first 响应式。

## 1. 模块边界

### 1.1 包含的功能

| 功能 | 说明 |
|---|---|
| 三张平台入口卡片 | 名称 + 图标 + 简介一行；数据来自本地常量 `PLATFORMS` |
| 外链新开跳转 | 点击卡片以新标签页打开对应平台（`target="_blank"` + `rel="noopener noreferrer"`） |
| 响应式排布 | mobile-first：移动端单列（或紧凑双列），桌面端三列等宽 |

### 1.2 不包含的功能（Out of Scope）

- 平台页面内容的抓取与站内展示。
- 卡片列表的配置化管理（API 化），写死在本地常量。
- 平台状态检测（在线/离线）。

### 1.3 前置依赖与假设

- shadcn/ui 需引入 `Card`（可选 `Button`）组件。
- `PLATFORMS` 常量中三个平台为占位定义（如 YouTube / Reddit / X），最终平台名单待产品定稿；图标为 lucide 内联 SVG——当前 lucide 版本已移除品牌图标，使用语义近似（YouTube→Play、Reddit→MessageSquare、X→AtSign），兜底图标为 Globe。

## 2. 核心场景

### 正常路径

#### Scenario 1: 三卡片渲染

- **WHEN** 导航栏渲染完成
- **THEN** 出现恰好三张平台入口卡片
- **AND** 每张卡片含平台名称、图标与简介

#### Scenario 2: 点击外链

- **WHEN** 用户点击任一平台卡片
- **THEN** 在新标签页打开该平台的正确 URL
- **AND** 链接带 `rel="noopener noreferrer"` 安全属性

#### Scenario 3: 移动端排布

- **WHEN** 视口宽度 < 768px
- **THEN** 三张卡片纵向单列排布（或紧凑布局不出现横向滚动）
- **AND** 卡片内文字完整可读

#### Scenario 4: 桌面端排布

- **WHEN** 视口宽度 >= 768px
- **THEN** 三张卡片等宽三列排布
- **AND** 悬停有视觉反馈（Tailwind hover 态）

### 异常路径

#### Scenario 5: 常量被改成非 3 项

- **WHEN** `platforms` prop 传入 2 项或 4 项（常量被误改/自定义传入）
- **THEN** 组件按实际传入项数渲染，不做数量校验报错
- **AND** 默认 `PLATFORMS` 常量保持 3 项为验收基线

#### Scenario 6: 图标缺失

- **WHEN** 某平台条目未提供图标
- **THEN** 卡片渲染兜底占位图标（Globe）
- **AND** 名称、简介、外链仍正常可点击

## 3. 数据结构

### 3.1 组件 Props 定义

```typescript
import type { ReactNode } from 'react';

/** 单个平台入口定义 */
export interface PlatformEntry {
  /** 平台唯一标识，kebab-case，必填 */
  id: string;
  /** 平台展示名，1–30 字符，必填 */
  name: string;
  /** 平台图标（内联 SVG 节点），可选；缺省时组件渲染兜底图标 */
  icon?: ReactNode;
  /** 平台外链，必须是合法 https:// URL，必填 */
  url: string;
  /** 一句话简介，0–60 字符，可选 */
  description?: string;
}

export interface PlatformNavProps {
  /** 平台列表；缺省使用本地常量 PLATFORMS（3 项） */
  platforms?: PlatformEntry[];
  /** 追加到根节点的样式类，可选 */
  className?: string;
}
```

### 3.2 约束表

| 字段 | 类型 | 必填 | 约束 | 默认（`PLATFORMS`） |
|---|---|---|---|---|
| `id` | `string` | 是 | kebab-case 唯一 | `"youtube"` / `"reddit"` / `"x"`（占位） |
| `name` | `string` | 是 | 1–30 字符 | `"YouTube"` / `"Reddit"` / `"X"`（占位） |
| `icon` | `ReactNode` | 否 | 内联 SVG；缺省渲染兜底图标 | 本地 lucide 通用图标 |
| `url` | `string` | 是 | 合法 `https://` URL | 平台官方地址 |
| `description` | `string` | 否 | 0–60 字符 | 各平台一句话简介（占位） |

### 3.3 组件行为接口

```typescript
// 组件签名（frontend/components/home/platform-nav.tsx）
export default function PlatformNav({ platforms = PLATFORMS, className }: PlatformNavProps): JSX.Element
```

- 每张卡片整体为 `<a target="_blank" rel="noopener noreferrer">`，无内部路由跳转。
- 文件位置：组件 `frontend/components/home/platform-nav.tsx`，常量同目录 `platforms.tsx`（含 JSX 图标，故为 `.tsx`），测试 `platform-nav.test.tsx`。

## 4. 验收标准（ACCEPTANCE Checklist）

### 功能验收

- [ ] 默认渲染恰好三张平台入口卡片（名称 + 图标 + 简介）（Scenario 1）
- [ ] 点击卡片新标签页打开正确 URL，且带 `rel="noopener noreferrer"`（Scenario 2）
- [ ] 图标缺失渲染兜底占位，链接仍可用（Scenario 6）

### 响应式与可访问性

- [ ] mobile-first：移动端单列/紧凑排布、无横向溢出（Scenario 3）
- [ ] 桌面端三列等宽 + hover 反馈（Scenario 4）
- [ ] 卡片为可聚焦链接，键盘 Tab 可达、Enter 可触发

### 技术约束验收

- [ ] 卡片使用 shadcn/ui `Card` 组件
- [ ] 样式全部使用 Tailwind 类，无自定义 CSS 文件
- [ ] TypeScript strict 下通过 `npm --prefix frontend run typecheck`

### TDD 纪律

- [ ] RED：先写 `frontend/components/home/platform-nav.test.tsx`，运行确认失败并保留失败证据
- [ ] GREEN：最小实现通过全部用例，全量套件 `npm --prefix frontend run test:unit` 无回归
- [ ] 门禁：`node .harness/gates/check.mjs` 退出码为 0
