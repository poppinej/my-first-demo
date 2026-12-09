# Tasks

> 行为真源：`specs/` 下三份 delta（`attractions-api`、`attractions-pages`、`homepage-top-attractions`）；实现方案见 `design.md` D1–D8。
> 每个实现任务前先有失败测试（RED），RED/GREEN 日志存 `.tmp-verify/`；后端命令统一经 `.tmp-verify/run-mvn.ps1`（注入 JDK 17 与测试库凭据）。

## 1. 后端详情端点（RED→GREEN）

- [x] 1.1 RED：在 `backend/src/test/java/com/learn/app/controller/AttractionControllerTest.java` 增加详情端点用例——命中种子 `forbidden-city-palace`（200、`code=0`、`data.*` 恰 13 键、citySlug/cityName/topic/address/openingHours/ticketPrice 断言）、不存在 slug（404 + `40400`）、非法 slug `Not_A_Slug`（400 + `40000` 且 `data.fields` 含 `slug`），并用 ID 段 900–999 测试行覆盖 draft / 景点软删 / 城市软删（前后清理与既有 `removeTestRows` 同风格）；运行 `powershell -NoProfile -ExecutionPolicy Bypass -File .tmp-verify\run-mvn.ps1 test -Dtest=AttractionControllerTest` 得 RED，日志存 `.tmp-verify/red-attraction-detail-controller.log`
- [x] 1.2 GREEN：新建 `backend/src/main/java/com/learn/app/dto/AttractionDetailDTO.java`（record，13 字段，`id` 为 slug 字符串、`rating` 为 double），`AttractionStore` 增加 `Optional<AttractionDetailDTO> findDetail(String slug)` 签名，`AttractionController` 增加 `GET /api/attractions/{slug}`（`@Pattern(KEBAB_CASE)` + `orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND))`）；重跑 1.1 命令全绿，日志存 `.tmp-verify/green-attraction-detail-controller.log`
- [x] 1.3 RED：在 `backend/src/test/java/com/learn/app/repository/JpaAttractionStoreTest.java` 增加 `findDetail` 用例——种子景点映射出 citySlug/cityName 与完整 13 字段；draft、景点软删、城市软删均返回 `Optional.empty()`；运行 `powershell -NoProfile -ExecutionPolicy Bypass -File .tmp-verify\run-mvn.ps1 test -Dtest=JpaAttractionStoreTest` 得 RED（方法未实现），日志存 `.tmp-verify/red-attraction-detail-store.log`
- [x] 1.4 GREEN：`AttractionJpaRepository` 增加 `findVisibleBySlug` JPQL（`SELECT a, c` join 城市：`c.deletedAt IS NULL AND a.status = :status AND a.deletedAt IS NULL AND a.slug = :slug`），`JpaAttractionStore` 实现 `findDetail` 映射；重跑 1.3 命令全绿，日志存 `.tmp-verify/green-attraction-detail-store.log`

## 2. 契约快照与前端类型

- [x] 2.1 运行 `node .harness/scripts/sync-api-contract.mjs` 重新生成 `docs/api/openapi.json`，确认含 `GET /api/attractions/{slug}` 与 `AttractionDetailDTO` schema；运行 `powershell -NoProfile -ExecutionPolicy Bypass -File .tmp-verify\run-mvn.ps1 test -Dtest=ApiContractSnapshotTest,ApiDocProbeTest` 通过（如白名单缺新路径，同任务更新 `backend/src/test/java/com/learn/app/contract/ApiDocProbeTest.java`）
- [x] 2.2 运行 `npm --prefix frontend run api:types` 重新生成 `frontend/lib/api-schema.d.ts`，确认出现 `AttractionDetailDTO` 类型，且 `git -C frontend diff --stat lib/api-schema.d.ts` 显示本次变化（禁止手写该文件）

## 3. 前端取数与链接工具（RED→GREEN）

- [x] 3.1 RED：在 `frontend/lib/api.test.ts` 增加 `getAttractionDetail` 用例（请求 `/api/attractions/forbidden-city-palace` 成功返回 data；404 响应抛 `ApiError` 且 `code === 40400`）；运行 `npm --prefix frontend run test:unit -- api` 得 RED，日志存 `.tmp-verify/red-attraction-detail-api.log`
- [x] 3.2 GREEN：`frontend/lib/api.ts` 增加 `AttractionDetail = Payload<'AttractionDetailDTO'>` 与 `getAttractionDetail(slug: string)`；重跑 3.1 命令全绿，日志存 `.tmp-verify/green-attraction-detail-api.log`
- [x] 3.3 RED：在 `frontend/lib/attractions.test.ts` 增加 `attractionDetailHref` 用例（`forbidden-city-palace` → `/attractions/forbidden-city-palace`；含多段 kebab 的 slug 原样保留）；运行 `npm --prefix frontend run test:unit -- attractions.test` 得 RED
- [x] 3.4 GREEN：`frontend/lib/attractions.ts` 实现 `attractionDetailHref(slug: string)`，重跑 3.3 命令全绿

## 4. 详情展示组件（RED→GREEN）

- [x] 4.1 RED：新建 `frontend/components/attractions/attraction-detail-view.test.tsx`——完整渲染（名称/城市·主题/评分/简介/Markdown 正文标题与段落按语义呈现/地址/开放时间/票价）、预订外链（`target="_blank"`、`rel`、含「（在新标签页打开）」文本）、返回 `/attractions` 站内链接、封面失败渲染占位且文字信息可读；运行 `npm --prefix frontend run test:unit -- attraction-detail-view` 得 RED，日志存 `.tmp-verify/red-attraction-detail-view.log`
- [x] 4.2 GREEN：新建 `frontend/components/attractions/attraction-detail-view.tsx`（复用 `CardImage`、`MarkdownContent`、`components/ui/card`；实用信息区块 + 预订外链 + 返回链接）；重跑 4.1 命令全绿，日志存 `.tmp-verify/green-attraction-detail-view.log`

## 5. 详情页路由与三态（RED→GREEN）

- [x] 5.1 RED：新建 `frontend/app/attractions/[slug]/page.test.tsx`——成功渲染（mock `@/lib/api`）、`ApiError` 40400 触发 `notFound()`、网络错误渲染 `role="alert"` 错误态与重试按钮、非法 slug（如 `Not_A_Slug`）不请求后端直接 `notFound()`、`generateMetadata` 返回含景点名的 title 与非空 description；运行 `npm --prefix frontend run test:unit -- "attractions/[slug]"` 得 RED，日志存 `.tmp-verify/red-attraction-detail-page.log`
- [x] 5.2 GREEN：新建 `frontend/app/attractions/[slug]/page.tsx`（`SLUG_PATTERN` 预校验、`ApiError` 40400 → `notFound()`、错误态 + `RetryButton`、`generateMetadata` 失败/404 返回兜底标题）与 `frontend/app/attractions/[slug]/actions.ts`（`retryAttractionDetail()` → `revalidatePath('/attractions/[slug]', 'page')`）；重跑 5.1 命令全绿，日志存 `.tmp-verify/green-attraction-detail-page.log`

## 6. 卡片站内跳转（先测试后实现）

- [x] 6.1 RED：改 `frontend/components/attractions/attraction-grid.test.tsx`——断言卡片链接 `href="/attractions/{slug}"`、无 `target="_blank"`、可访问名称仍含名称/城市·主题/评分；运行 `npm --prefix frontend run test:unit -- attraction-grid` 得 RED，日志存 `.tmp-verify/red-attraction-card-link.log`
- [x] 6.2 GREEN：`frontend/components/attractions/attraction-card.tsx` 改为 `<Link href={attractionDetailHref(attraction.id)}>`，移除 `target`/`rel` 与「（在新标签页打开）」隐藏文本；重跑 6.1 命令全绿，日志存 `.tmp-verify/green-attraction-card-link.log`
- [x] 6.3 RED：改 `frontend/components/home/top-attractions-view.test.tsx`——断言卡片为站内链接（`href="/attractions/{slug}"`、无 `target="_blank"`/`rel` 外链属性）；运行 `npm --prefix frontend run test:unit -- top-attractions-view` 得 RED，日志存 `.tmp-verify/red-top-attractions-link.log`
- [x] 6.4 GREEN：`frontend/components/home/top-attractions-view.tsx` 改为 `<Link>` + `attractionDetailHref`；重跑 6.3 命令全绿，日志存 `.tmp-verify/green-top-attractions-link.log`
- [x] 6.5 回归：运行 `npm --prefix frontend run test:unit -- attractions`，确认 `app/attractions/page.test.tsx` 与 `lib/attractions.test.ts` 既有用例无回归

## 7. 集成验证

- [x] 7.1 后端全量：`powershell -NoProfile -ExecutionPolicy Bypass -File .tmp-verify\run-mvn.ps1 test` 全绿（含 `ApiContractSnapshotTest`），日志存 `.tmp-verify/green-attraction-detail-backend-full.log`
- [x] 7.2 前端四件套：`npm --prefix frontend run typecheck`、`run lint`、`run test:unit`、`run format:check` 全绿
- [x] 7.3 门禁：`powershell -NoProfile -ExecutionPolicy Bypass -File .tmp-verify\run-gate.ps1 -Full` 退出码 0，日志存 `.tmp-verify/gate-attraction-detail.log`
- [x] 7.4 dev 实测：启动后端与前端，走 `/attractions` → 点击卡片 → 详情页 →「预订」外链 → 返回列表完整链路；桌面 1400 与移动 390 截图存 `.tmp-verify/detail-desktop-1400.png`、`.tmp-verify/detail-mobile-390.png`
- [x] 7.5 `openspec validate --all --strict` 通过

## Workflow follow-up

- 评审（requesting-code-review）无 Critical/High 后：backend 与 frontend 子仓库各自提交并推送 `main`，再回顶层提交子模块指针。
- 归档 change：`"y" | openspec archive add-attractions-detail`。
- 跟进项（不在本 change 实施）：`add-attractions-list` 归档时「越界页码」行为未写入 `attractions-pages` spec（仅 tasks 第 6 节有记录）；首页/列表 DTO 的 `url` 字段在本 change 后不再被前端消费，待互动类 change 统一评估下线。
