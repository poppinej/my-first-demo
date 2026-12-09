# Tasks

## 1. 后端契约测试先行（RED）

- [x] 1.1 新增 `backend/src/test/java/com/learn/app/controller/AttractionControllerTest.java`（MockMvc + 测试库种子）：覆盖列表默认分页（`page=1`、`size=20` 回显，`total`、`hasMore`）、`page=0` / `size=0` / `size=51` 返回 400 且 `data.fields` 指字段、`city=Not_A_City` 返回 400、`city=beijing&topic=history` 交集、`city=atlantis` 空页（`total=0`）、列表项键集合恰为 9 字段且 `id` 为字符串、`GET /api/cities` 返回 5 个城市且顺序为种子顺序、键集合恰为 `slug`+`name`、插入 `disabled` 城市（测试段 ID 900–999）不出现；运行 `mvn -f backend/pom.xml test -Dtest=AttractionControllerTest` 保留编译失败 RED 证据
- [x] 1.2 扩展 `backend/src/test/java/com/learn/app/repository/JpaAttractionStoreTest.java`：分页查询方法（`total` 只计可见、第二页切片、超出末页空页、`citySlug`/`cityName`/`topic`/`summary` 随行返回）；新增 `backend/src/test/java/com/learn/app/repository/JpaCityStoreTest.java`（只含 `active` 且未软删除、按主键升序、空集返回空列表）；确认 RED

## 2. 后端实现（GREEN）

- [x] 2.1 新增 `backend/src/main/java/com/learn/app/dto/CityOptionDTO.java`、`dto/AttractionListItemDTO.java`、`dto/AttractionPageResponse.java`（record，字段按 design D2；`AttractionPageResponse` 含 `items`/`page`/`size`/`total`/`hasMore`）；验证：`mvn -f backend/pom.xml -q -DskipTests compile` 通过
- [x] 2.2 扩展 `repository/AttractionStore.java` 加分页方法（返回 items 与 total），`repository/AttractionJpaRepository.java` 加分页查询（复用 `findVisible` 过滤与排序，join 城市取 `slug`/`name`），`repository/JpaAttractionStore.java` 实现（未知 topic 返回空页；归一化沿用现有 `normalize`）；验证：1.2 的 store 用例转绿
- [x] 2.3 新增 `repository/CityStore.java`、`repository/JpaCityStore.java`、`repository/CityJpaRepository.java`（`status=active AND deleted_at IS NULL`、按 id 升序）；验证：`JpaCityStoreTest` 转绿
- [x] 2.4 新增 `backend/src/main/java/com/learn/app/controller/AttractionController.java`：`GET /api/attractions`（`page` 默认 1 + `@Min(1)`；`size` 默认 20 + `@Min(1)`/`@Max(50)`；`city`/`topic` 复用 kebab `@Pattern`）与 `GET /api/cities`；`hasMore = page * size < total`；验证：`AttractionControllerTest` 全绿

## 3. 契约快照与前端类型

- [x] 3.1 运行 `mvn -f backend/pom.xml test -Dtest=ApiContractSnapshotTest` 确认因新增端点而 RED；运行 `node .harness/scripts/sync-api-contract.mjs` 重写 `docs/api/openapi.json` 后转为 GREEN，且旧 schema（`AttractionSummaryDTO` 等）逐字不变
- [x] 3.2 运行 `npm --prefix frontend run api:types` 重新生成 `frontend/lib/api-schema.d.ts`，确认 `check-api-types.mjs` 通过

## 4. 前端列表页（RED → GREEN）

- [x] 4.1 扩展 `frontend/lib/api.ts`：新增 `AttractionListItem` / `AttractionPage` / `CityOption` 类型（从新 schema 派生）、`ATTRACTION_PAGE_SIZE`、`getAttractionList(query)`、`getCityOptions()`、`attractionListSearch()`
- [x] 4.2 先写失败测试 `frontend/app/attractions/page.test.tsx`：`city`/`topic`/`page` 参数收敛（非法值不透传）、错误态文案与重试入口（mock `getAttractionList` 抛错）、空态 + 「清除筛选」链接、翻页链接保留筛选参数；运行 `npm --prefix frontend run test:unit -- attractions` 保留 RED 证据
- [x] 4.3 新增 `frontend/components/attractions/attraction-card.tsx` 与 `attraction-grid.tsx`（封面用 `next/image`，失败兜底暂复用 `components/home/card-image.tsx`，待详情页 change 抽公共层；卡片含名称、简介、城市名、主题标签、评分，`url` 新标签外链）；补组件测试 `attraction-grid.test.tsx`（渲染字段、单图失败兜底）
- [x] 4.4 新增 `frontend/components/attractions/attraction-filters.tsx`（城市选项来自 props、主题选项固定四值、选择后 `router.push` 保留其余参数）与 `attraction-pager.tsx`（上一页/下一页 `Link`，`hasMore=false` 时下一页禁用）；补组件测试（参照 `city-topic-filter.test.tsx` 的 mock 方式）
- [x] 4.5 新增 `frontend/app/attractions/page.tsx`、`loading.tsx`、`actions.ts`（`retryAttractions`）：先取城市选项并据此校验 `city`（规格要求未知城市不透传后端），再取列表；城市选项失败降级为仅主题筛选，列表失败进入错误态；4.2 的页面测试转绿；补 `metadata`（title + description）
- [x] 4.6 首页入口：先给 `frontend/components/home/top-attractions-view.test.tsx` 补「查看全部景点链接指向 `/attractions`、空态仍渲染」断言并确认 RED，再在 `top-attractions-view.tsx` 的 `CardHeader` 加入口 `Link` 转绿

## 5. 门禁与集成验证

- [x] 5.1 运行 `mvn -f backend/pom.xml test` 后端全量绿；运行 `npm --prefix frontend run typecheck`、`run lint`、`run test:unit`、`run format:check` 全绿
- [x] 5.2 启动 dev 后端实测：`GET /api/attractions`（默认分页、`?city=beijing`、`?city=beijing&topic=history`、`?page=2&size=4`、`?city=atlantis`、`?size=51` 400）与 `GET /api/cities`，保留响应摘要证据到 `.tmp-verify/`；前端 dev 起页截图 `/attractions`（桌面 1400 + 移动 390）
- [x] 5.3 运行 `node .harness/gates/check.mjs` 退出码 0（经 `.tmp-verify/run-gate.ps1 -Full`）；运行 `openspec validate --all --strict` 全部通过

## 6. 归档前评审修复（Medium + Low）

- [x] 6.1 越界页码误报空态：`items=[]` 且 `total>0` 时单独提示「这一页没有更多景点了」+「返回第 1 页」（保留筛选），不再落入空态文案且不渲染翻页；RED→GREEN 证据 `.tmp-verify/red-attractions-review.log`、`green-attractions-review.log`
- [x] 6.2 `parsePage` 严格化：仅接受 1–1000 的纯数字（`PAGE_PATTERN` + `MAX_PAGE`），`2abc`、`999999999999` 一律按第 1 页处理
- [x] 6.3 卡片可访问名称：移除整卡 `aria-label`（原实现遮蔽城市/主题/评分），「在新标签页打开」改由 sr-only 文本提供；`attraction-grid.test.tsx` 断言名称含名称、城市主题与评分
- [x] 6.4 补测试：`lib/api.test.ts` 新增 `getAttractionList`/`getCityOptions`（查询串拼接、页码回退、错误码、网络错误）；新建 `lib/attractions.test.ts`（主题清单、标签、`attractionHref`）；`AttractionControllerTest` 补 topic 非 kebab 400 与 `size=50` 上界；`JpaAttractionStoreTest` 的 `paginatesWithVisibleTotal` 增加软删除行，断言 total 与切片不受影响
- [x] 6.5 修复后回归：后端 366 测试、前端 553 测试全绿；`run-gate.ps1 -Full` exit=0；`openspec validate --all --strict` 31/31

## Workflow follow-up

- 在 `backend/` 与 `frontend/` 子仓库分别提交并推送 `main`，提交信息说明动机；顶层更新两个子模块指针并提交（附本 change 文档）
- 评审无 Critical / High 后运行 `openspec archive add-attractions-list` 归档并按 DoD 复查
