# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
