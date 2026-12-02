# homepage-hot-posts Specification

## Purpose

首页热门帖子能力：后端按时间窗口、热度与城市/主题条件返回帖子摘要，前端在首页渲染可跳转的 TOP5 列表，并在空数据或请求失败时给出可见空态，保证首页其余区块不受影响，同时为后续内容单元确立带参取数的统一口径。

## Requirements

### Requirement: 时间窗口与热度排序

端点 SHALL 仅返回发布时间落在近 `days` 日窗口内的帖子，按热度值降序排列，并最多返回 `limit` 条。热度值相同时 MUST 使用确定的次级顺序（发布时间较新优先，再按标识升序），保证同一数据集重复请求结果稳定。

#### Scenario: 默认查询返回近 7 日 TOP5

- **WHEN** 客户端请求 `GET /api/home/hot-posts`（不带参数）
- **THEN** 返回近 7 日内、按热度降序的前 5 条帖子
- **AND** `data` 为数组，长度不超过 5

#### Scenario: 窗口外的帖子被排除

- **WHEN** 数据集中存在一条发布时间为 8 天前的高热帖子
- **THEN** 该帖子不出现在默认查询结果中
- **AND** 其余窗口内帖子顺序不受影响

#### Scenario: 热度相同顺序稳定

- **WHEN** 两条帖子热度值相同且都在窗口内
- **THEN** 发布时间较新的排在前面
- **AND** 发布时间也相同时按标识升序排列

#### Scenario: 自定义窗口与数量

- **WHEN** 请求 `GET /api/home/hot-posts?days=30&limit=10`
- **THEN** 返回近 30 日内、按热度降序的前 10 条（数据不足时返回实际条数）

### Requirement: 城市与主题过滤

端点 SHALL 支持可选的 `city` 与 `topic` 查询参数；参数存在时仅返回城市、主题与参数匹配的帖子，两个参数同时存在时取交集。无匹配结果时 SHALL 返回空数组而非 `null`。

#### Scenario: 按城市过滤

- **WHEN** 请求 `GET /api/home/hot-posts?city=chengdu`
- **THEN** 返回的每条帖子城市均为 `chengdu`

#### Scenario: 双条件取交集

- **WHEN** 请求 `GET /api/home/hot-posts?city=beijing&topic=history`
- **THEN** 返回的每条帖子同时满足城市 `beijing` 与主题 `history`

#### Scenario: 无匹配返回空数组

- **WHEN** 请求的 `city` 在数据集中没有任何帖子
- **THEN** 返回 HTTP 200，`code=0`，`data` 为 `[]`

### Requirement: 参数校验与错误语义

端点 SHALL 校验 `days`（1–30）与 `limit`（1–50）的取值范围，`city` / `topic` 存在时 MUST 为 kebab-case 标识。参数越界或格式非法时 SHALL 返回 HTTP 400 与 `code=40000`，`message` 说明具体参数问题，且 MUST NOT 返回部分数据；参数缺省时使用默认值 `days=7`、`limit=5`。

#### Scenario: 数量越界

- **WHEN** 请求 `GET /api/home/hot-posts?limit=999`
- **THEN** 返回 HTTP 400，`code=40000`
- **AND** `data` 为空，不返回任何帖子

#### Scenario: 时间窗口越界

- **WHEN** 请求 `GET /api/home/hot-posts?days=0`
- **THEN** 返回 HTTP 400，`code=40000`
- **AND** `message` 指明 `days` 不合法

#### Scenario: 缺省参数使用默认值

- **WHEN** 请求仅携带 `city` 参数
- **THEN** 其余参数按默认值处理（近 7 日、最多 5 条）

#### Scenario: 非法城市标识

- **WHEN** 请求 `GET /api/home/hot-posts?city=Not_A_City`
- **THEN** 返回 HTTP 400，`code=40000`
- **AND** `message` 指明 `city` 格式不合法

### Requirement: 统一响应体与字段边界

成功响应 SHALL 使用 `{code, message, data}` 结构且 `code` 为 0；每条帖子 MUST 仅包含 `id`、`title`、`source`、`heatScore`、`url`，`source` 取值 MUST 为 `reddit` 或 `youtube`；发布时间、城市、主题等内部字段 MUST NOT 下发。

#### Scenario: 成功响应结构

- **WHEN** 客户端请求 `GET /api/home/hot-posts`
- **THEN** 返回 HTTP 200，`code=0`，`message="ok"`，`data` 为数组

#### Scenario: 内部字段不下发

- **WHEN** 响应包含帖子数据
- **THEN** 每条帖子只有 `id`、`title`、`source`、`heatScore`、`url` 五个字段
- **AND** 响应中不存在 `publishedAt`、`city`、`topic`

### Requirement: 列表渲染与外链

首页热门帖子区块 SHALL 渲染每条帖子的标题、来源标识与热度值；每行整体为新标签页外链，链接 MUST 带 `rel="noopener noreferrer"` 且可键盘聚焦。排版 MUST 为 mobile-first：移动端单列、标题可换行且不横向溢出。

#### Scenario: 渲染 TOP5

- **WHEN** 接口返回 5 条帖子
- **THEN** 区块渲染 5 行，各含标题、来源标识与热度文本

#### Scenario: 新标签外链

- **WHEN** 用户点击任一行
- **THEN** 在新标签页打开该帖子的原始链接
- **AND** 链接可键盘聚焦

#### Scenario: 移动端不溢出

- **WHEN** 视口宽度小于 768px
- **THEN** 列表单列纵排，长标题换行而非横向滚动

### Requirement: 空态与失败降级

接口返回空数组时区块 SHALL 展示「暂无热门帖子」空态文案；请求失败时 SHALL 展示同样的可见空态，页面 MUST NOT 白屏或进入错误页，首页其余区块 MUST 正常渲染。

#### Scenario: 空数据空态

- **WHEN** 接口返回空数组
- **THEN** 区块展示「暂无热门帖子」文案
- **AND** 不渲染任何帖子行

#### Scenario: 后端不可用降级

- **WHEN** 后端不可用或响应异常
- **THEN** 区块展示「暂无热门帖子」文案
- **AND** HERO、平台导航、运营卡片等其余区块正常显示

### Requirement: 筛选参数透传与隔离

首页 URL 携带 `city` / `topic` 时，热门帖子请求 SHALL 携带同名参数；参数不存在时 MUST NOT 拼接空参数。运营卡片请求 MUST NOT 受筛选参数影响。

#### Scenario: 携带筛选参数请求

- **WHEN** 首页 URL 为 `/?city=chengdu`
- **THEN** 热门帖子请求为 `GET /api/home/hot-posts?city=chengdu`

#### Scenario: 无筛选参数不拼空值

- **WHEN** 首页 URL 不含 `city` 与 `topic`
- **THEN** 热门帖子请求不包含 `city=` 或 `topic=` 空参数

#### Scenario: 运营卡片不联动

- **WHEN** 首页 URL 为 `/?city=chengdu&topic=food`
- **THEN** 运营卡片请求仍不包含 `city` 与 `topic`
- **AND** 运营卡片内容保持不变
