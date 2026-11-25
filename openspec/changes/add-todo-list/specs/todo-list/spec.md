# Spec Delta

## Purpose

定义一个单用户私有的待办清单能力：用户可以创建、查看、标记完成与删除待办，前后端对字段命名、校验规则与错误语义保持一致，使 todo 成为脚手架里第一个可复用的业务契约样本。

## ADDED Requirements

### Requirement: 模块边界

todo 能力 SHALL 只覆盖创建、查询列表、部分更新（标题、完成状态、标签、优先级、截止时间）、删除五类行为。多用户与协作、登录鉴权与用户标识、备注、附件、子任务、标签库与标签字典、按优先级或截止时间排序与筛选、批量操作、软删除与回收站、提醒通知、持久化实现 MUST NOT 出现在本能力中。

#### Scenario: 不提供协作与用户体系

- **WHEN** 客户端请求分享、邀请、指派、成员管理等协作路径，或请求携带登录态的接口
- **THEN** 返回 HTTP 404，`code` 为 `40400`
- **AND** 不存在可绕过单用户边界的入口

#### Scenario: 待办对象不含边界外字段

- **WHEN** 任意接口返回一个待办对象
- **THEN** 对象中不出现 `description`、`ownerId`、`userId`、`reminderAt`、`parentId`
- **AND** 这些字段只能通过新的 change 引入

#### Scenario: 删除不可恢复

- **WHEN** 客户端请求恢复、回收站或撤销删除相关路径
- **THEN** 返回 HTTP 404，`code` 为 `40400`
- **AND** 已删除的待办无法再通过列表接口取回

#### Scenario: 存储实现不受规格约束

- **WHEN** 实现更换存储方式（内存、嵌入式数据库或外部数据库）
- **THEN** 本规格的全部场景仍然成立
- **AND** 进程重启后数据是否保留不属于本能力的验收项

### Requirement: 待办字段契约

待办对象在请求与响应中 MUST 统一使用驼峰命名，且每个完整待办 MUST 同时包含核心字段、分类字段（见「分类字段契约」）与时间戳字段：

| 字段 | 类型 | 约束 |
| --- | --- | --- |
| id | number | 服务端生成的正整数，只读 |
| title | string | 去首尾空格后长度 5–100，必填 |
| completed | boolean | 缺省为 false |
| createdAt | string | ISO-8601 UTC 时间串，如 2026-11-25T08:30:00Z，只读 |
| updatedAt | string | 同 createdAt 格式，只读，每次成功修改后变化 |

#### Scenario: 响应字段使用驼峰命名

- **WHEN** 任意 todo 接口返回一个待办对象
- **THEN** 该对象包含 `id`、`title`、`completed`、`tags`、`priority`、`dueDate`、`createdAt`、`updatedAt` 字段，不多不少
- **AND** 不出现 `created_at`、`updated_at` 等下划线命名

#### Scenario: 请求字段使用驼峰命名

- **WHEN** 客户端提交创建或更新请求体
- **THEN** 服务端按下划线命名以外的方式解析，字段名与上表一致
- **AND** 请求体中的未知字段被忽略，不导致请求失败

### Requirement: 分类字段契约

待办 SHALL 支持标签、优先级与截止时间三个可选字段，缺省值 MUST 明确，取值超出约束时 MUST 拒绝：

| 字段 | 类型 | 约束 |
| --- | --- | --- |
| tags | string[] | 缺省 `[]`；每个标签去空格后 1–20 字符；去重后最多 5 个 |
| priority | number | 只能是 `0`（低）、`1`（中）、`2`（高），缺省 `0` |
| dueDate | string \| null | ISO-8601 UTC 时间串或 `null`，缺省 `null`；允许早于当前时间 |

#### Scenario: 分类字段的缺省值

- **WHEN** 创建待办时只提交 `title`
- **THEN** 返回的 `data.tags` 为 `[]`、`data.priority` 为 `0`、`data.dueDate` 为 `null`

#### Scenario: 分类字段的合法范围

- **WHEN** 提交 5 个 1–20 字符的标签、`priority` 为 `0`/`1`/`2`、`dueDate` 为 ISO-8601 UTC 时间串
- **THEN** 请求成功且返回的值与提交一致（标签已去空格去重）
- **AND** `priority` 超出 0–2 或 `dueDate` 格式非法时返回 400 / `40000` 并指出对应字段

### Requirement: 创建待办

系统 SHALL 提供 `POST /api/todos`，接收 `{title, tags?, priority?, dueDate?}` 创建待办并返回新建对象，成功时 HTTP 201、`code` 为 `0`。

#### Scenario: 标题合法时创建成功

- **WHEN** 客户端提交 `{"title":"买两斤牛奶"}`
- **THEN** 返回 HTTP 201，`code` 为 `0`
- **AND** `data` 含服务端生成的 `id`、`completed` 为 `false`、`createdAt` 与 `updatedAt` 均有值
- **AND** `data.tags` 为 `[]`、`data.priority` 为 `0`、`data.dueDate` 为 `null`

#### Scenario: 标题首尾空格被去除后保存

- **WHEN** 客户端提交 `{"title":"  买两斤牛奶  "}`
- **THEN** 返回 HTTP 201，`data.title` 为 `买两斤牛奶`

#### Scenario: 标题重复时允许创建

- **WHEN** 已存在标题为 `买两斤牛奶` 的待办，客户端再次提交相同标题
- **THEN** 返回 HTTP 201，`code` 为 `0`，`data.id` 与既有待办不同

#### Scenario: 缺少标题被拒绝

- **WHEN** 客户端提交空请求体或请求体不含 `title`
- **THEN** 返回 HTTP 400，`code` 为 `40000`
- **AND** `data` 中指出字段 `title` 及其错误原因

#### Scenario: 空白标题被拒绝

- **WHEN** 客户端提交 `{"title":"   "}`
- **THEN** 返回 HTTP 400，`code` 为 `40000`，`data` 中指出字段 `title`

#### Scenario: 超长标题被拒绝

- **WHEN** 客户端提交去空格后长度为 101 的 `title`
- **THEN** 返回 HTTP 400，`code` 为 `40000`，`data` 中指出字段 `title`
- **AND** 不创建任何待办

#### Scenario: 标题恰好 5 个字符时创建成功

- **WHEN** 客户端提交去空格后长度为 5 的 `title`
- **THEN** 返回 HTTP 201，`code` 为 `0`，`data.title` 为提交的标题

#### Scenario: 标题少于 5 个字符被拒绝

- **WHEN** 客户端提交 `{"title":"买牛奶"}`（去空格后 3 个字符）
- **THEN** 返回 HTTP 400，`code` 为 `40000`，`data` 中指出字段 `title`
- **AND** 不创建任何待办

#### Scenario: 标签被规范化

- **WHEN** 客户端提交 `{"title":"买两斤牛奶","tags":["工作"," 工作 ","私人"]}`
- **THEN** 返回 HTTP 201，`data.tags` 为 `["工作","私人"]`（去空格、去重、保留首次出现顺序）

#### Scenario: 标签数量或长度不合法被拒绝

- **WHEN** 客户端提交去重后 6 个标签、含 21 字符标签或含空白标签
- **THEN** 返回 HTTP 400，`code` 为 `40000`，`data` 中指出字段 `tags`
- **AND** 不创建任何待办

#### Scenario: 标签类型不合法被拒绝

- **WHEN** `tags` 为字符串而非数组，或数组中含有数字元素
- **THEN** 返回 HTTP 400，`code` 为 `40000`，`data` 中指出字段 `tags`

#### Scenario: 优先级取值不合法被拒绝

- **WHEN** 客户端提交 `{"title":"买两斤牛奶","priority":3}`、`-1`、`1.5` 或 `"high"`
- **THEN** 返回 HTTP 400，`code` 为 `40000`，`data` 中指出字段 `priority`
- **AND** `priority` 为 `0`、`1`、`2` 时均创建成功

#### Scenario: 截止时间格式不合法被拒绝

- **WHEN** 客户端提交 `{"dueDate":"2026-13-01"}` 或 `{"dueDate":"tomorrow"}`
- **THEN** 返回 HTTP 400，`code` 为 `40000`，`data` 中指出字段 `dueDate`
- **AND** 不创建任何待办

#### Scenario: 请求体不是合法 JSON 被拒绝

- **WHEN** 客户端提交无法解析的请求体
- **THEN** 返回 HTTP 400，`code` 为 `40000`
- **AND** 响应不包含异常类名、堆栈或解析器内部信息

### Requirement: 查询待办列表

系统 SHALL 提供 `GET /api/todos`，返回当前实例内全部待办，按 `createdAt` 倒序排列，同一时刻创建的按 `id` 倒序排列；排序 MUST NOT 受 `priority`、`dueDate`、`tags` 影响。

#### Scenario: 有数据时按创建时间倒序返回

- **WHEN** 已创建多条待办后请求 `GET /api/todos`
- **THEN** 返回 HTTP 200，`code` 为 `0`
- **AND** `data` 为数组，顺序与 `createdAt` 倒序一致

#### Scenario: 无数据时返回空数组

- **WHEN** 当前没有任何待办时请求 `GET /api/todos`
- **THEN** 返回 HTTP 200，`code` 为 `0`
- **AND** `data` 为空数组，而不是 `null` 或缺失字段

#### Scenario: 列表元素字段完整

- **WHEN** 列表返回任意一条待办
- **THEN** 该元素包含 `id`、`title`、`completed`、`tags`、`priority`、`dueDate`、`createdAt`、`updatedAt` 全部字段

### Requirement: 部分更新待办

系统 SHALL 提供 `PATCH /api/todos/{id}`，允许提交 `title`、`completed`、`tags`、`priority`、`dueDate` 的任意非空子集，成功时 HTTP 200、`code` 为 `0`，并返回更新后的完整对象；未提交的字段保持原值。

#### Scenario: 只更新完成状态

- **WHEN** 客户端提交 `PATCH /api/todos/{id}` 且请求体为 `{"completed":true}`
- **THEN** 返回 HTTP 200，`data.completed` 为 `true`
- **AND** `data.title` 与 `data.createdAt` 保持不变，`data.updatedAt` 晚于更新前的值

#### Scenario: 只更新标题

- **WHEN** 客户端提交 `PATCH /api/todos/{id}` 且请求体为 `{"title":"买一盒酸奶"}`
- **THEN** 返回 HTTP 200，`data.title` 为 `买一盒酸奶`，`data.completed` 保持不变

#### Scenario: 请求体不含任何可写字段被拒绝

- **WHEN** 客户端提交空对象 `{}`
- **THEN** 返回 HTTP 400，`code` 为 `40000`
- **AND** `message` 说明至少需要提交一个可更新字段

#### Scenario: 待办不存在

- **WHEN** 客户端请求一个不存在的 `id`
- **THEN** 返回 HTTP 404，`code` 为 `40400`，`message` 为「待办不存在」
- **AND** 该请求不创建新的待办，列表数量不变

#### Scenario: id 不是正整数

- **WHEN** 路径中的 `id` 为 `abc`、`0` 或负数
- **THEN** 返回 HTTP 400，`code` 为 `40000`

#### Scenario: 更新字段类型不合法

- **WHEN** 客户端提交 `{"completed":"yes"}` 或 `{"title":123}`
- **THEN** 返回 HTTP 400，`code` 为 `40000`
- **AND** `data` 中指出出错字段名与该字段的原因

#### Scenario: 更新后的标题仍受长度约束

- **WHEN** 客户端提交空白标题、去空格后少于 5 个字符或超过 100 个字符的 `title`
- **THEN** 返回 HTTP 400，`code` 为 `40000`，`data` 中指出字段 `title`
- **AND** 该待办内容保持不变

#### Scenario: 只更新标签

- **WHEN** 客户端提交 `{"tags":["工作","私人"]}`
- **THEN** 返回 HTTP 200，`data.tags` 为 `["工作","私人"]`，其余字段不变
- **AND** 提交 `{"tags":[]}` 时 `data.tags` 为空数组，即清空标签

#### Scenario: 只更新优先级

- **WHEN** 客户端提交 `{"priority":2}`
- **THEN** 返回 HTTP 200，`data.priority` 为 `2`
- **AND** 提交 `{"priority":0}` 时同样返回 200，`data.priority` 为 `0`（`0` 是有效值，不被当成未提交）

#### Scenario: 更新截止时间

- **WHEN** 客户端提交 `{"dueDate":"2026-12-01T09:00:00Z"}`
- **THEN** 返回 HTTP 200，`data.dueDate` 为该时间串
- **AND** `data.createdAt` 不变，`data.updatedAt` 晚于更新前的值

#### Scenario: 清空截止时间

- **WHEN** 客户端提交 `{"dueDate":null}`
- **THEN** 返回 HTTP 200，`data.dueDate` 为 `null`
- **AND** 其余字段不变

#### Scenario: 未提交的字段保持原值

- **WHEN** 客户端只提交 `{"completed":true}`，而该待办已有 `tags`、`priority`、`dueDate`
- **THEN** 返回的 `data` 中 `tags`、`priority`、`dueDate` 与更新前完全一致

#### Scenario: 标签、优先级与截止时间的取值不合法

- **WHEN** 客户端提交 `{"tags":["   "]}`、`{"priority":5}` 或 `{"dueDate":"tomorrow"}`
- **THEN** 返回 HTTP 400，`code` 为 `40000`，`data` 中指出对应的出错字段
- **AND** 该待办内容保持不变

### Requirement: 删除待办

系统 SHALL 提供 `DELETE /api/todos/{id}` 删除指定待办，成功时 HTTP 200、`code` 为 `0`、`data` 为 `null`；删除不可恢复。

#### Scenario: 删除存在的待办

- **WHEN** 客户端删除一个存在的 `id`
- **THEN** 返回 HTTP 200，`code` 为 `0`
- **AND** 随后的 `GET /api/todos` 结果中不再包含该 `id`

#### Scenario: 重复删除同一待办

- **WHEN** 客户端再次删除已被删除的 `id`
- **THEN** 返回 HTTP 404，`code` 为 `40400`，`message` 为「待办不存在」
- **AND** 不返回成功响应，避免调用方误判为幂等

#### Scenario: 删除不存在的待办

- **WHEN** 客户端删除一个从未存在的 `id`
- **THEN** 返回 HTTP 404，`code` 为 `40400`，`message` 为「待办不存在」
- **AND** 列表内容保持不变

### Requirement: 单用户私有边界

系统 SHALL 将 todo 视为单用户私有数据：接口 MUST NOT 要求或接受客户端传入用户标识，响应 MUST NOT 包含任何用户归属字段。

#### Scenario: 接口不接受用户标识

- **WHEN** 客户端在请求体或查询参数中传入 `userId`、`ownerId`
- **THEN** 服务端忽略这些字段，行为与不传时一致
- **AND** 响应中不出现 `userId` 或 `ownerId`

#### Scenario: 不存在协作入口

- **WHEN** 客户端访问 todo 能力提供的全部接口
- **THEN** 不存在分享、邀请、指派或多用户可见性相关接口
- **AND** 列表返回的是该实例内的全部待办，不做用户维度过滤

### Requirement: 前端待办页

系统 SHALL 提供 `/todos` 路由页面，展示待办列表（标题、完成状态、优先级、截止时间、标签）并支持新增、勾选完成与删除，所有请求经 `/api` 代理发出。

#### Scenario: 打开页面加载列表

- **WHEN** 用户打开 `/todos`
- **THEN** 页面请求 `GET /api/todos`，请求期间展示加载状态
- **AND** 成功后按接口返回顺序渲染每条待办的标题、完成状态、优先级（低/中/高）、截止时间与标签

#### Scenario: 新增待办

- **WHEN** 用户在表单中填写标题，可选选择优先级、截止时间与标签后提交
- **THEN** 页面调用创建接口，成功后清空全部输入
- **AND** 新待办出现在列表中，并展示其优先级、截止时间与标签

#### Scenario: 标题长度在本地先校验

- **WHEN** 用户输入去空格后少于 5 个或超过 100 个字符的标题并提交
- **THEN** 页面展示「标题需 5–100 个字符」的提示且不发送请求
- **AND** 用户输入内容保留

#### Scenario: 勾选完成状态

- **WHEN** 用户切换某条待办的完成状态
- **THEN** 页面调用部分更新接口，并更新该条的显示状态
- **AND** 请求失败时恢复为切换前的状态并展示错误提示

#### Scenario: 删除待办

- **WHEN** 用户删除某条待办
- **THEN** 页面调用删除接口，成功后该条从列表消失
- **AND** 请求失败时该条保留并展示错误提示

#### Scenario: 列表为空

- **WHEN** 接口返回空数组
- **THEN** 页面展示空态文案
- **AND** 不展示错误提示，输入区域仍可正常使用

#### Scenario: 目标待办已不存在

- **WHEN** 更新或删除请求返回 `40400`
- **THEN** 页面把该条从列表移除并提示「该待办已不存在」
- **AND** 不重试，不保留已过期的条目

#### Scenario: 逾期截止时间以警示样式展示

- **WHEN** 一条未完成待办的 `dueDate` 早于当前时间
- **THEN** 该条的截止时间以警示样式展示
- **AND** 已完成待办即使逾期也不使用警示样式

#### Scenario: 校验错误以可读文案展示

- **WHEN** 用户提交空白标题，或后端返回 `40000`
- **THEN** 页面展示后端返回的 `message`
- **AND** 已有列表内容保持不变，输入内容不被静默丢弃

#### Scenario: 后端不可达

- **WHEN** 后端未启动或请求超时
- **THEN** 页面展示可读错误提示，页面结构正常渲染，不出现白屏
- **AND** 控制台无未捕获异常

#### Scenario: 请求进行中防止重复提交

- **WHEN** 新增或更新请求尚未返回
- **THEN** 提交按钮处于加载或禁用状态
- **AND** 不产生同一内容的重复请求
