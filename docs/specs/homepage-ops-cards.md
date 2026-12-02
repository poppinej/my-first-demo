# Homepage Ops Cards — Spec 文档

> **一句话描述**：配置表驱动的运营卡片（1–3 张），支持标题/图片/跳转链接/上下架状态。
> **数据依赖**：需要 API（`GET /api/home/ops-cards`）。
> **独立交付**：可独立开发、独立测试、独立交付（后端端点 + 前端区块）。
> **技术约束**：React 19 + Next.js App Router（next 16）+ TypeScript strict + Tailwind CSS + shadcn/ui（Card）+ next/image，mobile-first；后端 JDK 17 + Spring Boot 3.4.4，统一响应体 `{code, message, data}`。

> **已记录假设**：后端以静态配置文件驱动（无 DB 依赖），便于先行交付；接入数据库时另立 spec 迁移，不影响本单元 API 契约。

## 1. 模块边界

### 1.1 包含的功能

| 功能 | 说明 |
|---|---|
| 后端端点 `GET /api/home/ops-cards` | 返回上架卡片，按配置排序，至多 3 条 |
| 前端卡片区块 | 渲染标题、图片（next/image）、跳转链接 |
| 空数据静默 | 无卡片时整个区块不渲染（不显示空态文案） |
| 筛选隔离 | 不随 `city` / `topic` 筛选参数联动（已锁定决策） |

### 1.2 不包含的功能（Out of Scope）

- 运营后台（卡片管理界面）。
- 配置数据写入数据库（本单元为静态配置文件）。
- 卡片轮播 / 动画等增强展示。
- 卡片曝光打点。

### 1.3 前置依赖与假设

- 后端新增 `HomeController`，遵守包根 `com.learn.app`、统一响应体与异常处理约定。
- 前端 server component 直连后端（`BACKEND_URL` 环境变量）。
- 配置文件位置：`backend/src/main/resources/ops-cards.json`。

## 2. 核心场景

### 正常路径

#### Scenario 1: 后端正常返回

- **WHEN** 配置文件存在 3 条上架卡片
- **AND** 客户端请求 `GET /api/home/ops-cards`
- **THEN** 响应 `{code:0}`，`data` 为 3 条卡片，顺序与配置 `sortOrder` 一致

#### Scenario 2: 数量裁剪

- **WHEN** 配置文件存在 5 条上架卡片
- **THEN** 接口只返回 `sortOrder` 最前的 3 条

#### Scenario 3: 前端渲染

- **WHEN** 接口返回 3 张卡片
- **THEN** 首页运营卡区块渲染 3 张卡，各含标题、图片与跳转链接
- **AND** 图片使用 `next/image` 优化加载

#### Scenario 4: 前端空数据

- **WHEN** 接口返回空数组
- **THEN** 运营卡区块整体不渲染
- **AND** 其余首页区块不受影响

### 异常路径

#### Scenario 5: 下架过滤

- **WHEN** 配置文件中 2 条上架 + 1 条下架（`status=hidden`）
- **THEN** `data` 仅含 2 条上架卡片

#### Scenario 6: 空配置

- **WHEN** 配置文件无任何上架卡片（或文件为空数组）
- **THEN** 响应 `{code:0}`，`data` 为 `[]`，不为 `null`

#### Scenario 7: 前端请求失败降级

- **WHEN** 后端不可用或响应异常
- **THEN** 运营卡区块整体不渲染
- **AND** 首页其余区块正常渲染（区块级降级，不白屏、不报错页面）

#### Scenario 8: 卡片图片加载失败

- **WHEN** 某卡片图片资源加载失败
- **THEN** 该卡片渲染图片兜底占位（色块或默认图）
- **AND** 标题与跳转链接仍可用

## 3. 数据结构

### 3.1 后端 API 契约

```
GET /api/home/ops-cards
→ 200 { "code": 0, "message": "ok", "data": [ OpsCardDTO, ... ] }   // 至多 3 条
```

后端 DTO（`com.learn.app.controller` 返回结构）：

| 字段 | Java 类型 | 约束 |
|---|---|---|
| `id` | `String` | 唯一，必填 |
| `title` | `String` | 1–60 字符，必填 |
| `imageUrl` | `String` | 合法 http(s) 或静态路径，必填 |
| `linkUrl` | `String` | 合法 http(s) URL，必填 |
| `status` | `String` | 枚举 `active` / `hidden`（仅后端内部使用，不下发） |
| `sortOrder` | `int` | 升序排序，仅后端内部使用 |

### 3.2 前端 Props 定义

```typescript
/** 接口下发的运营卡片 */
export interface OpsCard {
  id: string;        // 唯一标识
  title: string;     // 卡片标题，1–60 字符
  imageUrl: string;   // 卡片图，http(s) 或静态路径
  linkUrl: string;    // 跳转链接，http(s)
}

export interface OpsCardsProps {
  /** 卡片数据；缺省由 server component 从后端获取 */
  cards?: OpsCard[];
  /** 追加到根节点的样式类，可选 */
  className?: string;
}
```

### 3.3 组件行为接口

```typescript
// frontend/components/home/ops-cards.tsx（server component 取数）
// frontend/components/home/ops-cards-view.tsx（纯展示，供测试直接注入 cards）
export function OpsCardsView({ cards = [], className }: OpsCardsProps): JSX.Element | null
```

- `cards` 为空数组时返回 `null`（区块不渲染）。
- 请求 URL 不携带任何 `city` / `topic` 参数（筛选隔离）。

## 4. 验收标准（ACCEPTANCE Checklist）

### 后端验收

- [ ] `GET /api/home/ops-cards` 返回 `{code:0}` + 上架卡片，按 `sortOrder` 排序（Scenario 1）
- [ ] 5 条上架只返回前 3 条（Scenario 2）
- [ ] 下架卡片不出现在 `data`（Scenario 5）
- [ ] 空配置返回 `[]` 而非 `null`（Scenario 6）
- [ ] 遵守统一响应体与 `api-convention` 规约，MockMvc 测试通过

### 前端验收

- [ ] 返回卡片渲染标题、图片（next/image）、跳转链接（Scenario 3）
- [ ] 空数组时区块整体不渲染（Scenario 4）
- [ ] 后端失败时区块级降级，首页不白屏（Scenario 7）
- [ ] 图片加载失败渲染兜底占位（Scenario 8）
- [ ] 请求不携带 `city` / `topic` 参数（筛选隔离，负向断言）

### 响应式与可访问性

- [ ] mobile-first：移动端卡片单列，桌面端多列
- [ ] 卡片为可聚焦链接，键盘可达

### 技术约束验收

- [ ] 卡片使用 shadcn/ui `Card`；图片用 `next/image`
- [ ] 后端遵守包结构与 spotless（AOSP）格式检查
- [ ] 前端 TypeScript strict 通过 `typecheck`

### TDD 纪律

- [ ] RED：先写后端 `HomeControllerTest` 与前端 `ops-cards.test.tsx`，运行确认失败并保留失败证据
- [ ] GREEN：最小实现通过全部用例，两端全量套件无回归
- [ ] 门禁：`node .harness/gates/check.mjs` 退出码为 0
