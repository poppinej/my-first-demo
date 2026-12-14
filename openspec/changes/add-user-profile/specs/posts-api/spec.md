# Spec Delta

## MODIFIED Requirements

### Requirement: 响应对象形状

成功响应 MUST 为 `{code, message, data}` 且 `code` 为 0；`data` 的键集合 MUST 恰为契约规定：详情 12 键、列表项 11 键（不含正文）、分页 6 键。作者展示字段中 `authorName` MUST 为昵称优先、未设置昵称时回退为 `用户` 加标识后 6 位数字；`authorAvatar` MUST 为头像地址或 `null`。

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
- **THEN** `items` 中每一项的键集合恰为 `id`、`title`、`coverImage`、`tags`、`authorId`、`authorName`、`authorAvatar`、`publishedAt`、`commentCount`、`upCount`、`collectCount`
- **AND** 不含 `content`

#### Scenario: 详情键集合固定

- **WHEN** 响应为帖子详情
- **THEN** `data` 的键集合恰为列表项 11 键加 `content`
- **AND** 不出现其他业务字段

#### Scenario: 分页键集合固定

- **WHEN** 响应为公开列表
- **THEN** `data` 的键集合恰为 `items`、`page`、`size`、`total`、`nextCursor`、`hasMore`

#### Scenario: 作者展示字段

- **WHEN** 列表或详情返回某作者已设置昵称与头像、另一位未设置
- **THEN** 前者 `authorName` 为昵称、`authorAvatar` 为头像地址
- **AND** 后者 `authorName` 为派生名、`authorAvatar` 为 `null`

#### Scenario: 不混入外链摘要字段

- **WHEN** 任一 posts 端点的响应返回
- **THEN** 键集合中 MUST NOT 出现 `source`、`heatScore` 或 `url`
