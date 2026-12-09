# attractions-api Specification

## Purpose

为站内景点浏览提供两个只读端点：分页景点列表与城市选项。列表端点补齐首页之外的完整浏览能力（分页、城市/主题过滤、稳定排序与字段边界），城市端点把筛选选项的真源从仓库常量迁到数据库，供前端筛选下拉直接消费。

## Requirements

### Requirement: 景点分页列表

系统 SHALL 提供 `GET /api/attractions` 公开只读端点，只返回已发布的景点；`city` 与 `topic` 为可选过滤参数，同时存在时 MUST 取交集；`page` 从 1 开始，`size` 默认 20、上限 50。成功响应 MUST 为 `{code, message, data}` 且 `code=0`，`data` 键集合 MUST 恰为 `items`、`page`、`size`、`total`、`hasMore`；`total` MUST 只计满足过滤条件的已发布景点数。

#### Scenario: 默认分页

- **WHEN** 数据集中有 25 条已发布景点且请求不带分页参数
- **THEN** 返回 HTTP 200 与 `code=0`
- **AND** `data.page` 为 1、`data.size` 为 20、`data.total` 为 25、`items` 长度为 20
- **AND** `hasMore` 为 `true`

#### Scenario: 超出末页

- **WHEN** 请求的 `page` 大于末页页码
- **THEN** 返回 HTTP 200 与 `code=0`，`items` 为 `[]`，`total` 保持真实总数
- **AND** `hasMore` 为 `false`

#### Scenario: 未知过滤值返回空页

- **WHEN** 携带格式合法但库中无匹配的 `city`（如 `atlantis`）或未知 `topic`
- **THEN** 返回 HTTP 200 与 `code=0`，`items` 为 `[]`、`total` 为 0、`hasMore` 为 `false`

#### Scenario: 双条件取交集

- **WHEN** 请求同时携带 `city=beijing` 与 `topic=history`
- **THEN** 每条 `items` 同时满足城市 `beijing` 与主题 `history`
- **AND** `total` 等于同时满足两条件的已发布景点数

### Requirement: 列表项字段边界

`items` 的每一项 MUST 只包含 `id`、`name`、`summary`、`imageUrl`、`rating`、`citySlug`、`cityName`、`topic`、`url` 九个字段；`id` MUST 为景点 slug 字符串，`rating` MUST 为数字，`url` MUST 为非空外链；城市内部主键等其余字段 MUST NOT 下发。

#### Scenario: 列表项键集合固定

- **WHEN** 列表端点成功返回
- **THEN** 每一项的键集合恰为上述九个字段

#### Scenario: 标识以字符串呈现

- **WHEN** 响应包含景点标识
- **THEN** `id` 为 JSON 字符串（slug），MUST NOT 为数字

#### Scenario: 城市信息随列表下发

- **WHEN** 响应包含北京景点
- **THEN** 该条的 `citySlug` 为 `beijing`、`cityName` 为 `北京`

### Requirement: 列表排序

列表端点 SHALL 按 `rating` 降序排列，评分相同时 MUST 按库内数值主键升序排列，保证同一数据集重复请求顺序稳定。

#### Scenario: 评分降序

- **WHEN** 请求列表且数据集中评分分别为 4.9、4.7、4.5
- **THEN** `items` 依次为 4.9、4.7、4.5 对应的景点

#### Scenario: 同分顺序稳定

- **WHEN** 两条景点评分相同且都在结果集中
- **THEN** 库内主键较小的一条排在前面
- **AND** 重复请求两次顺序完全相同

### Requirement: 列表参数校验

`page` 小于 1、`size` 小于 1 或大于 50、`city` / `topic` 不符合 kebab-case 格式时，系统 SHALL 返回 HTTP 400 与 `code=40000`，`data.fields` 指出具体字段，且 MUST NOT 返回部分数据。

#### Scenario: 分页参数越界

- **WHEN** 分别请求 `page=0`、`size=0` 与 `size=51`
- **THEN** 三次均返回 HTTP 400 与 `code=40000`
- **AND** `data.fields` 含对应字段名的项

#### Scenario: 过滤标识格式非法

- **WHEN** 携带 `city=Not_A_City` 请求列表
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 含 `field` 为 `city` 的项

### Requirement: 城市选项

系统 SHALL 提供 `GET /api/cities` 公开只读端点，返回启用中且未删除的城市选项数组；每项 MUST 只含 `slug` 与 `name` 两个字段，按库内数值主键升序排列；端点不提供分页参数。

#### Scenario: 返回形状

- **WHEN** 请求 `GET /api/cities`
- **THEN** 返回 HTTP 200 与 `code=0`，`data` 为数组
- **AND** 每一项的键集合恰为 `slug`、`name`

#### Scenario: 只含启用城市

- **WHEN** 数据集中存在 `disabled` 状态或已软删除的城市
- **THEN** 该城市不出现在 `data` 中

#### Scenario: 顺序稳定

- **WHEN** 种子数据中的城市主键依次为北京、上海、成都、西安、杭州
- **THEN** `data` 按该顺序返回五个城市

#### Scenario: 空集返回空数组

- **WHEN** 数据集中没有任何启用城市
- **THEN** 返回 HTTP 200 与 `code=0`，`data` 为 `[]`

### Requirement: 景点详情

系统 SHALL 提供 `GET /api/attractions/{slug}` 公开只读端点，返回单个已发布景点的完整详情；`slug` MUST 为 kebab-case 标识，格式非法时返回 HTTP 400 与 `code=40000` 且 `data.fields` 指出 `slug` 字段；景点不存在、未发布、已软删除或其所属城市已软删除时 MUST 返回 HTTP 404 与 `code=40400`，响应体 MUST NOT 携带景点数据。成功响应 MUST 为 `{code, message, data}` 且 `code=0`，`data` 为对象而非数组。

#### Scenario: 命中已发布景点

- **WHEN** 请求 `GET /api/attractions/forbidden-city-palace` 且该景点已发布
- **THEN** 返回 HTTP 200 与 `code=0`
- **AND** `data.id` 为 `forbidden-city-palace`

#### Scenario: 未发布或已软删除

- **WHEN** 请求的 slug 对应 `draft` 状态、已软删除的景点，或其所属城市已软删除
- **THEN** 返回 HTTP 404 与 `code=40400`
- **AND** 响应 `data` 为空，不包含该景点的任何字段

#### Scenario: 标识不存在

- **WHEN** 请求一个库中不存在的 slug（如 `atlantis-palace`）
- **THEN** 返回 HTTP 404 与 `code=40400`

#### Scenario: 标识格式非法

- **WHEN** 请求 `GET /api/attractions/Not_A_Slug`
- **THEN** 返回 HTTP 400 与 `code=40000`
- **AND** `data.fields` 含 `field` 为 `slug` 的项

### Requirement: 详情字段边界

详情响应的 `data` MUST 恰含 `id`、`name`、`summary`、`description`、`imageUrl`、`rating`、`citySlug`、`cityName`、`topic`、`address`、`openingHours`、`ticketPrice`、`bookingUrl` 十三个字段，MUST NOT 下发城市内部主键、运营状态、软删除标记等内部字段；`id` MUST 为景点 slug 字符串（MUST NOT 为数字），`rating` MUST 为数字，`description` MUST 为 Markdown 文本，`bookingUrl` MUST 为非空外链。

#### Scenario: 键集合固定

- **WHEN** 详情端点成功返回
- **THEN** `data` 的键集合恰为上述十三个字段

#### Scenario: 标识以字符串呈现

- **WHEN** 响应包含景点标识
- **THEN** `id` 为 JSON 字符串（slug），MUST NOT 为数字

#### Scenario: 城市与实用信息随详情下发

- **WHEN** 响应包含故宫博物院
- **THEN** `citySlug` 为 `beijing`、`cityName` 为 `北京`、`topic` 为 `history`
- **AND** `address`、`openingHours`、`ticketPrice` 均非空
