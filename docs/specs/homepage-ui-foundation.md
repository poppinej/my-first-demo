# Homepage UI Foundation — Spec 文档

> **一句话描述**：引入 shadcn/ui 作为 UI 基座：完成初始化配置，并安装首页各单元所需的全部基础组件（Button、Input、Card、Skeleton、Select、ScrollArea）。
> **数据依赖**：静态（纯前端基础设施，无 API）。
> **独立交付**：可独立开发、独立测试、独立交付；是其余 8 个首页单元的**公共前置单元**（不阻塞 shell/hero 以外单元的 RED 阶段，但阻塞全部单元的 GREEN 阶段）。
> **技术约束**：React 19 + Next.js App Router（next 16）+ TypeScript 6 strict + Tailwind CSS 4 + ESLint 9 + Prettier + Vitest，mobile-first；组件库 shadcn/ui。

## 1. 模块边界

### 1.1 包含的功能

| 功能 | 说明 |
|---|---|
| shadcn/ui 初始化 | 执行 `npx shadcn@latest init`，生成 `components.json`、`lib/utils.ts`（`cn` 工具），向 `app/globals.css` 注入设计变量（Tailwind 4 CSS 变量方案） |
| 安装 6 个基础组件 | `npx shadcn@latest add button input card skeleton select scroll-area`，产出至 `frontend/components/ui/`；ai-assistant-entry 单元追加第 7 个 `textarea`（多行消息输入） |
| 依赖引入 | 新增 `radix-ui`（Select/ScrollArea 底层）、`class-variance-authority`、`cn`（内置 clsx + tailwind-merge 语义）、`lucide-react`、`shadcn` 等运行时依赖；`tw-animate-css` 等样式依赖 |
| 路径别名确认 | 确认 `@/*` 别名与 shadcn 生成路径一致（`@/components/ui/*`、`@/lib/utils`） |
| 可用性冒烟测试 | 一个冒烟测试文件渲染全部已装组件，作为基座的 GREEN 验收 |

**新依赖理由（AGENTS 约定）**：用户技术约束明确指定 Tailwind CSS + shadcn/ui 作为 UI 组件基座；shadcn 组件源码落在仓库内可自由定制，避免黑盒三方库。

### 1.2 不包含的功能（Out of Scope）

- 任何首页区块组件本身（shell/hero 等 8 个单元各自交付）。
- 品牌主题定制本身（品牌色、字体、Logo）——已由 `adopt-wanderchina-brand` 单元交付：`globals.css` 的 `:root` 已注入 WanderChina oklch 色板（primary/ring 等）。
- 暗色模式（dark mode）。
- 本清单之外的 shadcn 组件（Dialog、Dropdown 等，用到时再 `add`）。
- 全站布局组件（Header/Footer，属未来 `site-shell` 单元）。

### 1.3 前置依赖与假设

- 执行目录为 `frontend/`（子仓库），改动提交在子仓库。
- shadcn CLI 检测到 Tailwind 4 时走 v4 生成路径（CSS 变量注入 `globals.css`，不生成旧的 `tailwind.config`）。
- 版本组合按项目既有约定：next 16 + React 19 + TS 6 + ESLint 9；安装后全量 `typecheck` / `lint` 必须通过，不通过则锁定兼容版本。

### 1.4 组件需求矩阵（谁用哪个组件）

| 组件 | 消费单元 |
|---|---|
| `Button` | hero（搜索提交）、ai-entry、assistant 页 |
| `Input` | hero（搜索框）、assistant 页（消息输入） |
| `Card` | platform-nav、ops-cards、top-attractions |
| `Skeleton` | shell（空插槽占位） |
| `Select` | city-topic-filter（城市/主题选择） |
| `ScrollArea` | assistant 页（消息列表滚动区，可选） |
| `Textarea` | assistant 页（多行消息输入，随内容自适应高度） |

## 2. 核心场景

### 正常路径

#### Scenario 1: 初始化成功

- **WHEN** 在 `frontend/` 执行 `npx shadcn@latest init`
- **THEN** 生成 `components.json` 与 `frontend/lib/utils.ts`
- **AND** `app/globals.css` 注入设计变量（`:root` 与 `.dark` 的 CSS 变量块）
- **AND** 不生成旧的 `tailwind.config.js`（Tailwind 4 路径）

#### Scenario 2: 组件安装成功

- **WHEN** 执行 `npx shadcn@latest add button input card skeleton select scroll-area`
- **THEN** `frontend/components/ui/` 下生成 6 个组件源文件
- **AND** `package.json` 新增 `radix-ui`、`class-variance-authority`、`cn`、`lucide-react`、`shadcn`、`tw-animate-css` 等依赖且 `npm install` 成功

#### Scenario 3: 组件可被业务单元使用

- **WHEN** 业务代码 `import { Button } from '@/components/ui/button'`
- **THEN** TypeScript strict 下类型解析正确
- **AND** 渲染默认变体无运行时错误（如 `<Button>Click</Button>` 输出可交互按钮）

#### Scenario 4: `cn` 工具合并类名

- **WHEN** 调用 `cn('px-2', isActive && 'px-4', 'text-sm')`
- **THEN** 输出合并后的类名串，且冲突类（`px-2` vs `px-4`）按 tailwind-merge 规则保留后者

#### Scenario 5: 全量门禁通过

- **WHEN** 执行 `npm --prefix frontend run typecheck`、`run lint`、`run test:unit`、`run build`
- **THEN** 四项全部通过
- **AND** `node .harness/gates/check.mjs` 退出码为 0
- **AND** 注：`run build` 不在门禁脚本内（门禁只含 typecheck/lint/test），需在提交前手动执行一次并记录结果

### 异常路径

#### Scenario 6: 组件未安装时的 RED 形态

- **WHEN** 冒烟测试 `import { Button } from '@/components/ui/button'` 而组件尚未安装
- **THEN** typecheck / 测试运行失败（模块不存在）
- **AND** 失败输出保留为该单元的 RED 证据

#### Scenario 7: 与 Tailwind 4 / TS 6 兼容性失败

- **WHEN** 安装后 `typecheck` 或 `lint` 报兼容性错误（如生成代码与 TS 6 strict 冲突）
- **THEN** 不修改生成的组件源码硬闯，先锁定 CLI / 依赖的兼容版本再重装
- **AND** 版本组合记录进本单元文档（供 ADR 引用）

#### Scenario 8: 格式化冲突

- **WHEN** 门禁 `format:check` 对生成组件文件报格式不符
- **THEN** 对生成文件执行一次 `prettier --write`（保持仓库统一格式约定）
- **AND** 不将 `components/ui/` 加入 `.prettierignore` 除非确认无法安全格式化

## 3. 数据结构

### 3.1 产物目录结构

```
frontend/
├── components.json              # shadcn 配置（init 生成）
├── app/globals.css              # 追加设计变量（CSS 变量块）
├── lib/
│   └── utils.ts                 # cn 工具（init 生成）
└── components/ui/
    ├── button.tsx
    ├── input.tsx
    ├── card.tsx
    ├── skeleton.tsx
    ├── select.tsx
    ├── scroll-area.tsx
    └── textarea.tsx            # ai-assistant-entry 单元追加
```

### 3.2 `components.json` 关键配置

| 字段 | 期望值 | 约束 |
|---|---|---|
| `style` | `"radix-nova"` | shadcn 4.x 预设名（对应早期 v3 的 `new-york` 样式） |
| `rsc` | `true` | App Router 环境标记 |
| `tsx` | `true` | TypeScript 项目 |
| `tailwind.css` | `"app/globals.css"` | Tailwind 4 入口 CSS |
| `tailwind.baseColor` | `"neutral"` 或 `"zinc"`（占位） | 待品牌定稿替换 |
| `tailwind.cssVariables` | `true` | 使用 CSS 变量主题 |
| `aliases.utils` | `"@/lib/utils"` | 与 tsconfig `@/*` 一致 |
| `aliases.components` | `"@/components"` | 同上 |
| `aliases.ui` | `"@/components/ui"` | 同上 |

### 3.3 工具接口

```typescript
// frontend/lib/utils.ts：薄封装，实际实现来自 `cn` 包（内置 clsx + tailwind-merge 语义）
export { cn } from 'cn';
```

- 依赖表中直接声明 `cn@^0.5.2`，不再单独安装 `clsx` / `tailwind-merge`；冲突类后者优先的语义由 `ui-foundation.test.tsx` 的 `cn` 用例锁定。
- `components/ui/*` 组件源码统一 `import { cn } from 'cn'`（非相对路径），业务代码统一 `import { cn } from '@/lib/utils'`。

### 3.4 组件导入契约（业务单元统一用法）

```typescript
// 所有首页单元按此路径导入，禁止相对路径导入
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ScrollArea } from '@/components/ui/scroll-area';
```

## 4. 验收标准（ACCEPTANCE Checklist）

### 基础设施验收

- [ ] `components.json` 生成且字段符合 3.2 表（Scenario 1）
- [ ] `lib/utils.ts` 存在且 `cn` 工具行为符合 Scenario 4
- [ ] `globals.css` 注入 CSS 设计变量，页面基础样式不被破坏（Scenario 1）
- [ ] 6 个基础组件与追加的 `textarea`（共 7 个）全部生成于 `frontend/components/ui/`（Scenario 2）
- [ ] 依赖新增记录在 `frontend/package.json`（Scenario 2）

### 可用性验收（冒烟测试）

- [ ] RED：先写 `frontend/components/ui/ui-foundation.test.tsx`（渲染 Button / Input / Card / Skeleton / Select / ScrollArea / Textarea 各一个最小用例），组件未装时运行失败并保留 RED 证据（Scenario 6）
- [ ] GREEN：组件安装后冒烟测试全绿（Scenario 3）
- [ ] 业务路径导入契约成立（`@/components/ui/*`，见 3.4）

### 兼容性验收

- [ ] `typecheck` / `lint` / `test:unit` / `build` 四项全过（Scenario 5）
- [ ] 若出现兼容性错误，按 Scenario 7 处理并记录版本组合，禁止改生成代码硬闯
- [ ] 生成文件通过 `format:check`（必要时一次 `prettier --write`，Scenario 8）

### TDD 纪律

- [ ] RED 证据保留（Scenario 6 的失败输出）
- [ ] GREEN 后全量套件 `npm --prefix frontend run test:unit` 无回归
- [ ] 门禁：`node .harness/gates/check.mjs` 退出码为 0
- [ ] 改动在 `frontend/` 子仓库提交并推送 `main`，顶层仅更新指针
