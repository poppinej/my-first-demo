# Proposal

## Why

首页当前已有 HERO、平台导航、运营卡片、热门帖子与 AI 入口，但「热门景点 TOP8」仍是骨架占位。用户在首页看完帖子后没有可直接浏览的目的地入口，首页的内容闭环不完整。

现在做的理由：热门帖子单元已经确立了「静态数据集 + 目录类 + 带参端点 + 服务端区块降级」的完整范式，景点单元结构与之一致，可低风险复用；且城市/主题筛选单元需要景点与帖子两个内容端点同时存在才能联动，景点越早落地，筛选单元的依赖越早解除。

推迟的代价：首页长期保留骨架占位、视觉与信息不完整；筛选单元被迫等待或被拆成半成品；后续若单独设计景点取数与图片兜底，会与帖子单元产生两套不一致的模式。

## What Changes

- 后端新增 `GET /api/home/attractions`：返回按评分降序、最多 `limit` 条（默认 8）的景点摘要，支持可选 `city` / `topic` 过滤；`limit` 范围 1–50，`city` / `topic` 为 kebab-case。
- 后端新增静态数据集 `attractions.json` 与 `AttractionCatalog`（启动时加载、请求期过滤排序裁剪），新增 `AttractionSummaryDTO`（仅 `id`、`name`、`imageUrl`、`rating`、`url` 五个字段）。
- 前端新增 `getAttractions` 取数函数、`top-attractions`（服务端取数 + 降级）与 `top-attractions-view`（纯展示网格）。
- 前端首页装配热门景点插槽，并把 URL 的 `city` / `topic` 透传给景点请求；运营卡片与热门帖子请求不受影响。
- 抽取通用图片兜底组件供运营卡片与景点卡片复用，保持既有运营卡片行为与测试不变。
- 空数据或请求失败时区块展示「暂无热门景点」，不白屏、不影响其余区块。

**口径假设**：需求文档写「按热度降序」，但 DTO 未定义独立热度字段，只有 `rating`（0–5）。本变更以 `rating` 作为排序指标：评分降序，同分按 `id` 升序，保证结果稳定。

## Capabilities

### New Capabilities

- `homepage-top-attractions`: 首页热门景点能力，覆盖后端排序/过滤/校验/响应体契约与前端网格渲染、图片兜底、空态降级、筛选参数透传。

### Modified Capabilities

无。本次不改变既有能力的规格行为（热门帖子、运营卡片、首页骨架的规格保持原样）。

## Impact

- 后端：`HomeController` 新增端点；新增 `AttractionCatalog`、`AttractionConfig`、`AttractionSummaryDTO`、`resources/attractions.json`；复用既有 `ConstraintViolationException` 处理；新增单元与 MockMvc 测试，需同步 `@TestPropertySource` 测试数据集。
- 前端：`lib/api.ts` 新增 `AttractionSummary` 与 `getAttractions`；新增 `components/home/top-attractions.tsx`、`top-attractions-view.tsx` 及测试；抽取 `components/home/card-image.tsx` 并让运营卡片复用；`app/page.tsx` 装配 `topAttractions` 插槽；`public/attractions/` 增加演示占位图。
- 兼容性：既有 `/api/home/ops-cards`、`/api/home/hot-posts`、`/api/health` 行为不变；运营卡片测试与页面表现不变。
- 门禁：后端测试与 spotless、前端 lint/typecheck/test/build、`node .harness/gates/check.mjs` 均须通过。

## Out of Scope

- 景点详情页、收藏、评论。
- 景点库治理、真实图片素材与版权处理（仅静态演示数据）。
- 地图、定位、距离排序。
- 城市/主题筛选器 UI（由后续 `city-topic-filter` 单元负责）；本单元只做参数透传。
