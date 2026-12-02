# Homepage City/Topic Filter — Spec 文档

> **一句话描述**：城市 / 主题双维度筛选器，切换后仅刷新热门帖子与热门景点两个区块。
> **数据依赖**：选项枚举为本地常量（静态）；联动效果依赖 hot-posts / top-attractions 两单元 API 的 `city` / `topic` 参数。
> **独立交付**：可独立开发、独立测试、独立交付（纯前端组件）；联动完整验收依赖两个内容单元就绪。
> **技术约束**：React 19 + Next.js App Router（next 16）+ TypeScript strict + Tailwind CSS + shadcn/ui（Select），mobile-first 响应式。

## 1. 模块边界

### 1.1 包含的功能

| 功能 | 说明 |
|---|---|
| 城市 / 主题两组筛选 UI | 选项来自本地常量 `CITIES` / `TOPICS`，全量渲染 |
| 参数写入 URL | 选中后 URL 查询参数更新为 `?city=` / `?topic=`，支持两参数并存 |
| 联动范围锁定 | 参数变化仅触发 hot-posts、top-attractions 带参重新取数 |
| 重置 | 一键清除两组筛选参数，恢复未筛选状态 |

### 1.2 不包含的功能（Out of Scope）

- 选项列表的 API 化下发（本地常量）。
- 运营卡片、AI 入口等其余区块的联动（已锁定决策：不联动）。
- 搜索页的筛选。
- 筛选结果的站内聚合页。

### 1.3 前置依赖与假设

- shadcn/ui 需引入 `Select` 组件。
- `CITIES` / `TOPICS` 常量为占位初始值（城市/主题清单待产品定稿），值使用 kebab-case 标识。
- 联动采用 Next.js App Router 的 `searchParams` 驱动模式：URL 变化 → server component 重新取数，无需客户端状态管理。

## 2. 核心场景

### 正常路径

#### Scenario 1: 选项渲染

- **WHEN** 筛选器渲染完成
- **THEN** 城市组与主题组分别渲染 `CITIES` / `TOPICS` 的全部选项
- **AND** 两组各有「全部」态（未选中任何具体项）

#### Scenario 2: 选择城市

- **WHEN** 用户选中城市「北京」
- **THEN** 页面 URL 更新为含 `?city=beijing`
- **AND** hot-posts 与 top-attractions 两个区块带 `city=beijing` 重新取数并刷新

#### Scenario 3: 选择主题

- **WHEN** 用户选中主题「美食」
- **THEN** URL 更新为含 `?topic=food`
- **AND** 两个联动区块带 `topic=food` 重新取数

#### Scenario 4: 双维度并存

- **WHEN** 已选中 `?city=beijing` 后再选主题「美食」
- **THEN** URL 更新为 `?city=beijing&topic=food`
- **AND** 两个联动区块带两参数重新取数

#### Scenario 5: 重置

- **WHEN** 当前 URL 为 `?city=beijing&topic=food` 时用户点击重置
- **THEN** 两组参数从 URL 中清除
- **AND** 各区块恢复默认（未筛选）取数

#### Scenario 6: 移动端交互

- **WHEN** 视口宽度 < 768px
- **THEN** 城市与主题筛选纵向堆叠、各自全宽
- **AND** 触控操作无遮挡

### 异常路径

#### Scenario 7: 运营卡片不联动

- **WHEN** URL 更新为 `?city=beijing`
- **THEN** ops-cards 的请求不含 `city` / `topic` 参数
- **AND** 运营卡片内容保持未筛选状态

#### Scenario 8: URL 中存在非法选项值

- **WHEN** 用户直接访问 `/?city=not-a-city`（值不在 `CITIES` 常量中）
- **THEN** 筛选器不选中任何城市（视为未筛选）
- **AND** 该非法值不拼入后端请求

## 3. 数据结构

### 3.1 常量与 Props 定义

```typescript
/** 筛选选项 */
export interface FilterOption {
  /** 选项值，kebab-case，写入 URL 查询参数，必填 */
  value: string;
  /** 展示标签，1–30 字符，必填 */
  label: string;
}

/** 城市选项常量（占位，待产品定稿） */
export const CITIES: FilterOption[] = [
  { value: 'beijing', label: '北京' },
  { value: 'shanghai', label: '上海' },
  { value: 'chengdu', label: '成都' },
  { value: 'xian', label: '西安' },
];

/** 主题选项常量（占位，待产品定稿） */
export const TOPICS: FilterOption[] = [
  { value: 'food', label: '美食' },
  { value: 'history', label: '历史' },
  { value: 'nature', label: '自然' },
  { value: 'city-walk', label: '城市漫步' },
];

/** Select 的「全部」哨兵值：Radix Select 不允许空字符串作为选项值 */
export const ALL_VALUE = 'all';

/** 判断 URL 参数值是否属于给定选项清单；未提供或不在清单内均视为非法 */
export function isKnownValue(value: string | undefined, options: FilterOption[]): value is string;

export interface CityTopicFilterProps {
  /** 城市选项；缺省使用 CITIES 常量 */
  cities?: FilterOption[];
  /** 主题选项；缺省使用 TOPICS 常量 */
  topics?: FilterOption[];
  /** 当前选中的城市（由 URL searchParams 派生），可选 */
  selectedCity?: string;
  /** 当前选中的主题（由 URL searchParams 派生），可选 */
  selectedTopic?: string;
  /** 追加到根节点的样式类，可选 */
  className?: string;
}
```

### 3.2 约束表

| 字段 | 类型 | 必填 | 约束 |
|---|---|---|---|
| `value` | `string` | 是 | kebab-case，唯一；仅存在于常量集合内的值才可选中/拼入请求 |
| `label` | `string` | 是 | 1–30 字符 |
| `selectedCity` / `selectedTopic` | `string` | 否 | 必须是常量集合内的合法 `value`，非法值按未筛选处理 |

### 3.3 组件行为接口

```typescript
// 组件签名（frontend/components/home/city-topic-filter.tsx，客户端组件）
export default function CityTopicFilter(props: CityTopicFilterProps): JSX.Element
```

- 选择动作：写 URL 查询参数（`router.push` 保留其余参数），触发 App Router 的 `searchParams` 变化与 server component 重取数。
- 重置动作：同时移除 `city` 与 `topic` 两个参数。
- 非法值处理：`filter-options.ts` 的 `isKnownValue` 在首页装配点（`app/page.tsx`）拦截，非法值不透传给两个联动区块。
- 文件位置：组件 `frontend/components/home/city-topic-filter.tsx`，常量同目录 `filter-options.ts`，测试 `city-topic-filter.test.tsx`。

## 4. 验收标准（ACCEPTANCE Checklist）

### 功能验收

- [ ] 城市与主题选项全量渲染，各含「全部」态（Scenario 1）
- [ ] 选城市后 URL 含 `?city=`（Scenario 2）
- [ ] 选主题后 URL 含 `?topic=`（Scenario 3）
- [ ] 双维度并存时 URL 为 `?city=X&topic=Y`（Scenario 4）
- [ ] 重置清除两组参数并恢复默认取数（Scenario 5）

### 联动范围验收（锁定决策）

- [ ] hot-posts 与 top-attractions 请求携带 `city` / `topic` 并刷新（Scenario 2、3、4）
- [ ] ops-cards 请求不含 `city` / `topic`，内容不变（Scenario 7，负向断言）

### 异常路径验收

- [ ] URL 含非法选项值时不选中、不拼入请求（Scenario 8）

### 响应式与可访问性

- [ ] mobile-first：移动端两组筛选纵向堆叠全宽、触控可用（Scenario 6）
- [ ] 筛选控件带 `aria-label`，键盘可操作

### 技术约束验收

- [ ] 筛选控件使用 shadcn/ui `Select`
- [ ] 样式全部使用 Tailwind 类，无自定义 CSS 文件
- [ ] TypeScript strict 下通过 `npm --prefix frontend run typecheck`

### TDD 纪律

- [ ] RED：先写 `frontend/components/home/city-topic-filter.test.tsx`，运行确认失败并保留失败证据
- [ ] GREEN：最小实现通过全部用例，全量套件 `npm --prefix frontend run test:unit` 无回归
- [ ] 门禁：`node .harness/gates/check.mjs` 退出码为 0
