# Proposal

## Why

景点内容（Markdown 正文、地址、开放时间、票价、预订链接）已在 `add-attractions-persistence` 入库，但至今没有任何页面消费它们：列表页与首页热门景点的卡片点击后直接跳 `example.com` 外链，站内没有可停留、可分享、可被搜索引擎收录的详情落地页。详情页是景点模块的用户价值兑现点，也是后续互动（评论、收藏）与 SEO 的载体；推迟意味着所有流量继续外流。

## What Changes

- 后端新增 `GET /api/attractions/{slug}` 详情端点：只返回已发布且未软删除（其城市也未软删除）的景点，未命中返回 404 + `40400`；响应键集合固定为 13 个字段。
- 前端新增 `/attractions/[slug]` 详情页（async server component）：封面、名称、城市/主题、评分、简介、Markdown 正文、地址/开放时间/票价实用信息、预订外链按钮、返回列表入口；标识非法或后端 404 时渲染 `notFound()`，后端不可达渲染错误态（可读文案 + 重试），并提供页面 metadata。
- 列表页卡片由「新标签外链预订地址」改为站内跳转 `/attractions/[slug]`（整卡 `Link`，同标签导航）。
- 首页热门景点卡片同步改为站内跳转（原行为锁定为「新标签外链」的 `homepage-top-attractions` 需求随之修改）。
- 契约快照 `docs/api/openapi.json` 与派生类型 `frontend/lib/api-schema.d.ts` 随新增端点重新生成。

**BREAKING**（仅就既有 spec 行为而言）：首页热门景点卡片不再在新标签页打开外部链接；预订外链移入详情页。

## Capabilities

### New Capabilities

无。详情页归入既有 `attractions-pages`（与 `posts-pages` 覆盖列表+详情的组织方式一致），端点归入既有 `attractions-api`。

### Modified Capabilities

- `attractions-api`: 新增「景点详情」requirement（`GET /api/attractions/{slug}` 的可见性、404 语义、字段边界与键集合）。
- `attractions-pages`: 新增「详情页渲染」「详情页状态与元信息」requirement；列表页卡片跳转行为改为站内详情链接。
- `homepage-top-attractions`: 「网格渲染与外链」requirement 改为卡片站内跳转详情页，去掉新标签外链断言。

## Impact

- **backend/**：`AttractionStore` / `AttractionJpaRepository` / `JpaAttractionStore` 增加按 slug 取详情；新增 `dto/AttractionDetailDTO`；`AttractionController` 增加端点；`ApiContractSnapshotTest` 快照更新、`ApiDocProbeTest` 路径白名单增加新端点；无数据库迁移。
- **frontend/**：`lib/api.ts` 增加 `getAttractionDetail(slug)`；新路由 `app/attractions/[slug]/`（page / actions / 测试）；`components/attractions/` 增加详情展示组件；`attraction-card.tsx` 与 `homepage/top-attractions-view.tsx` 改站内链接并调整相关测试；`lib/api-schema.d.ts` 重新生成。
- **顶层**：`docs/api/openapi.json` 契约快照；change 文档与归档。
- **文档/依赖**：无新依赖（Markdown 渲染复用既有 `components/posts/markdown-content.tsx`，图片兜底复用 `components/home/card-image.tsx`）。

**Out of Scope**（本 change 不做）

- 详情页的评论、收藏、打卡等互动能力（后续 change，参照帖子互动先例）。
- 图片画廊、相似推荐、上一/下一景点导航、分享按钮。
- 首页筛选真源切换与 `CITIES` 常量退役（Phase 4 专项）。
- JSON-LD 结构化数据、多语言/英文文案（产品定位后续统一处理）。
- 详情页内容运营后台与写入 API。
