# homepage-ops-cards Specification

## Purpose

首页运营卡片能力：后端以静态配置提供上架运营卡片，前端在首页渲染带图片与外链的运营位，并在空数据或请求失败时静默降级，保证首页不被单个区块拖垮，同时为后续数据单元确立统一的取数与降级模式。

## Requirements

### Requirement: 上架过滤、排序与数量裁剪

端点 SHALL 仅返回 `status=active` 的卡片，按 `sortOrder` 升序排列，最多返回 3 条；`status=hidden` 的卡片 MUST NOT 出现在响应中。

#### Scenario: 按配置顺序返回上架卡片

- **WHEN** 配置存在 3 条上架卡片，`sortOrder` 分别为 2、1、3
- **THEN** 响应 `data` 含 3 条卡片，顺序为 `sortOrder` 1、2、3

#### Scenario: 超过上限只返回前 3 条

- **WHEN** 配置存在 5 条上架卡片
- **THEN** 响应 `data` 只包含 `sortOrder` 最靠前的 3 条

#### Scenario: 下架卡片被过滤

- **WHEN** 配置为 2 条上架 + 1 条 `status=hidden`
- **THEN** 响应 `data` 仅含 2 条上架卡片

#### Scenario: 空配置返回空数组

- **WHEN** 配置文件无上架卡片或为空数组
- **THEN** 响应 `{code: 0}`，`data` 为 `[]` 而非 `null`

### Requirement: 统一响应体与字段边界

端点 SHALL 使用统一响应体 `{code, message, data}`，成功时 `code` 为 0；每条卡片 MUST 仅包含 `id`、`title`、`imageUrl`、`linkUrl`，内部字段 `status` 与 `sortOrder` MUST NOT 下发。

#### Scenario: 成功响应结构

- **WHEN** 客户端请求 `GET /api/home/ops-cards`
- **THEN** 返回 HTTP 200，`code=0`，`message="ok"`，`data` 为数组

#### Scenario: 内部字段不下发

- **WHEN** 响应包含卡片数据
- **THEN** 每张卡片只有 `id`、`title`、`imageUrl`、`linkUrl` 四个字段
- **AND** 响应中不存在 `status` 与 `sortOrder`

### Requirement: 卡片渲染与跳转

首页运营卡片区块 SHALL 渲染每张卡片的标题、图片与跳转链接，卡片整体可点击并在新标签页打开外链；排版 MUST 为 mobile-first：移动端单列，桌面端多列。

#### Scenario: 渲染卡片内容

- **WHEN** 接口返回 3 张卡片
- **THEN** 首页展示 3 张卡片，各含标题、图片与链接
- **AND** 图片通过 `next/image` 渲染

#### Scenario: 新标签页打开外链

- **WHEN** 用户点击任一张卡片
- **THEN** 在新标签页打开该卡片的 `linkUrl`
- **AND** 链接带 `rel="noopener noreferrer"` 且可键盘聚焦

#### Scenario: 响应式排布

- **WHEN** 视口宽度小于 768px
- **THEN** 卡片单列纵排且无横向溢出
- **AND** 视口达到桌面宽度后按多列排布

### Requirement: 空数据静默与失败降级

当接口返回空数组或请求失败时，运营卡片区块 MUST NOT 渲染任何可见内容（不显示骨架、不显示空态文案），首页其余区块 MUST 正常渲染。

#### Scenario: 空数据不渲染区块

- **WHEN** 接口返回空数组
- **THEN** 首页不渲染任何运营卡片，也不显示骨架或空态文案
- **AND** HERO、平台导航等其余区块正常显示

#### Scenario: 请求失败区块级降级

- **WHEN** 后端不可用或响应异常
- **THEN** 运营卡片区块无可见内容、页面不白屏、不进入错误页
- **AND** 首页其余区块正常显示

### Requirement: 卡片图片兜底

卡片图片加载失败时，系统 SHALL 在该卡片位置渲染占位（色块或默认图），卡片的标题与跳转链接 MUST 仍然可用。

#### Scenario: 图片加载失败

- **WHEN** 某张卡片的图片资源加载失败
- **THEN** 该卡片显示占位色块
- **AND** 标题与跳转链接仍可点击

### Requirement: 筛选隔离

运营卡片请求 MUST NOT 携带 `city`、`topic` 等筛选参数，卡片内容不随首页筛选变化。

#### Scenario: 请求不携带筛选参数

- **WHEN** 首页发起运营卡片请求
- **THEN** 请求 URL 不包含 `city` 或 `topic` 查询参数
