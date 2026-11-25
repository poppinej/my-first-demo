# Proposal

## Why

脚手架目前只有一个 `GET /api/health`，统一响应体、参数校验、全局异常与前端请求封装都没有被真实业务跑通过。门禁虽然覆盖 format / lint / typecheck / test，但缺少一条能同时验证「接口契约 → 字段校验 → 错误码 → 前端错误展示」的业务链路。

todo 待办清单是最小但完整的样本：创建、读取、部分更新、删除，加上密集的异常路径，又不牵扯用户体系与权限。现在做，可以在引入真实复杂度之前把前后端字段命名与错误语义固定下来；推迟的代价是每个后续业务都要重新推演一遍同类约定，规则会随人漂移，先写的模块反而变成事实规格。

## What Changes

- 新增能力 `todo-list`：后端 `/api/todos` 的创建、列表、部分更新、删除接口，以及前端待办页面
- 后端新增 HTTP 入口与业务实现，复用现有 `{code, message, data}` 响应体与 `ErrorCode`，不新增错误码段
- 前端新增 todo 接口封装与 `/todos` 路由页面，覆盖加载、新增、勾选完成、删除、空态与错误态
- 前后端字段统一使用驼峰命名：`id`、`title`、`completed`、`tags`、`priority`、`dueDate`、`createdAt`、`updatedAt`
- 待办支持三个分类字段：`tags`（字符串数组，去重后最多 5 个、每个 1–20 字符）、`priority`（0 低 / 1 中 / 2 高，缺省 0）、`dueDate`（可空 ISO-8601 UTC 时间串）；`title` 长度收紧为去首尾空格后 5–100
- 更新与删除遇到不存在的 `id` 统一返回 404 / `40400` / 「待办不存在」，不做 upsert；前端视为「已被删除」并移除该条
- 不修改 `api-convention` 与 `frontend-shell` 的既有要求，todo 只是它们的又一个消费者

**BREAKING**：无

## Capabilities

### New Capabilities

- `todo-list`: 单用户私有待办的创建、列表、完成状态更新、删除与字段校验契约，含前端待办页的可观察行为

### Modified Capabilities

无。`api-convention`（统一响应体与错误码）与 `frontend-shell`（开发代理与首页）在本次不改变行为。

## Out of Scope

以下内容不属于本模块，需要时各自独立开 change：

- 多用户、协作、分享、评论、指派：本模块只有一个隐式用户，任何接口都不接受也不返回用户标识
- 登录、鉴权、会话、权限（不出现 `ownerId`、`userId` 字段）
- 备注、附件、子任务、标签库与标签字典（标签只是待办上的字符串数组，不是独立资源）
- 按优先级或截止时间排序、筛选，拖拽排序与批量操作（列表仍按创建时间倒序）
- 软删除与回收站：删除即时生效、不可恢复
- 提醒与通知、重复任务
- 持久化选型：数据库、ORM、迁移脚本、docker-compose 均不在本次范围，本规格只约束接口可观察行为
- 接口文档（springdoc / swagger-ui）与端到端测试（e2e 阶段保持为空）

## Impact

- 新增后端代码：`backend/src/main/java/com/learn/app/controller/TodoController.java`，以及 `service/`、`repository/`、`dto/` 下的实现
- 新增后端测试：`backend/src/test/java/com/learn/app/controller/TodoControllerTest.java` 及服务层测试
- 新增前端代码：`frontend/src/api/todos.ts`、`frontend/src/views/TodoView.vue`、`frontend/src/router/index.ts` 增加 `/todos` 路由
- 新增前端测试：`frontend/src/views/TodoView.spec.ts`
- 依赖：不引入新的第三方依赖（后端继续用 web + validation，前端继续用 axios + Element Plus）
- 不受影响：`.harness/config.json`、`openspec/config.yaml`、`openspec/specs/` 既有内容
