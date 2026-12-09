# attractions-catalog Specification

## Purpose

景点与城市作为可运营的目录数据落库：城市以唯一 slug 被景点引用，景点具备首期内容与实用信息字段，首页景点端点在行为不变的前提下改以数据库为唯一数据源。

## Requirements

### Requirement: 景点目录以数据库为唯一数据源

系统 SHALL 把景点与所属城市存入数据库，首页景点端点 MUST 返回数据库中的当前数据；修改库中数据后，端点输出 MUST 相应变化，无需修改代码或静态文件。

#### Scenario: 新增景点后端点可见

- **WHEN** 向数据库插入一条已发布的景点并重启后端，再请求 `GET /api/home/attractions`
- **THEN** 返回 HTTP 200 且 `data` 包含该景点，排序仍按评分降序

#### Scenario: 重启后种子数据仍可读

- **WHEN** 后端进程重启后请求 `GET /api/home/attractions`（不带参数）
- **THEN** 返回 10 条种子景点中评分最高的 8 条，每条的字段集合与既有契约一致

### Requirement: 景点归属唯一城市

每个已入库景点 MUST 归属一个已存在的城市；城市以 kebab-case `slug` 唯一标识，同一 `slug` MUST NOT 重复入库。种子数据中的每条景点 MUST 能解析到其所属城市；景点写入路径的引用校验随后续写入 API 交付。

#### Scenario: 重复城市 slug 被拒绝

- **WHEN** 尝试插入两条 `slug` 相同的城市记录
- **THEN** 第二次写入被拒绝，已存在的城市不变

#### Scenario: 景点城市过滤与引用一致

- **WHEN** 请求 `GET /api/home/attractions?city=beijing`
- **THEN** 返回的每条景点的所属城市 `slug` 均为 `beijing`

### Requirement: 只有已发布景点对外可见

首页景点端点 MUST 只返回已发布且未软删除的景点；草稿或归档状态的景点 MUST NOT 出现在响应中，也不得占用 `limit` 名额。

#### Scenario: 草稿景点不可见

- **WHEN** 库中存在一条草稿状态的景点，请求 `GET /api/home/attractions` 且 `limit` 小于景点总数
- **THEN** 响应不包含该景点，返回条数与其他记录不变

### Requirement: 种子数据覆盖首期字段

迁移 MUST 预置 5 个城市与 10 条景点；每条种子景点 MUST 含中文名、摘要、Markdown 正文、封面地址、所属城市、主题、评分、地址、开放时间、门票价格、购票链接、状态与精选排序，供后续列表页与详情页消费。

#### Scenario: 种子内容完整

- **WHEN** 在全新数据库上执行迁移后查询景点表
- **THEN** 存在 10 条景点与 5 条城市，每条景点的首期必备字段均有值（英文名可空），且每条景点的城市引用都能在 `cities` 表中找到
