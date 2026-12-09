# Spec Delta

## Purpose

首页热门景点区块在既有外链卡片、空态与降级行为不变的前提下，新增进入站内景点列表页的入口，让首页访客可以从「热门 TOP8」延伸到完整目录浏览。

## ADDED Requirements

### Requirement: 查看全部入口

首页热门景点区块 SHALL 在标题区域提供指向 `/attractions` 的站内链接，文案 MUST 含「查看全部」；链接 MUST 可键盘聚焦并有可见焦点环；移动端与桌面端 MUST 均可见。

#### Scenario: 点击进入列表页

- **WHEN** 用户点击「查看全部景点」链接
- **THEN** 同标签页进入 `/attractions`

#### Scenario: 空态时入口仍可用

- **WHEN** 景点接口返回空数组或请求失败
- **THEN** 区块仍展示「查看全部景点」入口
