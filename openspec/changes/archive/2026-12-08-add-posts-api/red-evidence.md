# RED 证据

按 `tasks.md` 的分组顺序记录「实现之前失败过」的原始输出。命令均在仓库根目录执行，`JAVA_HOME` 指向 JDK 17。

## 1. 错误码与全局异常出口

### 1.1 `ErrorCode.POST_FORBIDDEN` 尚不存在

命令：`mvn -f backend/pom.xml clean test -Dtest=GlobalExceptionHandlerTest`

```
[ERROR] COMPILATION ERROR :
[ERROR] .../backend/src/test/java/com/learn/app/support/ProbeController.java:[48,46] 找不到符号
  符号:   变量 POST_FORBIDDEN
  位置: 类 com.learn.app.common.ErrorCode
[INFO] 1 error
[INFO] BUILD FAILURE
```

修复后：`Tests run: 11, Failures: 0, Errors: 0, Skipped: 0` / `BUILD SUCCESS`。

### 1.3 字段级错误未按 DTO 组件声明顺序排列

探针 record 的声明顺序为 `title -> content -> status`，请求 `{}` 使三者同时失败。

命令：`mvn -f backend/pom.xml test -Dtest=GlobalExceptionHandlerTest`

```
Body = {"code":40000,"message":"参数不合法","data":{"fields":[
  {"field":"status","message":"status 不能为空"},
  {"field":"content","message":"content 不能为空"},
  {"field":"title","message":"title 不能为空"}]}}

java.lang.AssertionError: JSON path "$.data.fields[0].field" expected:<title> but was:<status>
[ERROR]   GlobalExceptionHandlerTest.fieldErrorsFollowDeclarationOrder:119
[ERROR] Tests run: 12, Failures: 1, Errors: 0, Skipped: 0
```

校验器对 record 返回的是**倒序**，与组件声明顺序相反；`handleMethodArgumentNotValid` 未做排序。

修复后：`Tests run: 16, Failures: 0, Errors: 0, Skipped: 0`（含 `AuthControllerConstraintTest` 4 例）。

## 2. 实体与存储

### 2.1 存储层尚不存在

命令：`mvn -f backend/pom.xml test -Dtest=InMemoryPostStoreTest`

```
[ERROR] .../InMemoryPostStoreTest.java:[6,28] 程序包 com.learn.app.entity 不存在
[ERROR] .../InMemoryPostStoreTest.java:[22,13] 找不到符号
  符号:   类 InMemoryPostStore
[ERROR] .../InMemoryPostStoreTest.java:[148,13] 找不到符号
  符号:   类 PostEntity
[INFO] BUILD FAILURE
```

修复后：`Tests run: 9, Failures: 0, Errors: 0, Skipped: 0` / `BUILD SUCCESS`。

## 3. 请求 DTO 与字段约束

### 3.3 请求 DTO 尚不存在

命令：`mvn -f backend/pom.xml test -Dtest=PostRequestValidationTest`

```
[ERROR] .../dto/PostRequestValidationTest.java:[106,13] 找不到符号
[ERROR] .../dto/PostRequestValidationTest.java:[85,24] 找不到符号
[ERROR] .../dto/PostRequestValidationTest.java:[96,38] 找不到符号
[INFO] BUILD FAILURE
```

修复后：`Tests run: 7, Failures: 0, Errors: 0, Skipped: 0` / `BUILD SUCCESS`。

## 4. 服务层

### 4.1 服务层创建路径尚不存在

命令：`mvn -f backend/pom.xml clean test -Dtest=PostServiceTest`

```
[ERROR] .../service/PostServiceTest.java:[6,25] 找不到符号
  符号:   类 PostDetailResponse
  位置: 程序包 com.learn.app.dto
[ERROR] .../service/PostServiceTest.java:[22,13] 找不到符号
  符号:   类 PostService
  位置: 类 com.learn.app.service.PostServiceTest
[INFO] BUILD FAILURE
```

修复后：`Tests run: 3, Failures: 0, Errors: 0, Skipped: 0` / `BUILD SUCCESS`。

### 4.3 编辑路径尚不存在

命令：`mvn -f backend/pom.xml clean test -Dtest=PostServiceTest`

```
[ERROR] .../service/PostServiceTest.java:[87,24] 找不到符号
  符号:   方法 update(long,com.learn.app.dto.PostUpdateRequest,java.lang.String)
  位置: 类型为com.learn.app.service.PostService的变量 service
[INFO] BUILD FAILURE
```

> 首次运行曾出现假失败（`java.lang.NoClassDefFoundError: MutableClock`，因增量编译判定 `Nothing to compile` 而跳过测试类重编）；上表为 `clean test` 后的权威 RED。此后 RED / GREEN 验证一律用 `clean test`。

修复后：`Tests run: 9, Failures: 0, Errors: 0, Skipped: 0` / `BUILD SUCCESS`。

### 4.5 删除路径尚不存在

命令：`mvn -f backend/pom.xml clean test -Dtest=PostServiceTest`

```
[ERROR] .../service/PostServiceTest.java:[205,16] 找不到符号
  符号:   方法 delete(long,java.lang.String)
  位置: 类型为com.learn.app.service.PostService的变量 service
[INFO] BUILD FAILURE
```

修复后：`Tests run: 13, Failures: 0, Errors: 0, Skipped: 0` / `BUILD SUCCESS`。

### 4.7 / 4.9 详情与列表路径尚不存在

一次运行同时覆盖两组用例（详情 5 例 + 列表 4 例）。

命令：`mvn -f backend/pom.xml clean test -Dtest=PostServiceTest`

```
[ERROR] .../service/PostServiceTest.java:[286,42] 找不到符号
  符号:   方法 read(long,java.util.Optional<java.lang.String>)
[ERROR] .../service/PostServiceTest.java:[340,40] 找不到符号
  符号:   方法 list(int,int,<nulltype>)
[ERROR] .../service/PostServiceTest.java:[371,40] 找不到符号
  符号:   方法 list(int,int,java.lang.String)
[INFO] BUILD FAILURE
```

修复后：`Tests run: 22, Failures: 0, Errors: 0, Skipped: 0` / `BUILD SUCCESS`。

## 5. 控制器与契约

### 5.1 帖子端点尚不存在

命令：`mvn -f backend/pom.xml clean test -Dtest=PostControllerTest`

```
[ERROR] Tests run: 1, Failures: 1, Errors: 0, Skipped: 0
java.lang.AssertionError: Status expected:<200> but was:<404>
[ERROR]   PostControllerTest.listsEmptyPage:55 Status expected:<200> but was:<404>
```

修复后：`Tests run: 1, Failures: 0, Errors: 0, Skipped: 0` / `BUILD SUCCESS`。

### 5.3 路径标识类型不匹配未落成字段级错误

新增状态码矩阵（共 12 例）后，只有非数字标识一例失败：

命令：`mvn -f backend/pom.xml clean test -Dtest=PostControllerTest`

```
[ERROR] PostControllerTest.nonNumericIdIs400:202
java.lang.AssertionError:
Expecting actual:
  "{"code":40000,"message":"参数不合法","data":null}"
to contain:
  ""field":"id""
[ERROR] Tests run: 12, Failures: 1, Errors: 0, Skipped: 0
```

`MethodArgumentTypeMismatchException` 落到了通用 4xx 映射，`data` 为 `null`，与 spec「`data.fields` 含 `id`」不符。

修复后：`Tests run: 12, Failures: 0, Errors: 0, Skipped: 0` / `BUILD SUCCESS`。

### 5.4 / 5.5 响应形状与字段顺序

形状与排序断言一次通过（`Tests run: 15, Failures: 0, Errors: 0`）：`ApiResponse` 已是恰三键信封，标识在 DTO 层已字符串化，字段顺序由 1.4 的排序实现保证。
