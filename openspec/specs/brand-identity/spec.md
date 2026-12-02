# brand-identity Specification

## Purpose

定义 WanderChina 在对外可见面的品牌一致性：品牌名唯一来源、浏览器标题与描述、站点图标、社交分享元数据，确保用户与搜索引擎接触到的品牌信息统一且不再出现脚手架占位名。

## Requirements

### Requirement: 品牌名唯一来源

系统 SHALL 以「WanderChina」作为唯一对外品牌名；所有对外可见的品牌文案、页面元数据与分享信息 MUST 使用该名称，MUST NOT 出现「Learn App」「脚手架」等占位名。

#### Scenario: 品牌名在对外可见处统一

- **WHEN** 用户打开首页并查看浏览器标签页、首屏与分享卡片
- **THEN** 三处展示的品牌名均为 WanderChina
- **AND** 不出现「Learn App」或「脚手架」字样

### Requirement: 浏览器标题与描述

系统 SHALL 为每个页面提供含品牌名的标题与描述：标题包含「WanderChina」，描述说明产品定位（面向外国游客的中国旅行入口）。

#### Scenario: 首页标题与描述

- **WHEN** 用户打开首页 `/`
- **THEN** 浏览器标签页标题包含 WanderChina
- **AND** 页面描述不包含占位项目名，且表明中国旅行的产品定位

### Requirement: 站点图标

系统 SHALL 提供站点图标资源，浏览器请求图标地址时返回可用的品牌图标，标签页与收藏夹不再显示空白默认图标。

#### Scenario: 图标可访问

- **WHEN** 浏览器按站点声明请求图标地址
- **THEN** 返回 HTTP 200 且内容为品牌图标资源

### Requirement: 社交分享元数据

系统 SHALL 输出 Open Graph 元数据（`og:title`、`og:description`、`og:image`），分享链接时展示品牌名与产品定位文案。

#### Scenario: 分享元数据完整

- **WHEN** 抓取首页渲染的 HTML
- **THEN** 存在 `og:title`、`og:description`、`og:image` 三个标签
- **AND** `og:title` 包含 WanderChina

#### Scenario: 分享图片可访问

- **WHEN** 请求 `og:image` 指向的地址
- **THEN** 返回 HTTP 200 且内容为图片资源
