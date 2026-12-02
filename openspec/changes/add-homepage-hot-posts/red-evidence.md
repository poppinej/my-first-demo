# RED 证据

本文件保留每次「先失败」的真实输出，作为 TDD 纪律的凭证。

## 1. 后端目录单元（任务 1.1）

命令：`mvn -f backend/pom.xml test -Dtest=HotPostCatalogTest`（JAVA_HOME=D:\coder\jdk\graalvm17）

结果：ExitCode 1，测试源码编译失败。

```text
[ERROR] COMPILATION ERROR :
[ERROR] /D:/sdd-project/my-first-project/backend/src/test/java/com/learn/app/config/HotPostCatalogTest.java:[8,32] 找不到符号
[ERROR] /D:/sdd-project/my-first-project/backend/src/test/java/com/learn/app/config/HotPostCatalogTest.java:[27,13] 找不到符号
  符号:   类 HotPostCatalog
  位置: 类 com.learn.app.config.HotPostCatalogTest
[ERROR] /D:/sdd-project/my-first-project/backend/src/test/java/com/learn/app/config/HotPostCatalogTest.java:[28,20] 找不到符号
  符号:   类 HotPostCatalog
[ERROR] /D:/sdd-project/my-first-project/backend/src/test/java/com/learn/app/controller/PostSummaryDTO ...
[ERROR] /D:/sdd-project/my-first-project/backend/src/main/java/com/learn/app/config/HotPostConfig ...
```

原因：测试引用的 `HotPostCatalog` / `HotPostConfig` / `PostSummaryDTO` 尚未创建。

## 2. 后端端点（任务 2.2）

命令：`mvn -f backend/pom.xml test -Dtest=HomeControllerTest`

结果：Tests run 5, Failures 4（端点尚未实现，返回 404）。

```text
[ERROR] Tests run: 5, Failures: 4, Errors: 0, Skipped: 0
java.lang.AssertionError: Status expected:<400> but was:<404>
java.lang.AssertionError: Status expected:<400> but was:<404>
java.lang.AssertionError: Status expected:<200> but was:<404>
java.lang.AssertionError: Status expected:<200> but was:<404>
[ERROR]   HomeControllerTest.filtersHotPostsByCity:83 Status expected:<200> but was:<404>
[ERROR]   HomeControllerTest.listsDefaultHotPosts:64 Status expected:<200> but was:<404>
```

## 3. 前端取数与视图（任务 3.1–3.3）

命令：`npm --prefix frontend run test:unit -- lib/api.test.ts components/home/hot-posts-view.test.tsx components/home/hot-posts.test.tsx`

结果：Test Files 3 failed，Tests 2 failed | 7 passed。

```text
Error: Failed to resolve import "./hot-posts" from "components/home/hot-posts.test.tsx". Does the file exist?
Error: Failed to resolve import "./hot-posts-view" from "components/home/hot-posts-view.test.tsx". Does the file exist?
FAIL  lib/api.test.ts > getHotPosts > 解包统一响应体，并在参数存在时拼入查询串
TypeError: getHotPosts is not a function
FAIL  lib/api.test.ts > getHotPosts > 无参数时不拼接空查询参数
TypeError: getHotPosts is not a function
```

原因：`getHotPosts` 未导出，`hot-posts-view.tsx` 与 `hot-posts.tsx` 尚未创建。
