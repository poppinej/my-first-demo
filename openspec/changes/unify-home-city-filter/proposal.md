# Proposal

## Why

首页城市筛选的下拉选项仍来自 `components/home/filter-options.ts` 的 4 城内置常量（缺杭州），与列表页已采用的 `GET /api/cities` 真源不一致：数据库新增城市后首页看不到，且 URL 携带真源内城市（如 `?city=hangzhou`）时会被首页当作非法值静默丢弃。两处清单靠人工同步，漂移只会累积；越晚收敛，首页与列表页的筛选口径差异越难解释。

## What Changes

- 首页 `app/page.tsx` 改为服务端调用 `getCityOptions()`（`GET /api/cities`）取城市真源，并在 `Promise` 内与既有会话读取并行；城市选项随页面传给筛选器。
- 城市参数的合法性校验基准从内置常量改为「服务端下发的城市真源」：真源内的城市（含杭州）原样透传给热门帖子与热门景点；真源不可用时城市维度整体降级。
- 城市真源不可用时：筛选器隐藏城市维度（仅保留主题与重置），URL 中的 `city` 一律不透传给联动区块——即使格式合法。该降级口径与列表页 `AttractionFilters` 的 `cities: CityOption[] | null` 先例一致。
- `components/home/city-topic-filter.tsx` 的 `cities` 属性由「可选、缺省内置清单」改为「必填、`null` 表示隐藏城市维度」；`topics` 保持可选、缺省内置主题清单。
- 删除 `components/home/filter-options.ts` 的 `CITIES` 常量；`TOPICS`、`ALL_VALUE`、`isKnownValue` 保留。
- 同步更新 `app/page.test.tsx`、`city-topic-filter.test.tsx`、`filter-options.test.ts`，新增「真源新增城市可用」与「真源失败降级」用例。
- **Out of Scope**：
  - 主题选项不切真源（后端无主题端点，`TOPICS` 继续作为固定枚举）。
  - 列表页 `/attractions` 与后端 `GET /api/cities` 均不改动，接口契约快照不变。
  - 不引入前端缓存 / ISR / 静态化策略调整，首页保持现有动态渲染方式。
  - 不做 `featured_rank` 排名字段与首页城市路由页。

## Capabilities

### New Capabilities

（无）

### Modified Capabilities

- `homepage-city-topic-filter`: 「选项来源与全量渲染」requirement 变更——城市组选项来源从内置清单改为服务端城市真源，新增真源不可用时隐藏城市维度且 `city` 不透传的降级语义；其余 requirement 不变。

## Impact

- `frontend/app/page.tsx`：取数与校验逻辑改造。
- `frontend/components/home/city-topic-filter.tsx`：props 契约变更（`cities` 必填、可 `null`）。
- `frontend/components/home/filter-options.ts`：删除 `CITIES`。
- 测试：`frontend/app/page.test.tsx`、`frontend/components/home/city-topic-filter.test.tsx`、`frontend/components/home/filter-options.test.ts`。
- 不涉及 backend、`docs/api/openapi.json`、`lib/api-schema.d.ts`（`CitiesResponse` 形状已被列表页消费，无新增接口）。
