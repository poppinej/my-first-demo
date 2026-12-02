# Design

## Context

- 后端已有 `OpsCardCatalog`（启动加载、静态配置）与 `HotPostCatalog`（时间窗口、过滤、排序、裁剪）两套目录类范式，`GlobalExceptionHandler` 已能把 `ConstraintViolationException` 映射为 400 + `40000`。
- 前端 `lib/api.ts` 已封装 `request`，`getHotPosts` 已建立「只在有值时拼查询参数」的写法；`app/page.tsx` 已是 async 并具备 `pickParam`（数组取首项、trim、空值丢弃）。
- 图片兜底逻辑目前只在 `components/home/ops-card-image.tsx` 中，热门景点需要同样的失败占位能力。
- 需求文档 `docs/specs/homepage-top-attractions.md` 要求：默认 TOP8、`limit` 1–50、`city`/`topic` 可选 kebab-case、网格移动端 2 列/桌面 4 列、`next/image`、整卡外链、空态与后端不可用降级。

## Goals / Non-Goals

**Goals**

- 后端提供确定性的景点查询：评分降序、同分按 `id` 升序、数量裁剪、城市/主题交集过滤、参数校验与统一错误语义。
- 前端提供 TOP8 网格、图片兜底、可见空态，并复用既有区块级降级模式。
- 复用既有范式，避免为景点再造一套取数/兜底/校验实现。

**Non-Goals**

- 景点详情页、地图与定位、真实素材治理、筛选器 UI。

## Decisions

### D1 静态数据集 + 目录类

新增 `AttractionConfig`（配置记录，含 `city`/`topic` 过滤字段）与 `AttractionCatalog`（`@Component`，启动时经 `@Value("${app.attractions.location:classpath:attractions.json}") Resource` 一次性加载），请求期完成过滤、排序、裁剪，映射为 `AttractionSummaryDTO`（仅 5 个展示字段）。

- 否决直接引入数据库：本单元只需要演示数据，DB 属于跨单元决策，会扩大范围与门禁成本。
- 否决在 Controller 内读文件：请求期 I/O 与异常处理分散，违反既有目录类范式。

### D2 排序：`rating` 降序 → `id` 升序

需求写「按热度降序」，但契约中唯一数值指标是 `rating`，因此以评分作为热度指标；同分按 `id` 升序保证稳定性。

- 否决按数据集原始顺序：结果依赖文件编辑顺序，不可复现。
- 否决同分按名称排序：中文名称排序受 Locale 影响，`id` 更稳定。

### D3 参数校验沿用方法级校验

`HomeController` 新增 `attractions(limit, city, topic)`，使用 `@Min(1)`/`@Max(50)`/`@Pattern(KEBAB_CASE)`，默认 `limit=8`；错误由既有 `ConstraintViolationException` 处理器映射为 400 + `40000`。

- 否决手写 if 校验：与热门帖子端点风格不一致，且需重复拼装错误消息。
- 否决 `@ModelAttribute` 绑定对象：当前端点均为简单参数，引入绑定对象收益低。

### D4 前端取数复用 `request` 与参数构造范式

`getAttractions(query)` 仅在值非空时 `URLSearchParams.set`，查询串为空则不加 `?`；与服务端组件解耦，`top-attractions-view` 保持纯展示。

- 否决在视图内 fetch：测试需 mock 网络，且与既有 ops/hot-posts 分层不一致。

### D5 抽取通用图片兜底组件

把 `ops-card-image.tsx` 的逻辑上移为 `components/home/card-image.tsx`（`CardImage`，新增 `fallbackTestId` 与 `sizes` 参数），`ops-cards-view` 改用它并传入 `fallbackTestId="ops-card-image-fallback"`；景点卡片传入 `fallbackTestId="attraction-image-fallback"`。既有运营卡片测试的选择器与行为保持不变。

- 否决复制一份 `attraction-image.tsx`：兜底逻辑重复，后续修一处漏一处。
- 否决直接用 `OpsCardImage`：命名与职责错位，景点代码依赖运营卡片模块。

### D6 本地占位图 + `next/image`

数据集 `imageUrl` 指向 `/attractions/*.jpg`，实施时从现有 `public/ops/` 复制占位图并重命名（4 张循环），`next/image` 以 `fill` + `sizes` 使用，无需配置 `remotePatterns`。

- 否决外链图片：需要 `remotePatterns`，且演示效果受网络可用性影响。
- 否决纯 CSS 占位：需求要求演示配图，且图片失败场景已由兜底覆盖。

### D7 装配与降级

`app/page.tsx` 复用 `pickParam`，把 `city`/`topic` 同时传给 `HotPosts` 与 `TopAttractions`；`top-attractions.tsx` 中 `try` 只包 `await getAttractions(...)`，失败置空数组，交由视图渲染「暂无热门景点」。

- 否决失败时返回 `null`：需求要求可见空态，静默隐藏会让用户误以为区块不存在。

### D8 可访问性与响应式

整卡为 `<a>`，`target="_blank"`、`rel="noopener noreferrer"`、`aria-label="{name}（在新标签页打开）"`，带 `focus-visible` 样式；评分文本形如 `评分 4.7`，并加 `aria-label="评分 4.7（满分 5）"`；网格 `grid grid-cols-2 gap-3 md:grid-cols-4`。

### D9 测试策略

- 后端目录单元：固定数据集（含同分、跨城市/主题、少于 8 条）覆盖排序、同分、裁剪、过滤、空数据集、缺失文件。
- 后端端点：`@TestPropertySource` 指向 `attractions-test.json`，覆盖默认结构与字段边界、城市过滤、数据不足实际条数、`limit=999` 与非法 `city` 的 400/40000。
- 前端：`api.test.ts` 覆盖 URL 拼接；`top-attractions-view.test.tsx` 覆盖 8 卡、外链属性、评分可读、网格类、空态、图片失败占位；`top-attractions.test.tsx` 覆盖带参取数、空数组、失败降级。

## Risks

- **口径风险**：若后续定义独立热度字段，「评分=热度」假设需修正；已在提案与需求中显式标注，后续变更可替换排序键。
- **重构风险**：抽取 `CardImage` 触碰运营卡片渲染；通过保留原 `data-testid` 与既有测试零改动来约束。
- **资源风险**：新增图片缺失会导致加载失败，但兜底占位可保证卡片仍可读。
- **测试数据漂移**：MockMvc 依赖 `attractions-test.json`，与演示数据分离，避免演示数据调整导致断言失败。
- **兼容性**：不修改既有端点与既有响应字段；新增端点与插槽不影响已归档能力。

## Migration / Rollback

- 无数据库与数据迁移；上线即新增端点与区块。
- 回滚方式：移除 `page.tsx` 的 `topAttractions` 插槽装配、删除新增前后端文件与端点；`CardImage` 抽取如引发问题，可恢复 `ops-card-image.tsx` 并仅保留景点自己的图片组件。
