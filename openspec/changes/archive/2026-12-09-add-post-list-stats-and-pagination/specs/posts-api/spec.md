# Spec Delta

## MODIFIED Requirements

### Requirement: 公开列表

系统 SHALL 提供只含已发布帖子的公开列表，默认按发布时间倒序返回 `{items, page, size, total, nextCursor, hasMore}`，`sort` MUST 支持 `latest`、`upvotes`、`comments` 三个取值且缺省为 `latest`；`total` MUST 只计满足筛选条件的已发布帖子数。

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
- **AND** `nextCursor` 为 `null`，`hasMore` 为 `false`

#### Scenario: 未知标签返回空集

- **WHEN** 请求列表时携带一个不存在于任何帖子上的 `tag`
- **THEN** 返回 HTTP 200 与 `code=0`，`items` 为 `[]`，`total` 为 0

#### Scenario: 超出末页

- **WHEN** 请求 `page` 大于末页页码
- **THEN** 返回 HTTP 200 与 `code=0`，`items` 为 `[]`，`total` 保持真实总数
- **AND** `hasMore` 为 `false`

#### Scenario: 按点赞数排序

- **WHEN** 请求列表时携带 `sort=upvotes`，且三篇已发布帖子的 `upCount` 分别为 1、5、2
- **THEN** `items` 按 `upCount` 从大到小排列，依次为 5、2、1 对应的帖子

#### Scenario: 按评论数排序

- **WHEN** 请求列表时携带 `sort=comments`，且三篇已发布帖子的 `commentCount` 分别为 0、3、1
- **THEN** `items` 按 `commentCount` 从大到小排列，依次为 3、1、0 对应的帖子

#### Scenario: 计数排序的并列次序

- **WHEN** 请求 `sort=upvotes` 且两篇帖子的 `upCount` 相同
- **THEN** 发布时间较晚的一篇排在前面；发布时间也相同时标识较小的一篇排在前面

### Requirement: 分页与筛选参数边界

系统 SHALL 拒绝越界的分页参数与格式非法的 `tag`，返回 HTTP 400 并在 `data.fields` 中指出具体字段；`size` 默认 20、上限 MUST 为 100；`cursor` 与 `page` MUST 互斥，且 `cursor` MUST 只与 `sort=latest` 组合。

#### Scenario: 分页参数越界

- **WHEN** 分别请求 `size=101`、`size=0` 与 `page=0`
- **THEN** 三次均返回 HTTP 400 与 `code=40000`
- **AND** 响应 `data.fields` 指出越界的字段名

#### Scenario: 上限内的页码大小被接受

- **WHEN** 请求 `size=100` 且数据集有 100 条已发布帖子
- **THEN** 返回 HTTP 200 与 `code=0`，`items` 长度为 100

#### Scenario: 标签查询参数格式非法

- **WHEN** 请求列表时携带不符合 kebab-case 规则的 `tag`
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 含 `field` 为 `tag` 的项

#### Scenario: 游标与页码互斥

- **WHEN** 同时携带 `cursor` 与 `page=2` 请求列表
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 含 `field` 为 `cursor` 的项

#### Scenario: 游标与计数排序互斥

- **WHEN** 同时携带 `cursor` 与 `sort=upvotes` 请求列表
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 含 `field` 为 `cursor` 的项

#### Scenario: 排序取值非法

- **WHEN** 请求列表时携带 `sort` 为 `latest`、`upvotes`、`comments` 之外的值
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 含 `field` 为 `sort` 的项

#### Scenario: 游标格式非法

- **WHEN** 携带一个无法解析为游标的字符串请求列表
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 含 `field` 为 `cursor` 的项

### Requirement: 响应对象形状

成功响应 MUST 为 `{code, message, data}` 且 `code` 为 0；`data` 的键集合 MUST 恰为契约规定：详情 10 键、列表项 9 键（不含正文）、分页 6 键。

#### Scenario: 成功响应只有统一信封

- **WHEN** 任一 posts 端点成功返回
- **THEN** 顶层键集合恰为 `code`、`message`、`data`
- **AND** `code` 为 0

#### Scenario: 标识以字符串呈现

- **WHEN** 响应包含帖子标识或作者标识
- **THEN** 两者均为 JSON 字符串，MUST NOT 为数字

#### Scenario: 计数以数字呈现

- **WHEN** 列表响应包含 `commentCount`、`upCount` 或 `collectCount`
- **THEN** 三者均为 JSON 数字，MUST NOT 为字符串或 `null`

#### Scenario: 时间以 UTC ISO-8601 呈现

- **WHEN** 响应包含 `createdAt`、`updatedAt` 或 `publishedAt`
- **THEN** 三者的非空值均以 `Z` 结尾并保留三位毫秒

#### Scenario: 列表项不含正文

- **WHEN** 响应为公开列表
- **THEN** `items` 中每一项的键集合恰为 `id`、`title`、`coverImage`、`tags`、`authorId`、`publishedAt`、`commentCount`、`upCount`、`collectCount`
- **AND** 不含 `content`

#### Scenario: 分页键集合固定

- **WHEN** 响应为公开列表
- **THEN** `data` 的键集合恰为 `items`、`page`、`size`、`total`、`nextCursor`、`hasMore`

#### Scenario: 不混入外链摘要字段

- **WHEN** 任一 posts 端点的响应返回
- **THEN** 键集合中 MUST NOT 出现 `source`、`heatScore` 或 `url`

## ADDED Requirements

### Requirement: 按游标分页

系统 SHALL 支持以不透明游标翻页：携带 `cursor` 时返回该游标之后的 `size` 条已发布帖子，`nextCursor` MUST 仅在还有更旧帖子时非空；游标 MUST 编码 `(published_at, id)` 二元组，且 MUST NOT 暴露为可读的时间或标识拼接串。

#### Scenario: 首页返回游标

- **WHEN** 数据集有 25 条已发布帖子，请求 `sort=latest&size=20` 且不带游标
- **THEN** 返回 HTTP 200 与 `code=0`，`items` 长度为 20
- **AND** `nextCursor` 非空，`hasMore` 为 `true`

#### Scenario: 用游标取下一页

- **WHEN** 携带上一页返回的 `nextCursor` 请求列表
- **THEN** 返回 HTTP 200 与 `code=0`，`items` 长度为 5
- **AND** `nextCursor` 为 `null`，`hasMore` 为 `false`

#### Scenario: 两页结果不重复

- **WHEN** 先取第一页，再用其 `nextCursor` 取第二页
- **THEN** 两页 `items` 的标识集合无交集

#### Scenario: 游标翻到末尾之后

- **WHEN** 携带一个指向最旧一条帖子之后的游标请求列表
- **THEN** 返回 HTTP 200 与 `code=0`，`items` 为 `[]`，`hasMore` 为 `false`

#### Scenario: 游标不受分页模式影响响应键

- **WHEN** 任一游标请求成功返回
- **THEN** `data` 的键集合仍恰为 6 项，`page` 回显请求值

### Requirement: 列表项互动统计

系统 SHALL 在列表项中给出 `commentCount`、`upCount`、`collectCount` 三个非负整数；`upCount` 与 `collectCount` MUST 与同一时刻互动快照的同名字段口径一致，`commentCount` MUST 只计未软删除的评论（含回复）。

#### Scenario: 计数与互动快照一致

- **WHEN** 一篇帖子有 2 个赞与 1 次收藏，随后请求公开列表与 `/interactions`
- **THEN** 列表项 `upCount` 为 2、`collectCount` 为 1，与互动快照的同名字段相等

#### Scenario: 取消投票后计数减少

- **WHEN** 一位用户对帖子投票后再次提交同一票型取消，然后请求列表
- **THEN** 该帖子的 `upCount` 比取消前少 1

#### Scenario: 软删除的评论不计入

- **WHEN** 一篇帖子有 2 条评论，其中 1 条被作者删除，然后请求列表
- **THEN** 该帖子的 `commentCount` 为 1

#### Scenario: 回复计入评论数

- **WHEN** 一篇帖子有 1 条顶层评论与其下 2 条回复，然后请求列表
- **THEN** 该帖子的 `commentCount` 为 3

#### Scenario: 下投票不计入点赞数

- **WHEN** 一篇帖子收到 1 个 `down` 票且没有 `up` 票，然后请求列表
- **THEN** 该帖子的 `upCount` 为 0

#### Scenario: 无互动时计数为 0

- **WHEN** 一篇刚发布的帖子没有任何投票、收藏与评论
- **THEN** `commentCount`、`upCount`、`collectCount` 均为 0
