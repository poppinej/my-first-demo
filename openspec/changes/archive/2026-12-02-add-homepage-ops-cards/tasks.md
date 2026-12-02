# Tasks

## 1. RED：后端测试先行

- [x] 1.1 新建 `backend/src/test/java/com/learn/app/config/OpsCardCatalogTest.java`：用 `ByteArrayResource` 构造 4 组配置，覆盖按 `sortOrder` 升序、5 条裁到 3 条、`hidden` 过滤、空数组返回空列表；运行 `mvn -f backend/pom.xml test -Dtest=OpsCardCatalogTest` 确认失败（Catalog 不存在）
- [x] 1.2 新建 `backend/src/test/java/com/learn/app/controller/HomeControllerTest.java`：MockMvc 断言 `GET /api/home/ops-cards` 返回 200、`code=0`、`data` 长度 3、单条字段集合为 `id/title/imageUrl/linkUrl` 且不含 `status`/`sortOrder`；运行 `mvn -f backend/pom.xml test -Dtest=HomeControllerTest` 确认失败
- [x] 1.3 把两段失败输出摘录到 `openspec/changes/add-homepage-ops-cards/red-evidence.md`

## 2. GREEN：后端实现

- [x] 2.1 新建 `backend/src/main/java/com/learn/app/config/OpsCardConfig.java`（内部配置 record：`id/title/imageUrl/linkUrl/status/sortOrder`）与 `config/OpsCardCatalog.java`（构造时用 `ObjectMapper` 读 `classpath:ops-cards.json`，可被 `app.ops-cards.location` 覆盖；缺失→空列表，解析失败→`IllegalStateException`；过滤 active、升序、限 3、转 DTO）；复跑 `OpsCardCatalogTest` 转绿
- [x] 2.2 新建 `backend/src/main/java/com/learn/app/controller/OpsCardDTO.java` 与 `controller/HomeController.java`，并新增 `backend/src/main/resources/ops-cards.json`（3 条 active、`sortOrder` 为 2/1/3，另有 1 条 `hidden` 用于验证过滤）；复跑 `HomeControllerTest` 转绿
- [x] 2.3 运行 `mvn -f backend/pom.xml test` 确认后端全量无回归

## 3. RED：前端测试先行

- [x] 3.1 新建 `frontend/components/home/ops-cards-view.test.tsx`：渲染 3 张卡的标题/外链/`target="_blank"`/`rel`/可访问名称、空数组 `container` 为空、根节点含 `grid-cols-1` 与 `md:grid-cols-3`、图片 `error` 后出现 `ops-card-image-fallback` 且标题链接仍在；运行 `npm --prefix frontend run test:unit -- ops-cards-view` 确认失败
- [x] 3.2 新建 `frontend/components/home/ops-cards.test.tsx`：`vi.mock('@/lib/api')`，成功时返回可渲染内容、空数组返回 `null`、`getOpsCards` reject 返回 `null`；运行 `npm --prefix frontend run test:unit -- ops-cards` 确认失败
- [x] 3.3 在 `frontend/lib/api.test.ts` 追加 `getOpsCards` 用例：解包 `data`，请求 URL 精确为 `${BACKEND_URL}/api/home/ops-cards` 且不含 `city`/`topic`；运行确认失败
- [x] 3.4 把失败输出摘录追加到 `openspec/changes/add-homepage-ops-cards/red-evidence.md`

## 4. GREEN：前端实现

- [x] 4.1 在 `frontend/lib/api.ts` 增加 `OpsCard` 类型与 `getOpsCards()`（`request<OpsCard[]>('/api/home/ops-cards')`）；复跑 `npm --prefix frontend run test:unit -- api` 转绿
- [x] 4.2 新建 `frontend/components/home/ops-card-image.tsx`（`'use client'`、`next/image fill`、`onError` 渲染 `data-testid="ops-card-image-fallback"` 色块）与 `components/home/ops-cards-view.tsx`（空数组返回 `null`；单列 `md:grid-cols-3`；整卡 `<a target="_blank" rel="noopener noreferrer">` + `Card`）；复跑 `ops-cards-view` 用例转绿
- [x] 4.3 新建 `frontend/components/home/ops-cards.tsx`（async server component，`try/catch` 调 `getOpsCards`，失败返回 `null`），并在 `frontend/app/page.tsx` 传入 `opsCards={<OpsCards />}`；复跑 `ops-cards` 用例转绿
- [x] 4.4 准备 `frontend/public/ops/ops-card-spring.jpg`、`ops-card-summer.jpg`、`ops-card-autumn.jpg` 三张 16:9 图片（优先用 ImageGen 生成；不可用时复制 `public/hero-bg.jpg` 作为占位）
- [x] 4.5 运行 `npm --prefix frontend run test:unit` 与 `npm --prefix frontend run typecheck` 确认全量无回归

## 5. 全量验证与人工检查点

- [x] 5.1 运行 `npm --prefix frontend run lint`、`npm --prefix frontend run build`、`mvn -f backend/pom.xml -q spotless:check` 确认通过
- [x] 5.2 运行 `node .harness/gates/check.mjs` 确认退出码为 0
- [x] 5.3 人工目检（B1 ops-cards 检查点）：首页运营卡区块渲染 3 张卡（标题/图片/外链新标签）；移动宽度单列、桌面多列；卡片键盘可聚焦；后端停掉或配置为空时该区块无可见内容且首页其余区块正常；图片失败兜底；`/api/health` 与既有单元（HERO、平台导航、AI 助手、四插槽骨架）无回归

## 6. 提交与指针

- [x] 6.1 在 `backend/` 子仓库提交并推送 `main`：说明「首页运营卡片缺少数据端点，补静态配置驱动的 ops-cards 接口」，文件限定 `HomeController.java`、`OpsCardDTO.java`、`OpsCardCatalog.java`、`OpsCardConfig.java`、`ops-cards.json`、`OpsCardCatalogTest.java`、`HomeControllerTest.java`
- [x] 6.2 在 `frontend/` 子仓库提交并推送 `main`：说明「首页运营卡片插槽仍是骨架，补取数区块、图片兜底与静默降级」，文件限定 `ops-cards.tsx`、`ops-cards-view.tsx`、`ops-card-image.tsx` 及测试、`lib/api.ts`、`lib/api.test.ts`、`app/page.tsx`、`public/ops/*.jpg`
- [x] 6.3 顶层 `git add backend frontend openspec/changes/add-homepage-ops-cards` 提交两个子模块指针与 change 文档，运行 `openspec validate --all --strict` 确认通过

## Workflow follow-up

- 归档本 change 前先同步 `homepage-ops-cards` 主规格；归档后勾选状态保留在 `archive/`。
- 下一个单元按批次做 `hot-posts`：复用本 change 的 Catalog→Controller→server component→区块级降级模板；`top-attractions` 与 `hot-posts` 共用 controller，API 契约一次评审。
