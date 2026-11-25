# Design

## Context

现状见 `proposal.md - Why`，行为契约见 `specs/todo-list/spec.md`。与本设计相关的既有约束：

- 后端为 Spring Boot 3.4.4 单模块，包根 `com.learn.app`，`controller` 放 HTTP 入口、`common` 放统一响应与异常处理；已有 `ApiResponse<T>`、`ErrorCode`（`INVALID_PARAM 40000`、`NOT_FOUND 40400`、`INTERNAL_ERROR 50000`）、`BusinessException`、`FieldViolation` 与 `GlobalExceptionHandler`
- `GlobalExceptionHandler` 继承 `ResponseEntityExceptionHandler`，已把参数校验失败映射为 `40000` + `FieldViolation` 列表，把 MVC 标准异常（含路径参数类型不匹配）映射为 400/404
- 前端已有 `api/http.ts`（`request<T>` 解包 `{code, message, data}`、`ApiError` 归一化）与 `HomeView.vue` 的状态处理范式；路由只有 `/`
- 本次不引入新依赖，不接触数据库

## Goals / Non-Goals

**Goals:**

- 产出一套"增删改查 + 字段校验 + 错误码"的垂直切片，作为后续业务模块的参考实现
- 让所有异常路径（空标题、超长标题、空 PATCH、非法 id、不存在、非法 JSON、后端不可达）都有对应的可测试断言
- 前后端字段命名、时间格式与排序规则在一处固定，后续模块直接复用

**Non-Goals:**

- 不做持久化选型与数据迁移；不保证进程重启后数据保留（见规格"存储实现不受规格约束"）
- 不抽象通用分页、搜索、审计字段（`createdBy`/`version`），这些在出现第二个消费者时再抽
- 不为 todo 引入 Pinia store、状态缓存或请求队列

## 数据结构

字段命名前后端统一驼峰，时间统一 ISO-8601 UTC 字符串，所有载荷都包在既有 `{code, message, data}` 里。存储侧只有一个结构：`ConcurrentHashMap<Long, Todo>`，key 为 `id`。

### 待办对象：`model/Todo` / `dto/TodoResponse` / 前端 `TodoItem`

三者字段一一对应，`Todo` 为不可变 `record`，`TodoResponse` 由它直接映射，不再添加/隐去字段。

| 字段 | Java 类型 | JSON 类型 | TS 类型 | 可写入时机 | 约束 |
| --- | --- | --- | --- | --- | --- |
| id | `long` | number | `number` | 从不（只读） | 正整数，`AtomicLong` 从 1 自增，服务端生成 |
| title | `String` | string | `string` | POST、PATCH | 非 null；去首尾空格后长度 5–100；保留内部空格与中文 |
| completed | `boolean` | boolean | `boolean` | 仅 PATCH | POST 时即使传入也被忽略；缺省 `false` |
| tags | `List<String>` | string[] | `string[]` | POST、PATCH | 缺省 `[]`；规范化顺序：trim → 逐个 1–20（空白非法）→ 去重保序（大小写敏感）→ 去重后 ≤5 |
| priority | `int` | number | `TodoPriority` | POST、PATCH | 只能是 `0` 低 / `1` 中 / `2` 高，缺省 `0` |
| dueDate | `Instant`（可空） | string \| null | `string \| null` | POST、PATCH | 缺省 `null`；ISO-8601 UTC；允许早于当前时间；PATCH 可显式 `null` 清空 |
| createdAt | `Instant` | string | `string` | 从不（只读） | ISO-8601 UTC，如 `2026-11-25T08:30:00Z`；创建后不变 |
| updatedAt | `Instant` | string | `string` | 从不（只读） | 同格式；创建时等于 `createdAt`，每次 PATCH 成功后刷新 |

不在表内的字段（`ownerId`、`userId`、`description`、`reminderAt`、`parentId`）一律不出现，见规格「模块边界」。

### 请求体

`POST /api/todos` → `dto/TodoCreateRequest`：

| 字段 | 类型 | 必填 | 约束 | 违规输出 |
| --- | --- | --- | --- | --- |
| title | string | 是 | 去首尾空格后 5–100，非 null | 400 / `40000`，`data` 含 `{field:"title", message}` |
| tags | string[] | 否 | 缺省 `[]`；规范化后最多 5 个、每个 1–20 | 400 / `40000`，`data` 含 `field: tags` |
| priority | number | 否 | 缺省 `0`；只能 `0`/`1`/`2` | 400 / `40000`，`data` 含 `field: priority` |
| dueDate | string \| null | 否 | 缺省 `null`；合法 ISO-8601 UTC | 400 / `40000`，`data` 含 `field: dueDate` |
| 其他字段 | 任意 | 否 | 忽略，不报错 | — |

`PATCH /api/todos/{id}` → `dto/TodoPatchRequest`（全部字段可空，未提交即不修改）：

| 字段 | 类型 | 必填 | 约束 | 违规输出 |
| --- | --- | --- | --- | --- |
| title | string \| null | 否 | 提交时：去首尾空格后 5–100 | 400 / `40000`，`data` 含 `field: title` |
| completed | boolean \| null | 否 | 提交时必须为合法布尔 | 400 / `40000`，`data` 含 `field: completed` |
| tags | string[] \| null | 否 | 提交 `[]` 即清空；非空时按规范化规则校验 | 400 / `40000`，`data` 含 `field: tags` |
| priority | number \| null | 否 | `0` 是有效值，不被当成未提交 | 400 / `40000`，`data` 含 `field: priority` |
| dueDate | `Optional<Instant>` | 否 | 不传=不改；显式 `null`=`Optional.empty()`=清空；有值=设置 | 400 / `40000`，`data` 含 `field: dueDate` |
| 全部缺省 | — | — | 视为空对象 | 400 / `40000`，`message` 为「至少需要提交一个可更新字段」，`data` 为 `[]` |

### 响应载荷

| 场景 | HTTP | code | data 形状 |
| --- | --- | --- | --- |
| 创建成功 | 201 | 0 | `TodoResponse` |
| 列表 / 更新成功 | 200 | 0 | `TodoResponse[]` / `TodoResponse` |
| 删除成功 | 200 | 0 | `null` |
| 字段语义校验失败（空白、超长、空 PATCH） | 400 | 40000 | `[{field, message}]`（空 PATCH 为 `[]`） |
| 字段类型不符（`title: 123`、`completed: "yes"`） | 400 | 40000 | `[{field, message}]` |
| 请求体语法错误 | 400 | 40000 | `null` |
| 待办不存在 | 404 | 40400 | `null` |
| 未捕获异常 | 500 | 50000 | `null` |

### 载荷示例

```jsonc
// POST /api/todos 请求体
{ "title": "  买两斤牛奶  ", "tags": ["工作", " 工作 "], "priority": 2, "dueDate": "2026-12-01T09:00:00Z" }

// 201 响应：title 已去空格，tags 已去重
{
  "code": 0,
  "message": "ok",
  "data": {
    "id": 1,
    "title": "买两斤牛奶",
    "completed": false,
    "tags": ["工作"],
    "priority": 2,
    "dueDate": "2026-12-01T09:00:00Z",
    "createdAt": "2026-11-25T08:30:00Z",
    "updatedAt": "2026-11-25T08:30:00Z"
  }
}

// PATCH /api/todos/1 请求体：只改完成状态
{ "completed": true }

// PATCH /api/todos/1 请求体：清空截止时间同时清空标签
{ "dueDate": null, "tags": [] }

// 400 字段级错误
{
  "code": 40000,
  "message": "参数不合法",
  "data": [{ "field": "title", "message": "标题需 5–100 个字符" }]
}

// 404：PATCH / DELETE 的 id 不存在
{ "code": 40400, "message": "待办不存在", "data": null }

// DELETE /api/todos/1 成功
{ "code": 0, "message": "ok", "data": null }
```

前端类型固定写在 `frontend/src/api/todos.ts`，不使用下划线命名，也不对时间做二次格式化：

```ts
export type TodoPriority = 0 | 1 | 2

export interface TodoItem {
  id: number
  title: string
  completed: boolean
  tags: string[]
  priority: TodoPriority
  dueDate: string | null
  createdAt: string
  updatedAt: string
}

export interface TodoPatch {
  title?: string
  completed?: boolean
  tags?: string[]
  priority?: TodoPriority
  dueDate?: string | null
}
```

## Decisions

### D1 存储：进程内 `ConcurrentHashMap` + repository 接口

`TodoRepository` 定义为接口（`findAll`、`findById`、`save`、`deleteById`），实现 `InMemoryTodoRepository` 用 `ConcurrentHashMap<Long, Todo>`。

- 理由：本期只定接口契约；内存实现让 CRUD 与校验可用 `@SpringBootTest` 直接验证，不必先决定 schema；替换为 JPA/外部库时只换实现类，规格与控制器不动
- 否决：`JPA + H2`（需要 schema、迁移与连接配置，超出本期范围）；`List + synchronized`（写时全表复制、排序成本高，且易与排序规则耦合）

### D2 领域对象不可变，更新生成新实例

`Todo` 用 Java `record`（`id`、`title`、`completed`、`createdAt`、`updatedAt`），更新时 `todo.withTitle(...)` / `todo.withCompleted(...)` 返回新实例后写回 repository，`updatedAt` 由 service 赋值。

- 理由：避免可变对象在并发读下的可见性问题；`record` 与既有 `ApiResponse`、`FieldViolation` 风格一致
- 否决：可变 POJO + setter（需要额外防御性拷贝，且容易被 controller 直接改字段）

### D3 字段与时间格式

DTO 与领域对象使用 `Instant` 表示 `createdAt` / `updatedAt`，依赖 Spring Boot 默认的 Jackson 配置序列化为 ISO-8601 UTC 字符串（如 `2026-11-25T08:30:00Z`）。

- 理由：不写自定义序列化器，也不在 DTO 里用 `String` 手动格式化
- 风险控制：测试断言时间字段匹配 `^\d{4}-\d{2}-\d{2}T.*Z$`，防止后续改动 Jackson 配置时悄悄改变契约
- 否决：`LocalDateTime`（无时区语义，前端口径不一致）；自定义 `@JsonFormat`（多一处需要同步的配置）

### D4 校验入口：新增 `InvalidFieldException`，创建与更新共用

`TodoCreateRequest` 与 `TodoPatchRequest` 都不使用 `@NotBlank` / `@Size`：标题长度按"去首尾空格后"计算，注解只能校验原始值。所有字段语义校验集中在 `TodoService`（`normalizeTitle`、`normalizeTags`、`validatePriority`、`parseDueDate`、`requireAtLeastOneField`），失败时抛新增的 `common/InvalidFieldException(String message, List<FieldViolation> violations)`，并在 `GlobalExceptionHandler` 增加 handler 返回 `400` + `40000` + 自定义 `message` + `violations`。

- 理由：创建与更新复用同一套校验与同一错误出口，`data` 结构与既有 `MethodArgumentNotValidException` 路径完全一致；空对象场景可在 `message` 里给出"至少需要提交一个可更新字段"
- 否决：在 controller 里直接构造 `ResponseEntity` 返回错误（错误结构会分散到各控制器）；为 PATCH 单独造一个错误码（违反"不新增错误码段"）；给 DTO 加 `@NotBlank`（无法区分"未提交"与"提交空值"，且与 trim 语义冲突）
- 兼容性：只新增异常类型与处理方法，既有 `MethodArgumentNotValidException` 路径不变（`ProbeController` 仍走它），`api-convention` 要求不变

### D5 id 与排序

`id` 由 `AtomicLong` 自增生成（从 1 开始）；列表排序在 service 完成：`createdAt` 倒序，相等时 `id` 倒序。

- 理由：单实例单用户不需要分布式 id；显式排序不依赖 `ConcurrentHashMap` 的迭代顺序
- 否决：UUID（前端类型要改成 `string`，与"正整数 id"契约冲突）；依赖插入顺序（并发下不稳定）

### D6 HTTP 状态与错误码映射

| 情形 | HTTP | code | 出口 |
| --- | --- | --- | --- |
| 创建成功 | 201 | 0 | controller |
| 查询 / 更新 / 删除成功 | 200 | 0 | controller |
| 请求体语义校验失败（缺 title、空白、超长、空 PATCH） | 400 | 40000 | 新增 `InvalidFieldException` |
| 请求体字段类型不符（`title: 123`、`completed: "yes"`） | 400 | 40000 | 新增 `handleHttpMessageNotReadable` → `FieldViolation` |
| 请求体语法错误（非法 JSON） | 400 | 40000 | 同一 handler，定位不到字段时 `data` 为 `null` |
| 路径 `id` 非数字 | 400 | 40000 | 既有 `MethodArgumentTypeMismatchException` → `handleExceptionInternal` |
| 路径 `id` ≤ 0 | 400 | 40000 | controller 前置校验抛 `InvalidFieldException("id")` |
| 待办不存在（更新/删除） | 404 | 40400 | `BusinessException(ErrorCode.NOT_FOUND, "待办不存在")` |
| 未捕获异常 | 500 | 50000 | 既有兜底 handler |

### D7 前端结构与数据流

- `api/todos.ts`：`TodoItem` / `TodoPriority` 类型 + `listTodos()` / `createTodo(payload)` / `updateTodo(id, patch)` / `deleteTodo(id)`，全部复用 `request<T>`；同时导出 `PRIORITY_LABELS: Record<TodoPriority, string>`（0 低 / 1 中 / 2 高）与 `isNotFound(error)`（判断 `ApiError.code === 40400`）
- `views/TodoView.vue`：页面级 `ref` 持有 `items`、`loading`、`submitting`、`errorMessage` 与表单状态（title、priority、dueDate、tagsText），不引入 Pinia（无跨页共享需求）
- 交互策略：新增成功后清空全部表单字段并按接口返回结果刷新列表；勾选采用乐观更新 + 失败回滚到切换前状态；删除在接口成功后移除该条，失败保留并提示；标签输入框用逗号分隔字符串，提交时 `split(',')` 后交给后端规范化
- 展示策略：优先级用 `PRIORITY_LABELS` 渲染为文字，`dueDate` 以本地时区展示，未完成且已逾期时用 `el-tag type="danger"`；标签用 `el-tag` 列表展示
- 入口：`router/index.ts` 增加 `/todos` 懒加载路由，`App.vue` 增加一个指向 `/todos` 的导航链接，首页既有的后端状态展示保持不变（不修改 `frontend-shell` 的任何要求）
- 否决：为 todo 建 Pinia store（多一层间接、无共享收益）；在组件里直接调 axios（绕过既有解包与错误归一化）
- 否决：前端本地排序优先级/截止时间（列表顺序以后端返回为准，避免两端各有一套排序规则）

### D8 测试策略

- 后端：`TodoControllerTest`（`@SpringBootTest` + `MockMvc`，与 `HealthControllerTest` 同范式）覆盖上表每个分支，重点断言 `code`、`data` 字段名与 `FieldViolation.field`
- 前端：`TodoView.spec.ts` 用 `vi.mock` 替换 `api/todos`，覆盖加载、新增、勾选成功/失败回滚、删除成功/失败、空态、校验错误、后端不可达
- 先写测试（RED），再写实现（GREEN），失败输出记入本文件"验证记录"

### D9 字段类型错误的字段名来源

问题：`{"title":123}` 默认会被 Jackson 强制转换为字符串 `"123"` 并创建成功；`{"completed":"yes"}` 则在反序列化阶段就抛 `HttpMessageNotReadableException`，`data` 里拿不到字段名，与规格「`data` 中指出出错字段」冲突。

方案：

- `backend/src/main/resources/application.yml` 增加 `spring.jackson.mapper.allow-coercion-of-scalars: false`，禁止数字→字符串等标量强制转换
- `GlobalExceptionHandler` 重写 `handleHttpMessageNotReadable`：从 `JsonMappingException.getPath()` 取字段名生成 `FieldViolation` 后返回 400 / `40000`；语法错误（`JsonParseException`）无路径时返回 `data: null`
- 测试：`GlobalExceptionHandlerTest` 增加类型不符用例，`TodoControllerTest` 覆盖 `title: 123` 与 `completed: "yes"`

- 理由：字段名只能从反序列化异常里拿到，晚于 Bean Validation；关闭强制转换后「类型不符」才成为稳定可判定的契约
- 否决：把 PATCH 字段声明为 `Object` 手动判型（绕开 Jackson，校验散落）；放宽规格为「类型错误不返回字段名」（与已批准规格冲突，异常路径覆盖会缩水）
- 风险：全局关闭标量转换后，任何接口传 `"1"` 给 number 字段都会 400；当前只有 todo 接口消费 JSON，影响可控

### D10 标签与优先级的表示

- `priority` 用 `int`（0 低 / 1 中 / 2 高），service 校验 `0 <= priority <= 2`，缺省 0；前端在 `api/todos.ts` 维护 `PRIORITY_LABELS` 常量表
- `tags` 用 `List<String>`，`normalizeTags` 顺序固定：trim → 逐个 1–20（空白即非法，不静默丢弃）→ 去重（保序、大小写敏感）→ 去重后 ≤ 5
- 理由：数值优先级序列化开销最小，映射只在一处；标签规范化顺序固定后，前后端与测试对"去重后 5 个"的口径一致
- 否决：枚举（增删档位都要改契约与前端）；标签库/字典（独立资源与 CRUD 超出本期）；大小写不敏感去重（英文标签会被意外合并）

### D11 dueDate 的三态语义

`TodoPatchRequest.dueDate` 用 `Optional<Instant>`：不传字段 → `null`（不修改）；显式 `"dueDate": null` → `Optional.empty()`（清空）；有值 → 设置为该时间。`tags` 与 `priority` 天然三态（不传为 `null`，`[]` 与 `0` 是有效值），无需包装。

- 理由：清空与"未提交"必须在 JSON 层面区分；`List` 与 `Integer` 本身能区分"缺省 null"与"空数组/0"，只有 `Instant` 需要 `Optional`
- 否决：新增 `jackson-databind-nullable` 依赖（为一个字段引入库）；用 `JsonNode` 手动判型（把解析推回 service，破坏 DTO 类型安全）；用空字符串表示清空（把时间字段变成 string，脏约定）
- 风险：`Optional` 三态在代码里不直观 → service 注释 + `TodoControllerTest` 覆盖"不传 / 传 null / 传值"三条

### D12 id 不存在时的处理

后端：`TodoService.update` / `delete` 找不到 `id` 时抛 `BusinessException(ErrorCode.NOT_FOUND, "待办不存在")`，HTTP 404 / `40400`；不 upsert、不创建、不改任何数据，`DELETE` 不幂等。

前端：`isNotFound(error)` 为真时视为"该待办已被删除"——从本地列表移除该条、提示「该待办已不存在」，不重试；勾选的乐观更新直接丢弃，不回滚成过期状态。

- 理由：把"不存在"与"参数不合法"分开（404 vs 400），前端才能区分"输入错了"与"数据没了"；不幂等让误用的 id 立即暴露
- 否决：DELETE 恒返回 200（掩盖错误 id，也让"重复删除"无法断言）；前端统一当普通失败提示（过期条目留在列表里，用户点了没反应）
- 兼容性：只新增一个 404 分支，不改变 `api-convention` 的 404 语义（未知路径仍由既有 handler 处理）

## Risks / Trade-offs

- [内存存储在重启后丢数据] → 规格已声明不属验收项；`TodoRepository` 抽成接口，后续持久化 change 只替换实现
- [ISO-8601 序列化依赖 Jackson 默认配置] → 测试断言时间格式，配置被改动时立即红灯
- [乐观更新与并发点击可能导致本地状态与后端不一致] → 请求期间禁用对应按钮，失败回滚并提示；单用户场景不引入版本号/乐观锁
- [列表全量返回，数据量大时无分页] → 单用户私有场景可接受；分页作为独立 change，届时修改规格
- [新增 `InvalidFieldException` 扩大 `common` 包职责] → 只增加一条映射，不改变既有响应结构；若后续出现第三种校验来源，再考虑统一校验入口
- [关闭标量强制转换影响后续接口] → 现在只有 todo 接口消费 JSON；新增接口若需宽松转换，在各自 DTO 上单独处理并记录到对应 design，不改全局配置
- [title 最短 5 字符会让 1–4 字符的旧标题失效] → 本期无存量数据；日后在存量环境启用前先做数据订正，不靠放宽校验兼容
- [priority 数值无语义] → 规格与 `PRIORITY_LABELS` 两处固定 0/1/2 映射，测试断言 3、-1、1.5 被拒
- [逾期判定依赖浏览器本地时钟] → 只影响展示样式，不参与任何写操作；允许客户端时钟误差，不做后端校验

## Migration Plan

- 无数据迁移：todo 是全新能力，不触碰既有接口与首页逻辑
- 若未来在已有数据的环境启用 title 最短 5 字符，需先跑数据订正脚本（本期无存量数据，不包含脚本）
- 部署顺序：后端（新增接口自包含）→ 前端（新增 `/todos` 路由与导航），两步都向后兼容，旧页面不受影响
- 回滚：删除 `controller/TodoController.java`、`service/`、`repository/`、`model/`、`dto/`、`InvalidFieldException` 及其 handler、前端 `api/todos.ts`、`views/TodoView.vue`、路由条目与导航链接即可；无数据库残留
- 归档后由 OpenSpec 把 delta 合并进 `openspec/specs/todo-list/spec.md` 并纳入门禁

## Open Questions

- 列表达到多少条时需要分页：等出现真实数据量再定，不影响当前契约
- 持久化方案（内存 / H2 / 外部库）：由后续独立 change 决定，本设计只保证 repository 接口可替换

## 验证记录

实施时逐条填写，保留 RED 证据（失败测试的关键输出行）与对应 GREEN 结果，供评审与归档核对。

| 任务 | RED 证据（失败行摘要） | GREEN 验证 |
| --- | --- | --- |
| 1.1 / 1.4 字段级异常与类型错误出口 | 待填 | 待填 |
| 2.1 创建接口场景 | 待填 | 待填 |
| 2.3 列表接口场景 | 待填 | 待填 |
| 3.1 PATCH 场景 | 待填 | 待填 |
| 3.3 DELETE 场景 | 待填 | 待填 |
| 3.x / 4.x 三态、404 与前端表单 | 待填 | 待填 |
| 4.2 / 4.4 / 4.5 前端场景 | 待填 | 待填 |
| 5.2 手工联调 | — | 待填 |
