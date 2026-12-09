# Spec Delta

## ADDED Requirements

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
