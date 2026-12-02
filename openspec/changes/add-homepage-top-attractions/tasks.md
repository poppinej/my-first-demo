# Tasks

## 1. 后端数据集与目录

- [x] 1.1 新建 `backend/src/test/java/com/learn/app/config/AttractionCatalogTest.java`：用固定数据集 + `ByteArrayResource` 构造目录，覆盖评分降序、同分按 id 升序、`limit` 裁剪、数据不足返回实际条数、`city`/`topic` 交集过滤、空数据集、缺失文件；运行 `mvn -f backend/pom.xml test -Dtest=AttractionCatalogTest` 确认 RED（编译失败）
- [x] 1.2 新建 `backend/src/main/java/com/learn/app/config/AttractionConfig.java`、`controller/AttractionSummaryDTO.java`、`config/AttractionCatalog.java`（`@Value("${app.attractions.location:classpath:attractions.json}")`，排序 `rating` 降序 → `id` 升序）；复跑 1.1 确认 GREEN
- [x] 1.3 新建 `backend/src/main/resources/attractions.json`：演示数据集 10 条（覆盖 beijing/chengdu/shanghai/xian/hangzhou 与 history/nature/food/city-walk，含评分相同条目）；运行 1.1 与 `mvn -f backend/pom.xml test` 确认无回归

## 2. 后端端点与参数校验

- [x] 2.1 新建 `backend/src/test/resources/attractions-test.json`：固定数据集（8 条 + 1 个城市仅 2 条，含同分条目），供 MockMvc 稳定断言
- [x] 2.2 扩展 `backend/src/test/java/com/learn/app/controller/HomeControllerTest.java`：在 `@TestPropertySource` 增加 `app.attractions.location=classpath:attractions-test.json`；新增用例（默认 TOP8 结构与五字段边界、`city` 过滤、仅 2 条城市返回实际数量、`limit=999`/`city=Not_A_City` 返回 400 + 40000）；运行确认 RED（端点 404）
- [x] 2.3 修改 `backend/src/main/java/com/learn/app/controller/HomeController.java`：新增 `attractions(limit, city, topic)` 端点（默认 `limit=8`、`@Min/@Max/@Pattern`），委托目录过滤；复跑 2.2 确认 GREEN
- [x] 2.4 运行 `mvn -f backend/pom.xml spotless:apply` 与 `spotless:check`，确认格式通过

## 3. 前端图片组件与网格视图

- [x] 3.1 新建 `frontend/components/home/top-attractions-view.test.tsx`：覆盖 8 卡渲染（名称/图片/`评分 4.7` 与 `aria-label`）、整卡外链属性与 `focus-visible`、`grid-cols-2`/`md:grid-cols-4`、空数组显示「暂无热门景点」、图片失败显示 `attraction-image-fallback` 且名称评分仍可读；运行 `npm --prefix frontend run test:unit -- components/home/top-attractions-view.test.tsx` 确认 RED（模块不存在）
- [x] 3.2 新建 `frontend/components/home/card-image.tsx`（从 `ops-card-image.tsx` 上移逻辑，增加 `fallbackTestId`），修改 `frontend/components/home/ops-cards-view.tsx` 改用 `CardImage` 并传 `fallbackTestId="ops-card-image-fallback"`，删除 `ops-card-image.tsx`；运行 `npm --prefix frontend run test:unit -- components/home/ops-cards-view.test.tsx` 确认既有测试仍 GREEN
- [x] 3.3 新建 `frontend/components/home/top-attractions-view.tsx`（Card 网格、整卡外链、评分文本 + `aria-label`、空态、`CardImage` 兜底）；复跑 3.1 确认 GREEN
- [x] 3.4 新建 `frontend/public/attractions/` 并从 `frontend/public/ops/` 复制 4 张占位图重命名为 `attraction-1.jpg`～`attraction-4.jpg`，供数据集循环引用

## 4. 前端取数与装配

- [x] 4.1 修改 `frontend/lib/api.test.ts`：追加 `getAttractions` 用例（带 `city`/`topic` 时 URL 精确匹配、无参时不出现空参数）；运行确认 RED
- [x] 4.2 新建 `frontend/components/home/top-attractions.test.tsx`：mock `@/lib/api`，覆盖带参取数渲染、空数组空态、请求失败空态；运行确认 RED
- [x] 4.3 修改 `frontend/lib/api.ts`（新增 `AttractionSummary` 与 `getAttractions`），新建 `frontend/components/home/top-attractions.tsx`（`try` 只包 `await`，失败置空数组）；复跑 4.1–4.2 确认 GREEN
- [x] 4.4 修改 `frontend/app/page.tsx` 装配 `topAttractions={<TopAttractions city={city} topic={topic} />}`，确认 `npm --prefix frontend run typecheck` 与 `lint` 通过

## 5. 全量验证、提交与指针

- [x] 5.1 运行 `mvn -f backend/pom.xml test`（JDK 17）与 `spotless:check`，确认后端全量通过
- [x] 5.2 运行 `npm --prefix frontend run test:unit`、`typecheck`、`lint`、`build`，对改动文件执行 prettier 后复跑，确认全部通过
- [x] 5.3 运行 `node .harness/gates/check.mjs`（同一 shell 设置 `JAVA_HOME`），确认 8/8 通过
- [x] 5.4 目检：默认显示 TOP8 网格；`/?city=beijing` 只显示北京景点；停后端后显示「暂无热门景点」且其余区块正常；运营卡片与热门帖子无回归
- [x] 5.5 在 `backend/` 提交并推送 `main`；在 `frontend/` 提交并推送 `main`
- [ ] 5.6 顶层提交两个子模块指针与 change 文档，运行 `openspec validate --all --strict` 确认通过

## Workflow follow-up

- 通过评审与目检后，使用 `openspec-archive-change` 归档本变更并同步 `homepage-top-attractions` 主规格。
