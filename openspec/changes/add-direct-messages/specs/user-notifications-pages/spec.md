# Spec Delta

## ADDED Requirements

### Requirement: 通知条目中的私信入口

每条通知 MUST 提供一个「发私信」入口，指向 `/messages/new?to=<actorId>`；点击该入口 MUST NOT 触发该条的已读标记。入口 MUST 有可访问名称且可键盘聚焦。操作者账号已注销时入口仍可点击，由发起页呈现「该用户不可用」，本页不额外请求操作者状态。

#### Scenario: 从点赞通知发起私信

- **WHEN** 通知条目的操作者为用户 A
- **THEN** 条目出现指向 `/messages/new?to=<A 的标识>` 的「发私信」入口
- **AND** 点击后浏览器进入与 A 的会话页

#### Scenario: 私信入口不改变已读状态

- **WHEN** 点击某条未读通知上的「发私信」入口
- **THEN** 该通知仍保持未读
- **AND** 不产生标读请求

#### Scenario: 操作者已注销

- **WHEN** 点击一条操作者已注销的通知上的「发私信」入口
- **THEN** 发起页显示「该用户不可用」
- **AND** 不创建空会话
