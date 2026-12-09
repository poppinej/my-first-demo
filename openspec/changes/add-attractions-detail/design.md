# Design

## Context

见 `proposal.md` - Why。实现前已核实以下现状（约束本次方案）：

- 后端 `AttractionJpaRepository` 已有两套同口径 JPQL：`findVisible`（首页）与 `findPage` / `countVisible`（分页列表），可见性均为 `a.status = published AND a.deletedAt IS NULL AND c.deletedAt IS NULL`（城市 join 或子查询）。详情端点 MUST 沿用同一口径，避免第三种可见性判断。
- `AttractionSummaryDTO`（首页）与 `AttractionListItemDTO`（列表）的 `id` 已是 slug 字符串、`url` 已是 `bookingUrl`，前端卡片改站内跳转无需扩容既有端点形状。
- `AttractionStore` 是 repository 层的读取接口（`list` / `listPage`），controller 只做绑定与委派；`BusinessException(ErrorCode.NOT_FOUND)` 是既有 404 通道（`CommentService` 先例），`GlobalExceptionHandler` 将 404 映射为 `code=40400`。
- 前端 `app/posts/[id]/page.tsx` 已有「格式预校验 → notFound()」「`ApiError.code === 40400` → notFound()」「其余错误 → `role="alert"` + RetryButton + actions.ts revalidatePath」的完整先例。
- `components/posts/markdown-content.tsx`（MarkdownPreview + escapeRawHtml + safeUrlTransform）与 `components/home/card-image.tsx`（next/image fill + 失败占位）可直接复用，无新依赖。
- 锁定行为的冲突点：`openspec/specs/homepage-top-attractions/spec.md` 的「网格渲染与外链」把「新标签外链」写成了验收断言，本 change 以 REMOVED + ADDED 改写（见 delta）。

## Goals / Non-Goals

**Goals:**

- 详情端点与列表端点共用同一可见性语义，三类不可见（未发布、景点软删、城市软删）行为一致且都有测试。
- 详情页为纯服务端渲染（async server component），承接 SEO 与分享；状态区分不混同（404 ≠ 后端不可达）。
- 卡片跳转行为收敛为站内链接一处构造（`lib/attractions.ts`），预订外链只出现在详情页。

**Non-Goals:**

- 不为详情端点引入缓存层（页级 cache / ISR / Redis）；性能优化留给有指标之后。
- 不下线首页与列表 DTO 的 `url` 字段（见 D4）。
- 不重构 `auth.*` 历史豁免区与既有 controller 级 DTO 位置（ADR-0009）。

## Decisions

### D1 端点形状：`GET /api/attractions/{slug}`

- slug 路径变量加 `@Pattern(KEBAB_CASE)`：格式非法由既有方法级校验映射为 400 + `code=40000` 且 `data.fields` 指出 `slug`，不写自定义校验。
- 端点返回 `ApiResponse<AttractionDetailDTO>`；store 返回 `Optional.empty()` 时 controller `orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND))`，404 响应体由 `GlobalExceptionHandler` 统一产出。
- 与现有路由无冲突：`/api/attractions`（列表）为精确匹配，`/api/cities` 独立。
- 被否决：`GET /api/attractions/detail?slug=`——不符合 REST 路径惯例，且与列表端点共享前缀易混淆；被否决：404 时返回 200 + `code=40400`——违反「错误只从 GlobalExceptionHandler 一个出口出去」的红线。

### D2 可见性查询：新增 `findVisibleBySlug`，复用 join 口径

- `AttractionJpaRepository` 增加 JPQL：

  ```sql
  SELECT a, c FROM AttractionEntity a, CityEntity c
  WHERE c.id = a.cityId
    AND c.deletedAt IS NULL
    AND a.status = :status
    AND a.deletedAt IS NULL
    AND a.slug = :slug
  ```

  返回 `List<Object[]>`，与 `findPage` 的城市 join 写法一致；详情页需要 `cityName` / `citySlug`，一次查询取全。交叉 join 不保证唯一行（同一 slug 在理论上可对应多行），调用方用 `stream().findFirst()` 收敛为 `Optional`；不用 `Optional<Object[]>` 直接包装结果集，避免 `NonUniqueResultException` 与 Spring Data 对后者的“行数组的数组”包装。
- `AttractionStore` 接口增加 `Optional<AttractionDetailDTO> findDetail(String slug)`；映射（含 13 字段组装）在 `JpaAttractionStore`，controller 不接触实体。
- 被否决：`findBySlug` 取出实体后在 service/controller 里逐项校验 status 与城市软删——需要额外查询且形成第二套口径，容易与列表漂移。

### D3 详情 DTO：独立 `dto/AttractionDetailDTO` record，恰 13 字段

- 字段：`id, name, summary, description, imageUrl, rating, citySlug, cityName, topic, address, openingHours, ticketPrice, bookingUrl`；`id` 为 slug 字符串，`rating` 为 `double`（与列表 DTO 一致），`topic` 用枚举 `code()`。
- 被否决：列表与详情共用一个 DTO——列表不需要正文与实用信息，详情不需要列表的摘要口径差异；共享会让两个端点的字段边界互相牵制（`attractions-api` spec 已分别锁定键集合）。

### D4 既有 DTO 不动：卡片用 `id`（slug）构造站内链接

- `AttractionSummaryDTO` / `AttractionListItemDTO` 的 `id` 已是 slug，前端卡片直接 `attractionDetailHref(attraction.id)`，后端零改动。
- `url` 字段保留在响应中但前端卡片不再消费：下线它属于额外的契约破坏，且运营位后续可能复用；在 Risks 记录为「待统一评估的死字段」。
- 被否决：本 change 顺手移除 `url`——会破坏 `attractions-api` 既有字段边界断言与首页契约快照，且与本 change 主题（详情页）无关。

### D5 前端路由与三态：`app/attractions/[slug]/page.tsx` 服务端取数

- `SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/` 预校验，不匹配直接 `notFound()`（与 posts/[id] 的 `DECIMAL_ID` 先例同型，但不复用后端的报错文案）。
- `getAttractionDetail(slug)` 抛 `ApiError` 且 `code === 40400` 时 `notFound()`；其余错误渲染 `role="alert"` 错误态 + `RetryButton`（`app/attractions/[slug]/actions.ts` 提供 `retryAttractionDetail()` → `revalidatePath('/attractions/[slug]', 'page')`）。
- `generateMetadata` 独立按 slug 取数：命中返回含景点名的 title 与非空 description（用 `summary`）；失败或 404 返回兜底标题「景点详情」，不抛错、不触发 notFound（由 page 决定 404 呈现）。
- 被否决：客户端组件取数——破坏服务端渲染先例且无 SEO 价值；被否决：把 metadata 塞进页面 render 前的缓存单例——增加隐式状态，重复一次轻量查询可接受（见 Risks）。

### D6 组件拆分：`components/attractions/attraction-detail-view.tsx` 纯展示

- 页面负责取数与状态；展示组件接收 `AttractionDetail`，负责：封面（`CardImage`，sizes 按详情两栏/单栏布局）、名称、城市与主题标签、评分、简介、`MarkdownContent` 正文、地址/开放时间/票价实用信息区块、「预订」外链（`target="_blank"` + `rel="noopener noreferrer"`，含「（在新标签页打开）」隐藏文本）、返回 `/attractions` 的 `Link`。
- 单测直接渲染该组件（含图片失败、字段缺失兜底），页面级测试覆盖三态与 metadata。
- 被否决：全部逻辑塞进 `page.tsx`——无法在无后端环境下做组件级断言，且与 posts 详情「page 取数 + *-view 展示」的既有分层不一致。

### D7 链接构造收敛：`lib/attractions.ts` 增加 `attractionDetailHref(slug)`

- 返回 `/attractions/${slug}`；`attraction-card.tsx` 与 `top-attractions-view.tsx` 改为 next/link 的 `<Link>` + 该函数，移除 `target="_blank"`/`rel` 与「（在新标签页打开）」隐藏文本。
- 被否决：组件内直接写模板字符串——字面量散落、测试与后续路径调整不便。

### D8 契约资产同步顺序

- 后端端点落地后：`node .harness/scripts/sync-api-contract.mjs` 重写 `docs/api/openapi.json` → `npm --prefix frontend run api:types` 重生成 `lib/api-schema.d.ts`；`ApiContractSnapshotTest` 与 `ApiDocProbeTest` 路径白名单同任务内更新。
- 被否决：手写 `api-schema.d.ts`/快照——`check-api-types.mjs` 会挡住未重新生成的情况。

## Risks / Trade-offs

- [详情与列表的可见性口径漂移] → 详情复用 `findVisibleBySlug` 的 join 条件，store 测试覆盖 draft / 景点软删 / 城市软删三类 404。
- [`generateMetadata` 与页面重复请求同一端点] → 单行查询可接受；出现性能指标问题后再引入 `cache()` 包裹，不在本 change 提前优化。
- [`url` 字段成为前端不再消费的死字段] → 在 tasks 的验证阶段记录；计划随互动类 change 统一评估下线，避免本 change 扩大破坏面。
- [移除卡片「（在新标签页打开）」隐藏文本改变无障碍提示] → 卡片仍整卡可聚焦且内容可读；该提示语义只保留在详情页的预订外链上，测试同步改写。
- [路由并存 `/attractions` 与 `/attractions/[slug]`] → App Router 静态段优先，行为由列表页既有测试守护；新增页测试覆盖 slug 非法输入。

## Migration Plan

- 无数据库迁移。部署顺序：先发布后端（新增端点纯增量，向前兼容）→ 再发布前端（卡片站内跳转依赖详情页可用）。
- 回滚：前端单独回滚卡片链接即恢复外链行为，后端端点可独立下线，两者互不阻塞。

## Open Questions

无。
