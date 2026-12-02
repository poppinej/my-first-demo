# homepage-shell Specification

## Purpose

wanderchina 产品首页的布局骨架：六个具名区块插槽按固定顺序排布，空插槽渲染骨架占位，mobile-first 响应式栅格，为其余首页单元提供统一挂载位。

## Requirements

### Requirement: 六插槽固定顺序渲染

产品首页 SHALL 按固定顺序渲染 hero、platform-nav、ops-cards、city-topic-filter、hot-posts、top-attractions 六个具名插槽，顺序不随传入内容变化。

#### Scenario: 完整渲染

- **WHEN** 六个插槽均传入内容
- **THEN** 页面自上而下依序渲染 hero、platform-nav、ops-cards、city-topic-filter、hot-posts、top-attractions

#### Scenario: 单个空插槽

- **WHEN** 仅 hot-posts 插槽未传入内容
- **THEN** hot-posts 位置渲染骨架占位，其余区块顺序与渲染不受影响

#### Scenario: 全部空插槽

- **WHEN** 所有插槽均为空
- **THEN** 页面渲染六个骨架占位区块，布局不塌陷、不空白

### Requirement: 空插槽渲染骨架占位

WHEN 任一插槽未传入内容 THEN 首页 SHALL 在该插槽位置渲染骨架占位组件，而非空白或布局塌陷。

#### Scenario: 空插槽骨架

- **WHEN** hero 与 ops-cards 插槽均未传入内容
- **THEN** 两个位置分别渲染骨架占位组件

### Requirement: 响应式栅格

首页布局 SHALL 采用 mobile-first 响应式：移动端宽度下全部区块单列纵排且无横向溢出；桌面端宽度下内容区限宽居中并按栅格多列排布。

#### Scenario: 移动端单列

- **WHEN** 视口宽度小于 768px
- **THEN** 全部区块单列纵排，无横向滚动条

#### Scenario: 桌面端多列栅格

- **WHEN** 视口宽度不小于 1024px
- **THEN** 内容区限宽居中，相邻小区块按栅格多列排布
