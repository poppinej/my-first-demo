# Spec Delta

## REMOVED Requirements

### Requirement: 网格渲染与外链

**Reason**: 景点详情页上线后，首页热门景点卡片改为站内跳转详情页，不再在新标签页打开外部预订地址；预订外链移入详情页内部。

**Migration**: 无需数据迁移；站内详情页内提供「预订」外链，用户仍可到达原预订地址。首页既有测试改为断言站内链接。

## ADDED Requirements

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
