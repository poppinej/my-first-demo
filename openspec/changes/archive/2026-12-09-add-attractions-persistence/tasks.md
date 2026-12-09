# Tasks

## 1. 持久层测试先行（RED）

- [x] 1.1 新建 `backend/src/test/java/com/learn/app/repository/JpaAttractionStoreTest.java`：覆盖可见性与过滤用例（published 可见、draft/archived 不可见且不占 `limit` 名额、软删除不可见、`city` slug 精确过滤、`topic` 过滤、城市不存在返回空），沿用 `support/DatabaseResetExtension`；运行 `mvn -f backend/pom.xml test -Dtest=JpaAttractionStoreTest`，保留编译失败/用例失败的 RED 证据
- [x] 1.2 同文件补充排序与种子用例：评分降序 + id 升序稳定、`limit` 裁剪、迁移后种子 5 城市 / 10 景点且首期字段非空（`name_en` 除外）、每条景点 `city_id` 都能解析到城市；确认仍为 RED

## 2. 实体、迁移与读取实现（GREEN）

- [x] 2.1 新增 `entity/CityEntity.java`、`entity/CityStatus.java`、`entity/AttractionEntity.java`、`entity/AttractionStatus.java`、`entity/AttractionTopic.java` 与三个 `AttributeConverter`（城市状态 / 景点状态 / 景点主题，小写码值，沿用 `PostStatus` 先例，实体继承 `BaseEntity`；规划时误写“两个”，实施修正为三个）；验证：`mvn -f backend/pom.xml -q -DskipTests compile` 通过
- [x] 2.2 新增 `backend/src/main/resources/db/migration/V4__create_cities_and_attractions.sql`：两表 DDL（`slug` 唯一、`city_id` 非空 + `idx_attractions_city_id`、CHECK 约束、`idx_attractions_list (status, deleted_at, rating)`、审计五列、无物理外键）；验证：测试上下文启动时 Flyway 执行 V4 成功且 `ddl-auto=validate` 通过（2026-12-09 实测；当时无种子，7 个用例全红），种子随 V5 补齐后整体转绿
- [x] 2.3 新增 `backend/src/main/resources/db/migration/V5__seed_cities_and_attractions.sql`：5 城市 + 10 景点（固定小 ID 段 1–9 / 101–199、中文内容、首期字段齐全、`cover_image_url` 沿用 `/attractions/attraction-N.jpg`，头部注释标注演示数据待运营替换）；验证：1.2 的种子计数与字段断言转绿
- [x] 2.4 新增 `repository/AttractionStore.java` 接口与 `repository/JpaAttractionStore.java`（JPQL join `cities`、`status='published' AND deleted_at IS NULL`、`ORDER BY rating DESC, id ASC`、`limit` 裁剪、返回既有 `AttractionSummaryDTO`）；验证：`JpaAttractionStoreTest` 全部转绿

## 3. 端点切换与旧资产清理

- [x] 3.1 更新 `backend/src/test/java/com/learn/app/controller/HomeControllerTest.java`：移除 `app.attractions.location` 测试属性，景点断言改为测试库种子驱动（TOP8 排序、字段集合、城市/主题过滤），先运行确认 RED（实施记录：移除夹具后旧 `attractions.json` 主数据与种子内容一致，首跑全绿；先删主数据后拿到真正的 RED：2 个景点用例 `$.data` 为空）
- [x] 3.2 修改 `backend/src/main/java/com/learn/app/controller/HomeController.java` 依赖为 `AttractionStore`，参数绑定与 `@Validated` 校验保持不变；验证：`mvn -f backend/pom.xml test -Dtest=HomeControllerTest` 绿（9/9 通过）
- [x] 3.3 删除 `config/AttractionCatalog.java`、`config/AttractionCatalogTest.java`、`resources/attractions.json`（另一并删除 `config/AttractionConfig.java` 与测试夹具 `attractions-test.json`，它们只服务于旧 JSON 目录）；验证：`mvn -f backend/pom.xml test` 全绿（349/349），`grep -r "AttractionCatalog\|attractions.json" backend/src` 无残留引用

## 4. 契约与集成验证

- [x] 4.1 运行 `mvn -f backend/pom.xml test -Dtest=ApiContractSnapshotTest`：契约快照必须无变化（实测 1/1 通过，无变更）
- [x] 4.2 启动 dev 后端实测 `GET /api/home/attractions`：返回 8 条且评分降序；`?city=beijing` 全为北京；`?city=hangzhou` 命中杭州西湖；`?topic=food` 命中成都火锅一条街；保留响应摘要作为验证证据（证据：`.tmp-verify/api-attractions-verify.log`，default=8、beijing=3、hangzhou=1、food=1、atlantis=0）
- [x] 4.3 运行 `npm --prefix frontend run test:unit`：首页景点区块相关测试全绿（前端零改动验证；实测 81 个文件 / 505 个用例全通过）

## 5. 门禁与规格校验

- [x] 5.1 运行 `node .harness/gates/check.mjs`：全部阶段通过、退出码 0（经 `.tmp-verify/run-gate.ps1 -Full` 注入 JDK 17 与数据库变量执行；首跑 spotless 格式违规，`spotless:apply` 后通过；证据：`.tmp-verify/gate-attractions.log`）
- [x] 5.2 运行 `openspec validate --all --strict`：既有 29 个规格与本 change 全部通过（30 passed / 0 failed）

## 6. 归档前评审修复

- [x] 6.1 代码评审无 Critical / High；按 Medium 将 `specs/attractions-catalog/spec.md` 中「未引用城市的景点 MUST 被拒绝」改写为可验证表述（种子景点可解析所属城市；写入路径引用校验随后续写入 API 交付），并同步 `design.md` 注明 `slug` 正则 CHECK 在 ai_ci collation 下只防格式不防大写（Low）
- [x] 6.2 低风险修复：城市 slug 子查询补 `c.deletedAt IS NULL`；`JpaAttractionStoreTest` 同分排序改用 id=90（小于种子同分段，真正反证 `id ASC`）并补未知主题返回空用例；`HomeControllerTest` 补 `?topic=food` 命中与未知主题 `?topic=shopping` 空数组用例；验证：两测试类 17/17 通过，`run-gate.ps1 -Full` exit=0（spotless:apply 后）

## Workflow follow-up

- 在 `backend/` 子仓库提交并推送 `main`，提交信息说明动机；顶层更新子模块指针并提交（附本 change 文档）
- 评审无 Critical / High 后运行 `openspec archive add-attractions-persistence` 归档并按 DoD 复查
