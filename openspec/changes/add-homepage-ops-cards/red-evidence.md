# RED 证据（add-homepage-ops-cards）

记录「测试先失败」的原始输出，供 DoD「新增行为有先失败过的测试」核对。

## 1. 后端：`OpsCardCatalogTest`

命令：

```powershell
$env:JAVA_HOME='D:\coder\jdk\graalvm17'
mvn -f backend/pom.xml test -Dtest=OpsCardCatalogTest
```

结果：`BUILD FAILURE`，测试编译失败（被测类尚不存在）。

```text
[ERROR] COMPILATION ERROR :
[ERROR] .../config/OpsCardCatalogTest.java:[6,32] 找不到符号
  符号:   类 OpsCardDTO
[ERROR] .../config/OpsCardCatalogTest.java:[17,13] 找不到符号
  符号:   类 OpsCardCatalog
[ERROR] .../config/OpsCardCatalogTest.java:[36,9] 找不到符号
  符号:   类 OpsCardCatalog
[ERROR] .../config/OpsCardCatalogTest.java:[43,47] 找不到符号
  符号:   变量 OpsCardDTO
[INFO] 9 errors
[INFO] BUILD FAILURE
```

## 2. 后端：`HomeControllerTest`

命令：

```powershell
$env:JAVA_HOME='D:\coder\jdk\graalvm17'
mvn -f backend/pom.xml test -Dtest=HomeControllerTest
```

结果：`BUILD FAILURE` — 该测试本身可编译，但同一测试源码集里的 `OpsCardCatalogTest` 引用了尚不存在的 `OpsCardCatalog` / `OpsCardDTO`，整批测试编译被阻断，`HomeControllerTest` 未执行。

```text
[ERROR] COMPILATION ERROR :
[INFO] BUILD FAILURE
```

补充证据：任务 2.1 落地 `OpsCardCatalog` / `OpsCardDTO` 后、`HomeController` 创建之前，单独复跑 `HomeControllerTest` 取得端点缺失的真实失败（见下节）。

真实失败（2.1 已落地 Catalog/DTO、Controller 尚未创建时复跑）：

```text
[ERROR] com.learn.app.controller.HomeControllerTest.listsActiveOpsCards <<< FAILURE!
java.lang.AssertionError: Status expected:<200> but was:<404>
[ERROR] Tests run: 1, Failures: 1, Errors: 0, Skipped: 0
[INFO] BUILD FAILURE
```

失败原因：`GET /api/home/ops-cards` 尚无控制器映射，未返回统一响应体。

## 3. 前端：`ops-cards-view.test.tsx` 与 `ops-cards.test.tsx`

命令：

```powershell
npm --prefix frontend run test:unit -- ops-cards
```

结果：2 个测试文件均无法解析被测组件（组件尚不存在）。

```text
FAIL  components/home/ops-cards-view.test.tsx
Error: Failed to resolve import "./ops-cards-view" from "components/home/ops-cards-view.test.tsx". Does the file exist?
FAIL  components/home/ops-cards.test.tsx
Error: Failed to resolve import "./ops-cards" from "components/home/ops-cards.test.tsx". Does the file exist?
Test Files  2 failed (2)
     Tests  no tests
```

## 4. 前端：`lib/api.test.ts` 新增 `getOpsCards` 用例

命令：

```powershell
npm --prefix frontend run test:unit -- api
```

结果：`getOpsCards` 尚未导出，新用例失败，其余 6 个既有用例通过。

```text
FAIL  lib/api.test.ts > getOpsCards > 解包统一响应体并请求精确路径，不携带筛选参数
TypeError: getOpsCards is not a function
Test Files  1 failed (1)
     Tests  1 failed | 6 passed (7)
```

