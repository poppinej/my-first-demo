# Proposal

## Why

首页目前没有任何筛选入口：热门帖子与热门景点两个区块虽然已经支持 `city` / `topic` 参数，但用户只能手动修改 URL 才能看到筛选效果。这是首页 9 个单元中最后一个未实现的单元，补齐后「进入首页 → 浏览内容 → 按城市或主题收窄」这条主路径才闭环，也为后续聚合页与个性化推荐确立 URL 参数契约。

推迟的代价：两个内容区块的筛选能力对用户不可达，首页验收长期缺一块；后续若要接入聚合页或个性化，必须先补这层 URL 契约，届时改动面反而更大（组件、页面、测试同时动）。

## What Changes

- 新增客户端组件 `CityTopicFilter`（`frontend/components/home/city-topic-filter.tsx`）：城市、主题两个 Select 加一个重置按钮，「全部」表示未筛选。
- 新增本地常量模块 `filter-options.ts`：`FilterOption` 类型、`CITIES`（北京、上海、成都、西安）、`TOPICS`（美食、历史、自然、城市漫步），以及「值是否合法」的判定函数。
- 选择城市或主题时写入 URL 查询参数 `city` / `topic`：保留 URL 中其余参数，两个维度可并存；重置时一次性移除两个参数。
- `app/page.tsx` 增加页面级校验：URL 中不在常量集合内的 `city` / `topic` 不传给热门帖子与热门景点，也不作为筛选器的选中值。
- `app/page.tsx` 把筛选器挂入 `HomeShell` 已有的 `city-topic-filter` 插槽（当前该插槽为空，渲染骨架占位）。
- 联动范围锁定为热门帖子与热门景点两个区块；运营卡片、AI 入口、平台导航等其余区块不受筛选参数影响，本次补充负向回归断言。

**不做（Out of Scope）**：

- 选项清单的 API 化下发——选项仍是前端本地常量，产品定稿后另行改。
- 其余区块跟随筛选联动（运营卡片、AI 入口、平台导航已锁定为不联动）。
- 搜索页的筛选、筛选结果的站内聚合页。
- 按筛选结果改写页面标题或 SEO 元数据。

口径假设：`docs/specs/homepage-city-topic-filter.md` 中的英文 `label` 视为占位示意，实现使用中文标签（如 `beijing` → 北京）；`CITIES` 只保留常量中的 4 个城市，后端演示数据里出现的其他城市不在筛选选项内。

## Capabilities

### New Capabilities

- `homepage-city-topic-filter`: 首页城市/主题双维度筛选的行为契约——选项来源与全量渲染、「全部」态、URL 参数读写与并存、重置、移动端堆叠、非法参数值处理，以及与两个联动区块、其余区块之间的边界。

### Modified Capabilities

无。`homepage-shell` 的插槽顺序与 `homepage-hot-posts`、`homepage-top-attractions` 的参数透传要求均已在现有规格中定义，本变更只填充已有插槽并对页面级校验补齐行为，不修改这些能力的需求文本。

## Impact

- `frontend/`（子仓库）：新增 `components/home/city-topic-filter.tsx`、`components/home/filter-options.ts`、`components/home/city-topic-filter.test.tsx`、`components/home/filter-options.test.ts`；修改 `app/page.tsx`；新增或扩展页面级测试验证插槽装配、参数透传与非法值拦截。
- `backend/`：无改动。`/api/home/hot-posts` 与 `/api/home/attractions` 已支持 `city` / `topic` 查询参数。
- 依赖：复用已有的 `components/ui/select.tsx`（shadcn / Radix Select），不新增运行时依赖；测试侧需在 `vitest.setup.ts` 为 Radix Select 补充 jsdom polyfill（`hasPointerCapture`、`releasePointerCapture`、`scrollIntoView`）。
- 规格：新增 `homepage-city-topic-filter` 能力，归档时合并进 `openspec/specs/`。
