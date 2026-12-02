# Tasks

## 1. 后端数据集与目录

- [x] 1.1 新建 `backend/src/test/java/com/learn/app/config/HotPostCatalogTest.java`：用固定 `Clock` + `ByteArrayResource` 构造目录，覆盖近 7 日窗口过滤、热度降序与次级顺序、`limit` 裁剪、city/topic 过滤、空数据集、非法 `source` fail-fast；运行 `mvn -f backend/pom.xml test -Dtest=HotPostCatalogTest` 确认 RED（编译失败）
- [x] 1.2 新建 `backend/src/main/java/com/learn/app/config/HotPostConfig.java`、`controller/PostSummaryDTO.java`、`config/HotPostCatalog.java`、`config/ClockConfig.java`（默认 `Clock.systemUTC()`）；复跑 1.1 测试确认 GREEN
- [x] 1.3 新建 `backend/src/main/resources/hot-posts.json`：演示数据集 6 条（含 1 条发布时间在 7 日窗口外、覆盖多城市/主题），运行 1.1 测试与 `mvn -f backend/pom.xml test` 确认无回归

## 2. 后端端点与参数校验

- [x] 2.1 新建 `backend/src/test/resources/hot-posts-test.json`：固定日期数据集（含窗口外条目），供 MockMvc 用例稳定断言
- [x] 2.2 扩展 `backend/src/test/java/com/learn/app/controller/HomeControllerTest.java`：加 `@TestPropertySource` 指向测试数据集与 `@TestConfiguration` 提供 `@Primary` 固定 `Clock`；新增用例（默认 TOP5 结构与字段边界、`city` 过滤、无匹配返回 `[]`、`limit=999`/`days=0`/`city=Not_A_City` 均 400 + 40000）；运行确认 RED（端点 404）
- [x] 2.3 修改 `backend/src/main/java/com/learn/app/controller/HomeController.java`：`@Validated` + `hotPosts(days, limit, city, topic)` 方法（默认值、`@Min/@Max/@Pattern`），委托目录过滤；复跑 2.2 确认成功路径用例 GREEN
- [x] 2.4 修改 `backend/src/main/java/com/learn/app/common/GlobalExceptionHandler.java`：新增 `ConstraintViolationException` 处理器映射 400 + `code=40000`；复跑 2.2 确认越界/非法标识用例 GREEN
- [x] 2.5 运行 `mvn -f backend/pom.xml spotless:apply` 与 `spotless:check`，确认格式通过

## 3. 前端取数、视图与装配

- [x] 3.1 在 `frontend/lib/api.test.ts` 追加 `getHotPosts` 用例：带 city/topic 时 URL 含对应查询参数、无参时不出现 `city=`/`topic=` 空参数；运行 `npm --prefix frontend run test:unit -- lib/api.test.ts` 确认 RED
- [x] 3.2 新建 `frontend/components/home/hot-posts-view.test.tsx`：渲染 5 行（标题/来源/热度）、行链接 `target`/`rel`/`aria-label`、空数组显示「暂无热门帖子」、长标题换行类；运行确认 RED（模块不存在）
- [x] 3.3 新建 `frontend/components/home/hot-posts.test.tsx`：mock `@/lib/api`，覆盖成功渲染、空数组显示空态、请求失败显示空态；运行确认 RED
- [x] 3.4 修改 `frontend/lib/api.ts`（新增 `HotPostSummary` 与 `getHotPosts`），新建 `frontend/components/home/hot-posts-view.tsx` 与 `hot-posts.tsx`（try 只包 `await`）；运行 3.1–3.3 用例确认 GREEN
- [x] 3.5 修改 `frontend/app/page.tsx` 为 async 读取 `searchParams` 并传给 `HotPosts`，确认 `npm --prefix frontend run typecheck` 与 `npm --prefix frontend run lint` 通过

## 4. 全量验证与目检

- [x] 4.1 运行 `mvn -f backend/pom.xml test`（JDK 17）确认后端全量通过，并复跑 `spotless:check`
- [x] 4.2 运行 `npm --prefix frontend run test:unit`、`typecheck`、`lint`、`build`，再对改动文件执行 prettier 后复跑，确认全部通过
- [x] 4.3 运行 `node .harness/gates/check.mjs`，确认退出码 0
- [x] 4.4 目检：首页默认显示 TOP5 且图片/文字正常；`/?city=chengdu` 触发带参过滤；停后端后区块显示「暂无热门帖子」且其余区块正常；运营卡片与 `/api/health` 无回归

## 5. 提交与指针

- [x] 5.1 在 `backend/` 提交本单元改动并推送 `main`
- [x] 5.2 在 `frontend/` 提交本单元改动并推送 `main`
- [x] 5.3 顶层提交两个子模块指针与 change 文档，运行 `openspec validate --all --strict` 确认通过

## Workflow follow-up

- 通过评审与目检后，使用 `openspec-archive-change` 归档本变更并同步 `homepage-hot-posts` 主规格。
