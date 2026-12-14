# Spec Delta

## ADDED Requirements

### Requirement: 帖子详情作者区的私信入口

帖子详情页作者区 SHALL 在访客已登录且不是作者本人时提供指向 `/messages/new?to=<authorId>` 的「发私信」入口；作者本人查看自己的帖子时 MUST NOT 显示该入口；未登录访客 MUST NOT 显示该入口，MUST NOT 由该入口触发登录跳转。入口 MUST 有可访问名称且可键盘聚焦，MUST NOT 与作者名、头像的「无主页」约束冲突。

#### Scenario: 访客看到私信入口

- **WHEN** 已登录的非作者用户打开他人已发布帖子详情
- **THEN** 作者区出现指向 `/messages/new?to=<作者标识>` 的「发私信」入口
- **AND** 点击后进入与该作者的会话页

#### Scenario: 作者本人不显示

- **WHEN** 作者查看自己的帖子详情
- **THEN** 作者区不出现「发私信」入口

#### Scenario: 匿名访客不显示

- **WHEN** 未登录访客打开帖子详情
- **THEN** 作者区不出现「发私信」入口
- **AND** 页面其余内容正常渲染

#### Scenario: 作者名与头像仍不是链接

- **WHEN** 作者区渲染作者名与头像
- **THEN** 它们仍不链接到任何用户主页
- **AND** 仅「发私信」入口是可达的站内链接
