# Homepage Top Attractions — Spec 文档

> **一句话描述**：热门景点 TOP8 网格卡片（名称、配图、评分、跳转），结构与热门帖子单元对称。
> **数据依赖**：需要 API（`GET /api/home/attractions`，支持 `limit` / `city` / `topic` 查询参数）。
> **独立交付**：可独立开发、独立测试、独立交付（后端端点 + 前端区块）。
> **技术约束**：React 19 + Next.js App Router（next 16）+ TypeScript strict + Tailwind CSS + shadcn/ui（Card）+ next/image，mobile-first；后端 JDK 17 + Spring Boot 3.4.4，统一响应体 `{code, message, data}`。

## 1. 模块边界

### 1.1 包含的功能

| 功能 | 说明 |
|---|---|
| 后端端点 `GET /api/home/attractions` | 按热度降序、前 `limit` 条（默认 8），支持 `city` / `topic` 过滤 |
| 前端景点网格区块 | 渲染名称、配图（next/image）、评分、跳转 |
| 空态 | 无数据时展示空态文案 |
| 数据不足优雅返回 | 不足 8 条时返回实际数量，`data` 非 null |
| 筛选联动 | 携带 URL 中的 `city` / `topic` 参数取数 |

### 1.2 不包含的功能（Out of Scope）

- 景点详情页。
- 景点库建设与数据治理（静态数据集查询为界）。
- 地图展示、位置服务。

### 1.3 前置依赖与假设

- 后端复用 `HomeController`，数据来源为静态数据集文件（无 DB，同运营卡片假设）。
- 前端 server component 直连后端（`BACKEND_URL`）。

## 2. 核心场景

### 正常路径

#### Scenario 1: 默认查询

- **WHEN** 客户端请求 `GET /api/home/attractions`（无参数）
- **THEN** 响应 `{code:0}`，`data` 为按热度降序的前 8 条
- **AND** 每条含 id、名称、配图、评分、跳转链接

#### Scenario 2: 前端渲染网格

- **WHEN** 接口返回 8 条景点
- **THEN** 首页景点区块渲染 8 张卡片（名称、配图、评分）
- **AND** 配图使用 `next/image` 优化加载

#### Scenario 3: 筛选参数过滤

- **WHEN** 首页 URL 为 `?city=beijing`
- **THEN** 前端请求为 `GET /api/home/attractions?city=beijing`
- **AND** 返回的景点均属于北京

### 异常路径

#### Scenario 4: 数据不足

- **WHEN** 数据集中仅有 3 条景点
- **THEN** 接口返回 3 条，`data` 为长度 3 的数组，不为 `null`
- **AND** 前端渲染 3 张卡片

#### Scenario 5: 非法参数

- **WHEN** 请求 `limit=999`
- **THEN** 响应 `{code:4xxxx}`，不返回部分数据

#### Scenario 6: 空数据空态

- **WHEN** 接口返回空数组（如某城市无景点）
- **THEN** 区块展示空态文案，不渲染卡片

#### Scenario 7: 卡片配图加载失败

- **WHEN** 某景点配图资源加载失败
- **THEN** 该卡片渲染图片兜底占位
- **AND** 名称与评分仍完整可读

#### Scenario 8: 后端不可用降级

- **WHEN** 后端不可用或响应异常
- **THEN** 区块展示空态（或错误占位），首页其余区块正常渲染，不白屏

## 3. 数据结构

### 3.1 后端 API 契约

```
GET /api/home/attractions?limit=8&city=&topic=
→ 200 { "code": 0, "message": "ok", "data": [ AttractionSummaryDTO, ... ] }
→ 4xx { "code": 4xxxx, "message": "...", "data": null }   // 参数非法
```

后端 DTO（`com.learn.app.controller` 返回结构）：

| 字段 | Java 类型 | 约束 |
|---|---|---|
| `id` | `String` | 唯一，必填 |
| `name` | `String` | 1–80 字符，必填 |
| `imageUrl` | `String` | 合法 http(s) 或静态路径，必填 |
| `rating` | `double` | 评分 0–5，保留 1 位小数 |
| `url` | `String` | 合法 http(s) 链接，必填 |
| `city` | `String` | 城市标识（kebab-case），过滤用 |
| `topic` | `String` | 主题标识（kebab-case），过滤用 |

参数约束：`limit` 默认 8，范围 1–50；`city` / `topic` 可选，kebab-case。

### 3.2 前端 Props 定义

```typescript
/** 接口下发的景点摘要 */
export interface AttractionSummary {
  id: string;        // 唯一标识
  name: string;      // 景点名称，1–80 字符
  imageUrl: string;   // 配图，http(s) 或静态路径
  rating: number;     // 评分 0–5，保留 1 位小数
  url: string;       // 跳转链接，http(s)
}

export interface TopAttractionsProps {
  /** 景点数据；缺省由 server component 按 searchParams 从后端获取 */
  attractions?: AttractionSummary[];
  /** 追加到根节点的样式类，可选 */
  className?: string;
}
```

### 3.3 组件行为接口

```typescript
// frontend/components/home/top-attractions.tsx（server component 取数，读 searchParams）
// frontend/components/home/top-attractions-view.tsx（纯展示，供测试直接注入 attractions）
export function TopAttractionsView({ attractions = [], className }: TopAttractionsProps): JSX.Element
```

- 空数组渲染空态文案；卡片整体为跳转链接。
- 请求参数透传：URL 中的 `city` / `topic` 拼入后端请求。

## 4. 验收标准（ACCEPTANCE Checklist）

### 后端验收

- [ ] 默认查询返回热度降序 TOP8（Scenario 1）
- [ ] 数据不足 8 条时返回实际数量且 `data` 非 null（Scenario 4）
- [ ] `limit` 越界返回 4xxxx 错误码（Scenario 5）
- [ ] `?city=` / `?topic=` 过滤正确（Scenario 3）
- [ ] 遵守统一响应体与 `api-convention` 规约，MockMvc 测试通过

### 前端验收

- [ ] 渲染 8 张景点卡片（名称、配图、评分）（Scenario 2）
- [ ] 空数据展示空态（Scenario 6）
- [ ] 配图加载失败渲染兜底占位（Scenario 7）
- [ ] 后端不可用时区块级降级，不白屏（Scenario 8）

### 响应式与可访问性

- [ ] mobile-first：移动端网格 2 列（或单列），桌面端 4 列
- [ ] 评分有可读文本（实际实现 `aria-label="评分 4.7（满分 5）"`），卡片键盘可达

### 技术约束验收

- [ ] 卡片使用 shadcn/ui `Card`；配图用 `next/image`
- [ ] 后端遵守 spotless（AOSP）格式；前端 TypeScript strict 通过 `typecheck`

### TDD 纪律

- [ ] RED：先写后端 `HomeControllerTest#attractions` 与前端 `top-attractions.test.tsx`，运行确认失败并保留失败证据
- [ ] GREEN：最小实现通过全部用例，两端全量套件无回归
- [ ] 门禁：`node .harness/gates/check.mjs` 退出码为 0
