# posts-api Specification

## Purpose

为站内注册用户撰写的旅行攻略长文（Markdown 正文）提供创建、编辑、软删除、公开列表与详情读取五类行为，并规定草稿可见性、字段取值边界与分页/标签过滤口径，使前端列表页、详情页与编辑器可以只依赖这一份契约开发。

## Requirements

### Requirement: 创建帖子

已认证用户 SHALL 能创建帖子，作者标识 MUST 取自访问凭证的 `sub`；`status` 省略时 MUST 为 `draft`，提交 `published` 时 MUST 直接发布。

#### Scenario: 默认创建为草稿

- **WHEN** 携带有效凭证提交 `title` 与 `content`，不含 `status`
- **THEN** 返回 HTTP 200 与 `code=0`，`data.status` 为 `draft`
- **AND** `data.publishedAt` 为 `null`
- **AND** `data.authorId` 等于凭证 `sub`

#### Scenario: 创建即发布

- **WHEN** 提交 `title`、`content` 与 `status=published`
- **THEN** 返回 HTTP 200 与 `code=0`
- **AND** `data.status` 为 `published`，`data.publishedAt` 非空

#### Scenario: 请求体中的作者字段被忽略

- **WHEN** 请求体额外携带 `authorId` 为另一个账号的标识
- **THEN** 响应中的 `data.authorId` 仍为凭证 `sub`
- **AND** 请求不因该字段失败，也不以该值建帖

### Requirement: 编辑帖子

作者 SHALL 能对帖子做部分更新：省略的字段 MUST 保持原值，显式提交 `null` 或空数组 MUST 清空对应字段；`status` MUST 支持 `draft` 与 `published` 双向切换。

#### Scenario: 部分更新保持其余字段

- **WHEN** 仅提交 `title` 的新值，其余字段省略
- **THEN** 返回 HTTP 200 与 `code=0`
- **AND** `content`、`tags`、`coverImage`、`status`、`publishedAt` 与更新前一致
- **AND** `updatedAt` 严格晚于更新前的值

#### Scenario: 清空封面与标签

- **WHEN** 提交 `coverImage: null` 与 `tags: []`
- **THEN** 响应中 `coverImage` 为 `null`，`tags` 为 `[]`

#### Scenario: 发布与撤回

- **WHEN** 对一条草稿提交 `status=published`，随后再提交 `status=draft`
- **THEN** 前一次响应 `publishedAt` 非空，后一次响应 `publishedAt` 为 `null`
- **AND** 两次均返回 HTTP 200 与 `code=0`

#### Scenario: 正文编辑不刷新发布时间

- **WHEN** 先发布一条帖子并记录 `publishedAt`，随后仅修改 `content`
- **THEN** 响应中 `publishedAt` 与记录值逐字相同

#### Scenario: 重复发布不刷新发布时间

- **WHEN** 对一条已发布帖子再次提交 `status=published`
- **THEN** 返回 HTTP 200 与 `code=0`，`publishedAt` 与提交前逐字相同

#### Scenario: 空补丁被拒

- **WHEN** 提交 `{}` 或只含未知字段的请求体
- **THEN** 返回 HTTP 400 与 `code=40000`
- **AND** 帖子未被修改

### Requirement: 删除帖子

作者 SHALL 能删除自己的帖子；删除 MUST 为软删除，删除后该帖子对所有人（含作者）视同不存在，且 MUST NOT 可恢复。

#### Scenario: 作者删除自己的已发布帖子

- **WHEN** 携带作者凭证对一条已发布帖子提交 `DELETE`
- **THEN** 返回 HTTP 200 与 `code=0`，`data` 为 `null`

#### Scenario: 作者删除自己的草稿

- **WHEN** 携带作者凭证对自己的草稿提交 `DELETE`
- **THEN** 返回 HTTP 200 与 `code=0`，`data` 为 `null`

#### Scenario: 删除后详情不可达

- **WHEN** 删除成功后分别以作者与匿名身份请求该帖子的详情
- **THEN** 两次均返回 HTTP 404 与 `code=40400`

#### Scenario: 删除后不在公开列表

- **WHEN** 删除一条已发布帖子后请求公开列表
- **THEN** 该帖子不出现在 `items` 中，`total` 相应减少

#### Scenario: 重复删除与不存在同形

- **WHEN** 对已删除的帖子再次提交 `DELETE`
- **THEN** 返回 HTTP 404 与 `code=40400`，与请求一个不存在的标识逐字节一致

#### Scenario: 非作者删除已发布帖子被拒

- **WHEN** 携带另一个账号的有效凭证删除一条他人已发布帖子
- **THEN** 返回 HTTP 403 与 `code=40301`
- **AND** 该帖子仍可被读到

#### Scenario: 非作者删除他人草稿与不存在同形

- **WHEN** 携带另一个账号的有效凭证删除一条他人草稿
- **THEN** 返回 HTTP 404 与 `code=40400`，与请求一个不存在的标识逐字节一致

### Requirement: 公开列表

系统 SHALL 提供只含已发布帖子的公开列表，返回 `{items, page, size, total}`；`total` MUST 只计满足筛选条件的已发布帖子数。

#### Scenario: 默认分页

- **WHEN** 请求公开列表且数据集有 25 条已发布帖子
- **THEN** 返回 HTTP 200 与 `code=0`
- **AND** `data.page` 为 1、`data.size` 为 20、`data.total` 为 25、`items` 长度为 20

#### Scenario: 排序稳定

- **WHEN** 两条帖子发布时间相同且都在结果集中
- **THEN** 标识较小的一条排在前面
- **AND** 重复请求两次，顺序完全相同

#### Scenario: 按标签筛选

- **WHEN** 请求列表时携带 `tag=food`
- **THEN** `items` 中每一项的 `tags` 均包含 `food`
- **AND** `total` 等于含该标签的已发布帖子数

#### Scenario: 草稿不出现在列表

- **WHEN** 数据集中同时存在草稿与已发布帖子
- **THEN** `items` 只包含已发布帖子，`total` 只计已发布条数

#### Scenario: 空存储返回空页

- **WHEN** 在无任何数据的新进程中请求公开列表
- **THEN** 返回 HTTP 200 与 `code=0`，`items` 为 `[]`，`total` 为 0

#### Scenario: 未知标签返回空集

- **WHEN** 请求列表时携带一个不存在于任何帖子上的 `tag`
- **THEN** 返回 HTTP 200 与 `code=0`，`items` 为 `[]`，`total` 为 0

#### Scenario: 超出末页

- **WHEN** 请求 `page` 大于末页页码
- **THEN** 返回 HTTP 200 与 `code=0`，`items` 为 `[]`，`total` 保持真实总数

### Requirement: 分页与筛选参数边界

系统 SHALL 拒绝越界的分页参数与格式非法的 `tag`，返回 HTTP 400 并在 `data.fields` 中指出具体字段。

#### Scenario: 分页参数越界

- **WHEN** 分别请求 `size=51`、`size=0` 与 `page=0`
- **THEN** 三次均返回 HTTP 400 与 `code=40000`
- **AND** 响应 `data.fields` 指出越界的字段名

#### Scenario: 标签查询参数格式非法

- **WHEN** 请求列表时携带不符合 kebab-case 规则的 `tag`
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 含 `field` 为 `tag` 的项

### Requirement: 详情可见性

已发布帖子的详情 SHALL 对任何人可读；草稿详情 MUST 仅对作者可见，对其他调用方 MUST 与「标识不存在」返回完全相同的响应。

#### Scenario: 匿名读已发布详情

- **WHEN** 未携带任何凭证请求一条已发布帖子的详情
- **THEN** 返回 HTTP 200 与 `code=0`，`data` 含完整正文

#### Scenario: 作者读自己的草稿

- **WHEN** 携带作者本人凭证请求其草稿的详情
- **THEN** 返回 HTTP 200 与 `code=0`，`data.status` 为 `draft`

#### Scenario: 他人读草稿与不存在同形

- **WHEN** 分别请求一条他人草稿的详情与一个不存在的标识
- **THEN** 两次响应逐字节一致，均为 HTTP 404 与 `code=40400`

#### Scenario: 无效凭证不阻断公开读

- **WHEN** 携带一个已过期的访问凭证请求已发布帖子的详情
- **THEN** 返回 HTTP 200 与 `code=0`
- **AND** MUST NOT 返回 401、403 或 423

#### Scenario: 标识格式非法

- **WHEN** 请求的路径标识不是十进制数字
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 含 `field` 为 `id` 的项

#### Scenario: 标识不存在

- **WHEN** 请求一个格式合法但不存在的标识
- **THEN** 返回 HTTP 404 与 `code=40400`，`data` 为 `null`

### Requirement: 写端点认证判定

写端点 SHALL 沿用既有认证判定链：凭证缺失或无效返回 401、账号未验证返回 403、账号锁定返回 423；参数校验 MUST 先于鉴权判定。

#### Scenario: 未携带凭证创建

- **WHEN** 未携带任何凭证提交合法的创建请求
- **THEN** 返回 HTTP 401 与 `code=40100`
- **AND** 数据集中不新增任何帖子

#### Scenario: 参数校验优先于鉴权

- **WHEN** 提交创建请求时同时缺少 `title` 且未携带凭证
- **THEN** 返回 HTTP 400 与 `code=40000`，MUST NOT 返回 401

#### Scenario: 锁定账号写操作

- **WHEN** 携带锁定账号的有效凭证提交创建请求
- **THEN** 返回 HTTP 423 与 `code=42300`，`data` 仅含 `retryAfterSeconds`
- **AND** 数据集中不新增任何帖子

#### Scenario: 未验证账号写操作

- **WHEN** 携带未验证账号的有效凭证提交编辑请求
- **THEN** 返回 HTTP 403 与 `code=40300`，`data` 为 `null`

#### Scenario: 非作者编辑已发布帖子

- **WHEN** 携带另一个账号的有效凭证编辑一条他人已发布帖子
- **THEN** 返回 HTTP 403 与 `code=40301`
- **AND** 帖子内容未被修改

#### Scenario: 非作者编辑他人草稿与不存在同形

- **WHEN** 携带另一个账号的有效凭证编辑一条他人草稿
- **THEN** 返回 HTTP 404 与 `code=40400`
- **AND** 该草稿未被修改

### Requirement: 无权操作错误码

系统 SHALL 以独立错误码 `40301` 表达「无权操作该帖子」，其 `code` 前三位 MUST 等于 HTTP 状态 403，`data` MUST 为 `null`。

#### Scenario: 无权操作的响应形状

- **WHEN** 任何写端点因「调用方不是作者、且目标为已发布帖子」被拒
- **THEN** 响应 HTTP 状态为 403、`code` 为 `40301`、`data` 为 `null`、`message` 非空
- **AND** 该 `code` 与账号不可用的 `40300` 不同

### Requirement: 标题字段约束

`title` MUST 在去除首尾空白后为 1–200 字符；不满足时 MUST 返回字段级错误，`field` 为 `title`。

#### Scenario: 标题去空白后为空

- **WHEN** 提交 `title` 为纯空格的字符串
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 含 `field` 为 `title` 的项

#### Scenario: 标题超长

- **WHEN** 提交 201 字符的 `title`
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 含 `field` 为 `title` 的项

### Requirement: 正文字段约束

`content` 为 Markdown 原文，长度 MUST 为 1–50000 字符；系统 MUST 原样存储，MUST NOT 去除首尾空白、转义、截断或转换为 HTML。

#### Scenario: 正文长度超限

- **WHEN** 提交 50001 字符的 `content`
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 含 `field` 为 `content` 的项

#### Scenario: 正文首尾空白被保留

- **WHEN** 提交以空行开头与结尾的 `content`
- **THEN** 详情响应中的 `content` 与提交值逐字符相同

### Requirement: 封面地址字段约束

`coverImage` 可为 `null`；非 `null` 时 MUST 为绝对 `http` 或 `https` URL 且长度不超过 2048，MUST 拒绝相对路径与 `data:`、`javascript:` 等非 http 形态。

#### Scenario: 封面拒绝非 http 形态

- **WHEN** 分别提交 `coverImage` 为相对路径、`data:` 开头与 `javascript:` 开头
- **THEN** 三次均返回 HTTP 400 与 `code=40000`，`data.fields` 含 `field` 为 `coverImage` 的项

### Requirement: 标签字段约束

`tags` MUST 最多 8 项，每项为 1–32 字符的 kebab-case；重复项 MUST 去重并保留首次出现的顺序。

#### Scenario: 标签数量超限

- **WHEN** 提交 9 个合法标签
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 含 `field` 为 `tags` 的项

#### Scenario: 标签去重保序

- **WHEN** 创建时提交 `tags` 为 `["food","food","city-walk"]`
- **THEN** 响应中 `tags` 为 `["food","city-walk"]`

### Requirement: 状态字段约束

`status` MUST 只接受 `draft` 与 `published` 两个取值；其他取值 MUST 被拒绝，`field` 为 `status`。

#### Scenario: 未知状态值

- **WHEN** 提交 `status` 为 `draft` 与 `published` 之外的值
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 含 `field` 为 `status` 的项

### Requirement: 字段级错误的排列顺序

多个字段同时校验失败时，`data.fields` 的顺序 MUST 为 `title`、`content`、`coverImage`、`tags`、`status`。

#### Scenario: 多字段同时失败

- **WHEN** 同时提交非法的 `title`、`content`、`coverImage`、`tags` 与 `status`
- **THEN** 返回 HTTP 400 与 `code=40000`
- **AND** `data.fields` 按 `title`、`content`、`coverImage`、`tags`、`status` 的顺序排列

### Requirement: 响应对象形状

成功响应 MUST 为 `{code, message, data}` 且 `code` 为 0；`data` 的键集合 MUST 恰为契约规定：详情 10 键、列表项 6 键（不含正文）、分页 4 键。

#### Scenario: 成功响应只有统一信封

- **WHEN** 任一 posts 端点成功返回
- **THEN** 顶层键集合恰为 `code`、`message`、`data`
- **AND** `code` 为 0

#### Scenario: 标识以字符串呈现

- **WHEN** 响应包含帖子标识或作者标识
- **THEN** 两者均为 JSON 字符串，MUST NOT 为数字

#### Scenario: 时间以 UTC ISO-8601 呈现

- **WHEN** 响应包含 `createdAt`、`updatedAt` 或 `publishedAt`
- **THEN** 三者的非空值均以 `Z` 结尾并保留三位毫秒

#### Scenario: 列表项不含正文

- **WHEN** 响应为公开列表
- **THEN** `items` 中每一项的键集合恰为 `id`、`title`、`coverImage`、`tags`、`authorId`、`publishedAt`
- **AND** 不含 `content`

#### Scenario: 不混入外链摘要字段

- **WHEN** 任一 posts 端点的响应返回
- **THEN** 键集合中 MUST NOT 出现 `source`、`heatScore` 或 `url`

### Requirement: 未声明的方法与非 JSON 请求

系统 SHALL 对未声明的方法返回 405，对写端点使用非 JSON 的请求体返回 415，两种情况 MUST NOT 修改帖子数据。

#### Scenario: 未声明的方法

- **WHEN** 以 `PUT` 请求集合端点，或以 `DELETE` 请求集合端点
- **THEN** 返回 HTTP 405 与 `code=40500`
- **AND** 帖子数据未被修改

#### Scenario: 写端点非 JSON

- **WHEN** 以非 JSON 的内容类型提交创建或编辑请求，即使携带有效凭证
- **THEN** 返回 HTTP 415 与 `code=41500`，帖子数据未被修改

### Requirement: 存储为进程内过渡实现

系统 SHALL 在进程内保存帖子；后端进程重启后，此前创建的帖子 MUST 全部视为不存在。本行为为过渡实现，MySQL 迁移时由后续变更替换。

#### Scenario: 重启后数据不可见

- **WHEN** 后端进程重启后请求公开列表
- **THEN** 返回 HTTP 200 与 `code=0`，`items` 为 `[]`，`total` 为 0
