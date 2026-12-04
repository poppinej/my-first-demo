# Homepage Hot Posts — Spec 文档

> **一句话描述**：近 7 日热门帖子 TOP5 列表（标题、来源、热度、跳转）。
> **数据依赖**：需要 API（`GET /api/home/hot-posts`，支持 `days` / `limit` / `city` / `topic` 查询参数）。
> **独立交付**：可独立开发、独立测试、独立交付（后端端点 + 前端区块）。
> **技术约束**：React 19 + Next.js App Router（next 16）+ TypeScript strict + Tailwind CSS + shadcn/ui（Card/List），mobile-first；后端 JDK 17 + Spring Boot 3.4.4，统一响应体 `{code, message, data}`。

## 1. 模块边界

### 1.1 包含的功能

| 功能 | 说明 |
|---|---|
| 后端端点 `GET /api/home/hot-posts` | 近 `days` 日（默认 7）、按热度降序、前 `limit` 条（默认 5），支持 `city` / `topic` 过滤 |
| 前端帖子列表区块 | 渲染标题、来源（平台标识）、热度值、跳转外链 |
| 空态 | 无数据时展示「暂无热门帖子」空态文案 |
| 筛选联动 | 携带 URL 中的 `city` / `topic` 参数取数（由筛选单元写入 URL） |

### 1.2 不包含的功能（Out of Scope）

- 帖子详情页与站内渲染。
- 帖子抓取 / 聚合管道（数据源供给方式另行交付，本单元以数据集查询为界）。
- 分页与无限流。
- 热度算法调优（热度取数据集中的既有字段）。

### 1.3 前置依赖与假设

- 后端新增 `HomeController#hotPosts`，数据来源为静态数据集文件（同运营卡片假设：无 DB，接入数据库时另立 spec）。
- 前端 server component 直连后端（`BACKEND_URL`）。
- 参数从首页 URL `searchParams` 透传到后端请求。

## 2. 核心场景

### 正常路径

#### Scenario 1: 默认查询

- **WHEN** 客户端请求 `GET /api/home/hot-posts`（无参数）
- **THEN** 响应 `{code:0}`，`data` 为近 7 日、按热度降序的前 5 条
- **AND** 每条含 id、标题、来源、热度值、跳转链接

#### Scenario 2: 前端渲染 TOP5

- **WHEN** 接口返回 5 条帖子
- **THEN** 首页热门帖区块渲染 5 行，各含标题、来源标识、热度值
- **AND** 点击跳转到帖子的原始外链（新标签页）

#### Scenario 3: 筛选参数过滤

- **WHEN** 首页 URL 为 `?city=chengdu`
- **THEN** 前端请求为 `GET /api/home/hot-posts?city=chengdu`
- **AND** 后端仅返回属于成都的帖子

### 异常路径

#### Scenario 4: 排除过期帖子

- **WHEN** 数据集中存在一条 8 天前的高热帖子
- **THEN** 该帖子不出现在默认查询结果中

#### Scenario 5: 非法参数

- **WHEN** 请求 `limit=999`
- **THEN** 响应 `{code:4xxxx}`，携带明确错误信息
- **AND** 不返回部分数据

#### Scenario 6: 空数据空态

- **WHEN** 接口返回空数组
- **THEN** 区块展示「暂无热门帖子」空态文案
- **AND** 不渲染列表骨架之外的任何条目

#### Scenario 7: 后端不可用降级

- **WHEN** 后端不可用或响应异常
- **THEN** 区块展示空态（或错误占位），首页其余区块正常渲染，不白屏

## 3. 数据结构

### 3.1 后端 API 契约

```
GET /api/home/hot-posts?days=7&limit=5&city=&topic=
→ 200 { "code": 0, "message": "ok", "data": [ PostSummaryDTO, ... ] }
→ 4xx { "code": 4xxxx, "message": "...", "data": null }   // 参数非法
```

后端 DTO（`com.learn.app.controller` 返回结构）：

| 字段 | Java 类型 | 约束 |
|---|---|---|
| `id` | `String` | 唯一，必填 |
| `title` | `String` | 1–200 字符，必填 |
| `source` | `String` | 枚举 `reddit` / `youtube`，必填 |
| `heatScore` | `int` | 热度值，> 0 |
| `url` | `String` | 合法 http(s) 外链，必填 |
| `publishedAt` | `Instant` | 发布时间，用于近 N 日过滤（不下发前端可） |
| `city` | `String` | 城市标识（kebab-case），过滤用 |
| `topic` | `String` | 主题标识（kebab-case），过滤用 |

参数约束：`days` 默认 7，范围 1–30；`limit` 默认 5，范围 1–50；`city` / `topic` 可选，kebab-case。

### 3.2 前端 Props 定义

```typescript
/** 接口下发的帖子摘要 */
export interface PostSummary {
  id: string;        // 唯一标识
  title: string;     // 帖子标题，1–200 字符
  source: 'reddit' | 'youtube'; // 来源平台
  heatScore: number; // 热度值，> 0
  url: string;       // 原帖外链，http(s)
}

export interface HotPostsProps {
  /** 帖子数据；缺省由 server component 按 searchParams 从后端获取 */
  posts?: PostSummary[];
  /** 追加到根节点的样式类，可选 */
  className?: string;
}
```

### 3.3 组件行为接口

```typescript
// frontend/components/home/hot-posts.tsx（server component 取数，读 searchParams 拼请求）
// frontend/components/home/hot-posts-view.tsx（纯展示，供测试直接注入 posts）
export function HotPostsView({ posts = [], className }: HotPostsProps): JSX.Element
```

- 空数组渲染空态文案；列表行整体为外链 `<a target="_blank" rel="noopener noreferrer">`。
- 请求参数透传：URL 中的 `city` / `topic` 拼入后端请求。

## 4. 验收标准（ACCEPTANCE Checklist）

### 后端验收

- [ ] 默认查询返回近 7 日、热度降序 TOP5（Scenario 1）
- [ ] 8 天前帖子被排除（Scenario 4）
- [ ] `limit` 越界返回 4xxxx 错误码（Scenario 5）
- [ ] `?city=` / `?topic=` 过滤正确（Scenario 3）
- [ ] 遵守统一响应体与 `api-convention` 规约，MockMvc 测试通过

### 前端验收

- [ ] 渲染 5 条帖子（标题、来源、热度、外链）（Scenario 2）
- [ ] 空数据展示「暂无热门帖子」空态（Scenario 6）
- [ ] 后端不可用时区块级降级，不白屏（Scenario 7）
- [ ] URL 携带 `city`/`topic` 时请求带参（Scenario 3，联动验收在筛选单元）

### 响应式与可访问性

- [ ] mobile-first：移动端列表单列、标题换行不溢出
- [ ] 列表行键盘可达，热度值有可读文本（非纯图形）

### 技术约束验收

- [ ] 列表样式使用 Tailwind + shadcn/ui 基础组件
- [ ] 后端遵守 spotless（AOSP）格式；前端 TypeScript strict 通过 `typecheck`

### TDD 纪律

- [ ] RED：先写后端 `HomeControllerTest#hotPosts` 与前端 `hot-posts.test.tsx`，运行确认失败并保留失败证据
- [ ] GREEN：最小实现通过全部用例，两端全量套件无回归
- [ ] 门禁：`node .harness/gates/check.mjs` 退出码为 0
