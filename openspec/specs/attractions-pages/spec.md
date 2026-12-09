# attractions-pages Specification

## Purpose

为站内游客提供完整的景点浏览面：`/attractions` 列表页把库内景点以卡片网格呈现，支持城市/主题筛选与页码翻页，筛选状态编码在 URL 中可分享；空数据、后端不可达与加载中都有可见呈现，不白屏。首页热门景点区块提供进入列表页的入口。

## Requirements

### Requirement: 列表页渲染

`/attractions` 页面 SHALL 以卡片网格渲染已发布景点；每张卡片 MUST 含封面图、名称、简介、城市名、主题标签与评分；整卡 MUST 为指向 `/attractions/{slug}` 站内详情页的链接（同标签页导航），MUST NOT 在新标签页打开外部预订地址；排版 MUST 为 mobile-first：移动端 1 列、`md` 起 2 列、`lg` 起 3 列；封面图 MUST 使用 `next/image` 并带描述性 `alt`，加载失败时渲染占位且文字信息仍可读。

#### Scenario: 渲染景点卡片

- **WHEN** 后端返回 6 条景点
- **THEN** 页面渲染 6 张卡片，各含名称、简介、城市名、主题标签与评分文本

#### Scenario: 卡片跳转站内详情

- **WHEN** 用户点击任一张景点卡片
- **THEN** 同标签页进入该景点的详情页 `/attractions/{slug}`
- **AND** 链接可键盘聚焦

#### Scenario: 响应式网格

- **WHEN** 视口宽度小于 768px
- **THEN** 网格为 1 列；`md` 起为 2 列、`lg` 起为 3 列

#### Scenario: 单图失败兜底

- **WHEN** 某张卡片封面加载失败
- **THEN** 该卡片显示图片占位，名称与评分仍可读，其余卡片不受影响

### Requirement: 城市与主题筛选

页面 SHALL 支持通过 URL 查询参数 `city` 与 `topic` 筛选景点；城市选项 MUST 来自 `GET /api/cities` 的真实返回，主题选项为固定的 `history`、`nature`、`city-walk`、`food` 四个取值；筛选变更 MUST 反映在 URL 中且可分享、可前进后退；不在选项清单内的参数值 MUST 按未筛选处理，且 MUST NOT 透传给后端。

#### Scenario: 按城市筛选

- **WHEN** 用户选择城市「杭州」
- **THEN** 列表只包含杭州景点，URL 含 `city=hangzhou`
- **AND** 分享该 URL 的访客看到同样的筛选结果

#### Scenario: 组合筛选

- **WHEN** URL 同时含 `city=beijing` 与 `topic=history`
- **THEN** 页面请求同时携带两个参数，列表只显示交集结果

#### Scenario: 非法参数值忽略

- **WHEN** URL 含 `city=atlantis`（不在城市选项中）或 `topic=shopping`
- **THEN** 页面按未筛选处理该参数
- **AND** 请求中不携带该非法值

#### Scenario: 城市选项真源

- **WHEN** 后端城市选项包含杭州（`hangzhou`）
- **THEN** 筛选下拉中出现「杭州」选项

### Requirement: 页码翻页

页面 SHALL 支持 URL 查询参数 `page` 翻页（从 1 开始）；存在下一页（`hasMore=true`）时 MUST 提供可用的「下一页」入口，`page` 大于 1 时 MUST 提供「上一页」入口；翻页 MUST 保留当前筛选条件。

#### Scenario: 翻到下一页

- **WHEN** 第一页 `hasMore` 为 `true` 且用户点击「下一页」
- **THEN** URL 变为 `page=2` 并保留 `city` / `topic` 参数
- **AND** 列表渲染第二页条目

#### Scenario: 末页禁用下一页

- **WHEN** 当前页 `hasMore` 为 `false`
- **THEN** 「下一页」不可用或不可见

### Requirement: 页面状态呈现

页面 MUST 区分三种状态：加载中展示骨架占位；后端不可达展示错误态（可读文案 + 重试入口），MUST NOT 白屏；返回空集时展示空态文案，MUST NOT 与错误态混同；空态在有筛选条件时 MUST 提供清除筛选的入口。

#### Scenario: 后端不可达

- **WHEN** 后端请求失败
- **THEN** 页面展示错误文案与重试入口，MUST NOT 显示空态文案

#### Scenario: 筛选无结果

- **WHEN** 带筛选条件请求返回空集
- **THEN** 页面展示空态文案与「清除筛选」入口

### Requirement: 页面元信息与入口

`/attractions` 页面 SHALL 提供页面标题与描述 metadata；首页热门景点区块 SHALL 提供指向 `/attractions` 的站内链接（文案含「查看全部」），链接 MUST 可键盘聚焦。

#### Scenario: 打开列表页入口

- **WHEN** 用户在首页点击热门景点区块的「查看全部景点」
- **THEN** 同标签页进入 `/attractions`

#### Scenario: 元信息存在

- **WHEN** 访问 `/attractions`
- **THEN** 页面 `<title>` 与描述非空

### Requirement: 详情页内容

`/attractions/{slug}` 详情页 SHALL 渲染单个已发布景点的完整信息：名称、封面图（`next/image` 且带描述性 `alt`，加载失败渲染占位）、城市名与主题标签、评分、简介、Markdown 正文（标题、段落、列表等按语义渲染）、地址、开放时间与票价的实用信息区块，以及指向预订地址的「预订」外链（新标签页打开且带 `rel="noopener noreferrer"`）；页面 MUST 提供返回 `/attractions` 列表的站内入口；任一区块数据缺失或封面失败时 MUST 保持其余内容可读。

#### Scenario: 渲染完整详情

- **WHEN** 用户访问已发布景点 `forbidden-city-palace` 的详情页
- **THEN** 页面渲染名称、评分、城市与主题、简介、Markdown 正文、地址、开放时间与票价
- **AND** 提供「预订」外链与返回列表入口

#### Scenario: 预订外链新标签打开

- **WHEN** 用户点击「预订」外链
- **THEN** 在新标签页打开该景点的预订地址
- **AND** 链接带 `rel="noopener noreferrer"`

#### Scenario: 封面失败兜底

- **WHEN** 详情页封面图加载失败
- **THEN** 封面位置显示占位，名称、正文与实用信息仍可读

### Requirement: 详情页状态与元信息

详情页 MUST 区分三种状态：后端不可达展示错误态（可读文案 + 重试入口），MUST NOT 白屏；slug 不存在、景点不可见（未发布或已软删除）时 MUST 渲染 404 页面，MUST NOT 与错误态混同；加载中展示骨架占位。页面 MUST 提供包含景点名称的标题 metadata 与非空描述。

#### Scenario: 景点不存在

- **WHEN** 用户访问不存在的 slug 或不可见景点的详情页
- **THEN** 页面渲染 404，而非错误态或空内容

#### Scenario: 后端不可达

- **WHEN** 详情请求因后端不可达而失败
- **THEN** 页面展示错误文案与重试入口，MUST NOT 渲染 404

#### Scenario: 元信息存在

- **WHEN** 访问已发布景点详情页
- **THEN** 页面 `<title>` 含景点名称且描述非空
