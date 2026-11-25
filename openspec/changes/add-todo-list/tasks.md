# Tasks

## 1. 后端类型与校验出口

- [ ] 1.1 在 `backend/src/test/java/com/learn/app/common/GlobalExceptionHandlerTest.java` 增加两个用例：「字段级校验异常 → 400 / 40000 / violations」与「字段类型不符 → 400 / 40000 且 `data` 指出字段」，运行 `mvn -f backend/pom.xml test -Dtest=GlobalExceptionHandlerTest` 验证为新用例失败（RED），把失败行记入 `design.md` 验证记录
- [ ] 1.2 创建 `backend/src/main/java/com/learn/app/common/InvalidFieldException.java` 并在 `common/GlobalExceptionHandler.java` 增加映射到 400 / `40000` 的 handler，运行同一测试类验证字段级用例 GREEN（类型不符用例仍 RED，留给 1.4）
- [ ] 1.3 创建 `backend/src/main/java/com/learn/app/model/Todo.java`（record + `withTitle` / `withCompleted`）、`repository/TodoRepository.java`、`repository/InMemoryTodoRepository.java`，运行 `mvn -f backend/pom.xml -q -DskipTests compile` 验证编译通过
- [ ] 1.4 在 `backend/src/main/resources/application.yml` 增加 `spring.jackson.mapper.allow-coercion-of-scalars: false`，重写 `GlobalExceptionHandler.handleHttpMessageNotReadable` 从 Jackson 字段路径生成 `FieldViolation`（语法错误时 `data` 为 `null`），运行 `mvn -f backend/pom.xml test -Dtest=GlobalExceptionHandlerTest` 验证全部 GREEN 且既有 7 个用例无回归

## 2. 创建与列表接口

- [ ] 2.1 在 `backend/src/test/java/com/learn/app/controller/TodoControllerTest.java` 写创建基础场景：201 + `code` 0 + 八个字段齐备、标题去首尾空格、标题恰好 5 字符通过、4 字符拒绝、重复标题允许、缺 `title`、空白标题、101 字符标题、非法 JSON，运行 `mvn -f backend/pom.xml test -Dtest=TodoControllerTest` 验证 RED 并记录失败行
- [ ] 2.2 在同一测试类追加分类字段场景：只传 `title` 时默认 `tags=[]` / `priority=0` / `dueDate=null`；`tags` 去空格去重；`tags` 去重后 6 个、21 字符、空白与非数组均 400；`priority` 为 3 / -1 / 1.5 / `"high"` 均 400；`dueDate` 为 `2026-13-01` / `tomorrow` 均 400，验证 RED
- [ ] 2.3 创建 `backend/src/main/java/com/learn/app/dto/TodoCreateRequest.java`、`dto/TodoResponse.java`、`service/TodoService.java` 的创建逻辑（`normalizeTitle`、`normalizeTags`、`validatePriority`、`parseDueDate`、`AtomicLong` 生成 id、写入 `createdAt` / `updatedAt`），运行同一测试类验证创建场景 GREEN
- [ ] 2.4 在 `TodoControllerTest` 追加列表场景：空数组（非 `null`）、`createdAt` 倒序、同刻按 `id` 倒序、元素含全部八个字段且为驼峰，验证 RED
- [ ] 2.5 实现 `TodoService.list` 的排序与 `backend/src/main/java/com/learn/app/controller/TodoController.java` 的 `GET /api/todos`，运行同一测试类验证列表场景 GREEN

## 3. 更新与删除接口

- [ ] 3.1 在 `TodoControllerTest` 追加 PATCH 基础场景：只改 `completed`、只改 `title`、两字段同时改（`createdAt` 不变 / `updatedAt` 变化）、空对象 `{}`、`id` 不存在（404 / `40400` / `message` 为「待办不存在」且列表数量不变）、`id` 为 `abc` / `0` / `-1`、`completed` 为 `"yes"` 与 `title` 为数字、更新为空白 / 4 字符 / 101 字符标题，运行测试验证 RED 并记录失败行
- [ ] 3.2 在同一测试类追加分类字段与三态场景：只改 `tags`、`tags: []` 清空、只改 `priority: 2`、`priority: 0` 生效、设 `dueDate`、`dueDate: null` 清空、只改 `completed` 时 `tags`/`priority`/`dueDate` 保持不变、非法的 `tags` / `priority: 5` / `dueDate` 均 400，验证 RED
- [ ] 3.3 创建 `backend/src/main/java/com/learn/app/dto/TodoPatchRequest.java`（`dueDate` 用 `Optional<Instant>`，其余可空包装类型）与 `TodoService.update`、`TodoController` 的 `PATCH /api/todos/{id}`，运行同一测试类验证 PATCH 场景 GREEN
- [ ] 3.4 在 `TodoControllerTest` 追加 DELETE 场景：删除成功（`data` 为 `null` 且列表不再包含该 `id`）、重复删除与删除不存在项均返回 404 / `40400` / `message` 为「待办不存在」，验证 RED
- [ ] 3.5 实现 `TodoService.delete` 与 `TodoController` 的 `DELETE /api/todos/{id}`，运行同一测试类验证 GREEN
- [ ] 3.6 运行 `mvn -f backend/pom.xml spotless:apply` 后执行 `mvn -f backend/pom.xml test`，验证后端全部测试通过且格式检查不再报差异

## 4. 前端接口封装与待办页

- [ ] 4.1 创建 `frontend/src/api/todos.ts`（`TodoItem` / `TodoPriority` / `TodoPatch` 类型、`PRIORITY_LABELS`、`isNotFound` 与四个请求函数，全部复用 `api/http.ts` 的 `request<T>`），运行 `npm --prefix frontend run typecheck` 验证通过
- [ ] 4.2 创建 `frontend/src/views/TodoView.spec.ts`，先写加载成功（渲染标题、优先级文字、截止时间、标签）、空态文案、后端不可达提示三个场景（用 `vi.mock` 替换 `../api/todos`），运行 `npm --prefix frontend run test:unit` 验证 RED 并记录失败行
- [ ] 4.3 创建 `frontend/src/views/TodoView.vue` 的列表渲染（含优先级文字、标签、截止时间）、加载态、空态与错误提示，运行同一命令验证 4.2 的三个场景 GREEN
- [ ] 4.4 在 `TodoView.spec.ts` 追加新增表单场景：填写标题 + 选择优先级 + 选截止时间 + 逗号分隔标签后提交成功并清空全部输入、标题 4 字符时本地提示且不发请求、后端 40000 时展示 `message` 且列表不变、请求进行中按钮禁用，验证 RED
- [ ] 4.5 实现 `TodoView.vue` 的新增表单与本地标题长度校验、错误展示与提交禁用，运行同一命令验证 4.4 的四个场景 GREEN
- [ ] 4.6 在 `TodoView.spec.ts` 追加勾选成功、勾选失败回滚、删除成功、删除失败保留、更新或删除返回 40400 时移除该条并提示五个场景，验证 RED
- [ ] 4.7 实现乐观更新、失败回滚、删除与 40400 特判（视为已删除），运行同一命令验证 4.6 的五个场景 GREEN
- [ ] 4.8 实现逾期警示样式（未完成且 `dueDate` 早于当前时间），在 `frontend/src/router/index.ts` 增加 `/todos` 懒加载路由、`frontend/src/App.vue` 增加导航链接，运行 `npm --prefix frontend run test:unit` 与 `npm --prefix frontend run typecheck` 验证通过，并确认首页后端状态展示行为未变

## 5. 联调与门禁

- [ ] 5.1 运行 `npm --prefix frontend run lint` 与 `npm --prefix frontend run format:check`，修复报出的问题并确认退出码为 0
- [ ] 5.2 启动后端（8081）与前端（5173）手工走查：新增、勾选、删除、空列表、停掉后端看错误提示，把观察结果记入 `design.md` 验证记录
- [ ] 5.3 在仓库根运行 `node .harness/gates/check.mjs`，验证退出码为 0 且汇总含 format / lint / typecheck / test 四个阶段
- [ ] 5.4 运行 `openspec validate --all --strict`，验证通过且归档后 `openspec/specs/todo-list/` 出现本能力

## 6. 验收标准（归档前逐条确认）

- [ ] 6.1 `openspec validate add-todo-list --strict` 通过，且 `specs/todo-list/spec.md` 每个 Requirement 至少含一个 Scenario
- [ ] 6.2 `POST /api/todos` 在标题合法时返回 201，`data` 含 `id`、`title`、`completed`、`tags`、`priority`、`dueDate`、`createdAt`、`updatedAt` 八个驼峰字段，时间字段匹配 ISO-8601 UTC
- [ ] 6.3 标题缺失、空白、去空格后少于 5 个或超过 100 个字符时返回 400 / `40000` 且 `data` 指出 `title`；类型不符同样 400 且指出字段；非法 JSON 返回 400 / `40000` 且不含异常类名或堆栈
- [ ] 6.4 `tags` 去空格去重、去重后 ≤5、单个 1–20，非数组或超限时 400；`priority` 只接受 0/1/2 且缺省 0；`dueDate` 缺省 `null`、格式非法时 400 且不创建
- [ ] 6.5 `GET /api/todos` 无数据返回空数组，有数据按 `createdAt` 倒序、同刻按 `id` 倒序，不受 `priority` / `dueDate` 影响
- [ ] 6.6 `PATCH /api/todos/{id}` 支持 `title`、`completed`、`tags`、`priority`、`dueDate` 任意子集；`tags: []` 与 `dueDate: null` 能清空；`priority: 0` 能写入；未提交字段保持不变，`createdAt` 不变、`updatedAt` 变化
- [ ] 6.7 空 PATCH 与非法 `id`（`abc` / `0` / 负数）返回 400 / `40000`；不存在的 `id` 返回 404 / `40400` / 「待办不存在」，且不创建新待办
- [ ] 6.8 `DELETE /api/todos/{id}` 成功后列表不再包含该条；重复删除或删除不存在项返回 404 / `40400`，不幂等
- [ ] 6.9 前端 `/todos` 覆盖加载、新增（含优先级/截止时间/标签）、标题本地长度校验、勾选、删除、40400 移除、逾期样式、空态、校验错误、后端不可达，且勾选与删除失败时状态回滚
- [ ] 6.10 任意 todo 响应中不出现 `userId`、`ownerId`、`description`，请求中传入这些字段不影响行为；不存在分享 / 邀请 / 回收入口
- [ ] 6.11 每条验收项都有先失败的测试记录（RED 证据）写入 `design.md` 验证记录
- [ ] 6.12 后端 `mvn -f backend/pom.xml test`、前端 `npm --prefix frontend run test:unit` 与 `node .harness/gates/check.mjs` 全部退出码为 0

## Workflow follow-up

- 实施完成后执行代码评审，Critical / High 问题清零后再归档。
- 归档前确认 `tasks.md` 无未勾选项，未完成内容显式拆到新的 change。
- 归档后运行 `openspec validate --all --strict`，确认 `openspec/specs/todo-list/spec.md` 已生成。
