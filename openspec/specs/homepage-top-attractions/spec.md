# homepage-top-attractions Specification

## Purpose

首页热门景点能力：后端按评分降序、可选城市/主题条件返回景点摘要，前端在首页渲染可跳转的 TOP8 网格并在图片、空数据或请求失败时给出可见兜底，保证首页其余区块不受影响，并为筛选联动提供第二个内容端点。

## Requirements

### Requirement: 排序与数量裁剪

端点 SHALL 按 `rating` 降序返回景点，最多返回 `limit` 条；评分相同时 MUST 按 `id` 升序排列，保证同一数据集重复请求结果稳定。数据不足 `limit` 时 SHALL 返回实际条数，`data` MUST NOT 为 `null`。

#### Scenario: 默认查询返回 TOP8

- **WHEN** 客户端请求 `GET /api/home/attractions`（不带参数）
- **THEN** 返回 HTTP 200，`code=0`，`data` 为按评分降序的前 8 条
- **AND** `data` 长度不超过 8

#### Scenario: 评分相同顺序稳定

- **WHEN** 数据集中存在两条评分相同的景点
- **THEN** 按 `id` 升序排列
- **AND** 重复请求顺序一致

#### Scenario: 数据不足返回实际数量

- **WHEN** 数据集中仅有 3 条景点
- **THEN** 返回 3 条，`data` 为长度 3 的数组

#### Scenario: 自定义数量

- **WHEN** 请求 `GET /api/home/attractions?limit=2`
- **THEN** 仅返回评分最高的 2 条

### Requirement: 城市与主题过滤

端点 SHALL 支持可选的 `city` 与 `topic` 查询参数；参数存在时仅返回城市、主题与参数匹配的景点，两个参数同时存在时取交集。无匹配结果时 SHALL 返回空数组而非 `null`。

#### Scenario: 按城市过滤

- **WHEN** 请求 `GET /api/home/attractions?city=beijing`
- **THEN** 返回的每条景点城市均为 `beijing`

#### Scenario: 双条件取交集

- **WHEN** 请求 `GET /api/home/attractions?city=beijing&topic=history`
- **THEN** 返回的每条景点同时满足城市 `beijing` 与主题 `history`

#### Scenario: 无匹配返回空数组

- **WHEN** 请求的 `city` 在数据集中没有任何景点
- **THEN** 返回 HTTP 200，`code=0`，`data` 为 `[]`

### Requirement: 参数校验与错误语义

端点 SHALL 校验 `limit` 取值范围 1–50，`city` / `topic` 存在时 MUST 为 kebab-case 标识。参数越界或格式非法时 SHALL 返回 HTTP 400 与 `code=40000`，`message` 说明具体参数问题，且 MUST NOT 返回部分数据；`limit` 缺省时使用默认值 8。

#### Scenario: 数量越界

- **WHEN** 请求 `GET /api/home/attractions?limit=999`
- **THEN** 返回 HTTP 400，`code=40000`
- **AND** `data` 为空，不返回任何景点

#### Scenario: 非法城市标识

- **WHEN** 请求 `GET /api/home/attractions?city=Not_A_City`
- **THEN** 返回 HTTP 400，`code=40000`
- **AND** `message` 指明 `city` 格式不合法

#### Scenario: 缺省参数使用默认值

- **WHEN** 请求仅携带 `city` 参数
- **THEN** `limit` 按默认值 8 处理

### Requirement: 统一响应体与字段边界

成功响应 SHALL 使用 `{code, message, data}` 结构且 `code` 为 0；每条景点 MUST 仅包含 `id`、`name`、`imageUrl`、`rating`、`url`；城市、主题等内部字段 MUST NOT 下发。

#### Scenario: 成功响应结构

- **WHEN** 客户端请求 `GET /api/home/attractions`
- **THEN** 返回 HTTP 200，`code=0`，`message="ok"`，`data` 为数组

#### Scenario: 内部字段不下发

- **WHEN** 响应包含景点数据
- **THEN** 每条景点只有 `id`、`name`、`imageUrl`、`rating`、`url` 五个字段
- **AND** 响应中不存在 `city`、`topic`

### Requirement: 图片失败兜底

单张卡片配图加载失败时 SHALL 渲染占位块，名称与评分 MUST 仍完整可读，其余卡片 MUST 不受影响。

#### Scenario: 单图失败显示占位

- **WHEN** 某张景点配图加载失败
- **THEN** 该卡片显示图片占位
- **AND** 该卡片名称与评分仍可读

#### Scenario: 其余卡片不受影响

- **WHEN** 一张配图失败
- **THEN** 其他卡片配图与内容正常渲染

### Requirement: 空态与失败降级

接口返回空数组时区块 SHALL 展示「暂无热门景点」空态文案；请求失败时 SHALL 展示同样的可见空态，页面 MUST NOT 白屏或进入错误页，首页其余区块 MUST 正常渲染。

#### Scenario: 空数据空态

- **WHEN** 接口返回空数组
- **THEN** 区块展示「暂无热门景点」文案
- **AND** 不渲染任何景点卡片

#### Scenario: 后端不可用降级

- **WHEN** 后端不可用或响应异常
- **THEN** 区块展示「暂无热门景点」文案
- **AND** HERO、平台导航、运营卡片、热门帖子等其余区块正常显示

### Requirement: 筛选参数透传与隔离

首页 URL 携带 `city` / `topic` 时，景点请求 SHALL 携带同名参数；参数不存在时 MUST NOT 拼接空参数。各区块独立取数，任一区块失败 MUST NOT 影响其他区块渲染。

#### Scenario: 携带筛选参数请求

- **WHEN** 首页 URL 为 `/?city=beijing`
- **THEN** 景点请求为 `GET /api/home/attractions?city=beijing`

#### Scenario: 无筛选参数不拼空值

- **WHEN** 首页 URL 不含 `city` 与 `topic`
- **THEN** 景点请求不包含 `city=` 或 `topic=` 空参数

#### Scenario: 区块互不影响

- **WHEN** 景点请求失败而热门帖子请求成功
- **THEN** 景点区块显示空态
- **AND** 热门帖子区块正常渲染

### Requirement: 查看全部入口

首页热门景点区块 SHALL 在标题区域提供指向 `/attractions` 的站内链接，文案 MUST 含「查看全部」；链接 MUST 可键盘聚焦并有可见焦点环；移动端与桌面端 MUST 均可见。

#### Scenario: 点击进入列表页

- **WHEN** 用户点击「查看全部景点」链接
- **THEN** 同标签页进入 `/attractions`

#### Scenario: 空态时入口仍可用

- **WHEN** 景点接口返回空数组或请求失败
- **THEN** 区块仍展示「查看全部景点」入口

### Requirement: 网格渲染与详情跳转

首页热门景点区块 SHALL 渲染每张卡片的名称、配图与评分；卡片整体 MUST 为指向 `/attractions/{slug}` 站内详情页的链接（同标签页导航），MUST NOT 在新标签页打开外部链接，链接 MUST 可键盘聚焦。排版 MUST 为 mobile-first：移动端 2 列、桌面 4 列；配图 MUST 使用 `next/image` 优化加载。

#### Scenario: 渲染 TOP8

- **WHEN** 接口返回 8 条景点
- **THEN** 区块渲染 8 张卡片，各含名称、配图与评分文本

#### Scenario: 进入站内详情

- **WHEN** 用户点击任一张卡片
- **THEN** 同标签页进入该景点的站内详情页 `/attractions/{slug}`
- **AND** 链接可键盘聚焦

#### Scenario: 响应式网格

- **WHEN** 视口宽度小于 768px
- **THEN** 网格为 2 列；桌面端为 4 列
