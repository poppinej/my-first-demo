# RED 证据

本文件保留每次「先失败」的真实输出，作为 TDD 纪律的凭证。

## 1. 后端目录单元（任务 1.1）

命令：`mvn -f backend/pom.xml test -Dtest=AttractionCatalogTest`（JAVA_HOME=D:\coder\jdk\graalvm17）

结果：ExitCode 1，测试源码编译失败。

```text
[ERROR] COMPILATION ERROR :
[ERROR] .../AttractionCatalogTest.java:[7,32] 找不到符号
[ERROR] .../AttractionCatalogTest.java:[19,13] 找不到符号
  符号:   类 AttractionCatalog
[ERROR] .../AttractionCatalogTest.java:[20,20] 找不到符号
  符号:   类 AttractionCatalog
[ERROR] .../AttractionCatalogTest.java:[39,9] 找不到符号
  符号:   类 AttractionCatalog
```

原因：测试引用的 `AttractionCatalog` / `AttractionConfig` / `AttractionSummaryDTO` 尚未创建。

## 2. 后端端点契约（任务 2.2）

命令：`mvn -f backend/pom.xml test -Dtest=HomeControllerTest`（JAVA_HOME=D:\coder\jdk\graalvm17）

结果：`Tests run: 9, Failures: 4`——新增 4 个用例全部因 `GET /api/home/attractions` 不存在返回 404；既有 5 个用例仍通过。

```text
MockHttpServletResponse:
           Status = 404
MockHttpServletResponse:
           Status = 404
MockHttpServletResponse:
           Status = 404
MockHttpServletResponse:
           Status = 404
[ERROR] Tests run: 9, Failures: 4, Errors: 0, Skipped: 0
[ERROR]   HomeControllerTest.filtersAttractionsByCity:144 Status expected:<200> but was:<404>
[ERROR]   HomeControllerTest.listsDefaultAttractions:125 Status expected:<200> but was:<404>
[ERROR]   HomeControllerTest.rejectsInvalidAttractionCityPattern:169 Status expected:<400> but was:<404>
[ERROR]   HomeControllerTest.rejectsOutOfRangeAttractionLimit:159 Status expected:<400> but was:<404>
```

原因：`HomeController` 尚未暴露 `/attractions` 端点，参数校验也随之缺失。

## 3. 前端网格视图（任务 3.1）

命令：`npm --prefix frontend run test:unit -- components/home/top-attractions-view.test.tsx`

结果：ExitCode 1，测试文件无法加载。

```text
FAIL  components/home/top-attractions-view.test.tsx [ components/home/top-attractions-view.test.tsx ]
Error: Failed to resolve import "./top-attractions-view" from "components/home/top-attractions-view.test.tsx". Does the file exist?
 Test Files  1 failed (1)
      Tests  no tests
```

原因：`TopAttractionsView` 组件与 `AttractionSummary` 类型尚未创建。

## 4. 前端取数与装配（任务 4.1–4.2）

命令：`npm --prefix frontend run test:unit -- lib/api.test.ts components/home/top-attractions.test.tsx`

结果：`2 failed | 9 passed`——`getAttractions` 未导出、`TopAttractions` 模块缺失；既有 9 个用例仍通过。

```text
FAIL  components/home/top-attractions.test.tsx [ components/home/top-attractions.test.tsx ]
Error: Failed to resolve import "./top-attractions" from "components/home/top-attractions.test.tsx". Does the file exist?
FAIL  lib/api.test.ts > getAttractions > 解包统一响应体，并在参数存在时拼入查询串
TypeError: getAttractions is not a function
FAIL  lib/api.test.ts > getAttractions > 无参数时不拼接空查询参数
TypeError: getAttractions is not a function
 Test Files  2 failed (2)
      Tests  2 failed | 9 passed (11)
```

原因：`lib/api.ts` 尚无 `getAttractions`，服务端取数组件尚未创建。
