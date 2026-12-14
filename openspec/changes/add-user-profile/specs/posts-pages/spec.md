# Spec Delta

## ADDED Requirements

### Requirement: 帖子列表与详情展示作者信息

帖子列表卡片与详情页 SHALL 展示作者名与头像；`authorName` 为空时 MUST 使用派生名；无头像或图片加载失败时 MUST 渲染首字符圆形占位，MUST NOT 出现破图；作者信息 MUST NOT 阻塞正文渲染；作者名与头像 MUST NOT 链接到尚未提供的用户主页。

#### Scenario: 列表卡片展示作者

- **WHEN** 公开列表任意一项返回 `authorName`
- **THEN** 卡片上出现该名称
- **AND** 作者信息不替换标题与标签

#### Scenario: 详情页展示作者与头像

- **WHEN** 打开已发布帖子详情
- **THEN** 正文上方出现作者名与头像
- **AND** 头像有描述性 `alt`

#### Scenario: 无头像时首字符占位

- **WHEN** 作者未设置头像
- **THEN** 展示作者名首字符的圆形占位
- **AND** 不发起头像图片请求

#### Scenario: 头像加载失败

- **WHEN** 头像地址指向不可加载的资源
- **THEN** 该位置切换为首字符占位
- **AND** 正文与评论不受影响

#### Scenario: 不提供未实现的用户主页

- **WHEN** 用户点击或键盘聚焦作者名与头像
- **THEN** 不跳转到任何用户主页
