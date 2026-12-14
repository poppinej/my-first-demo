# Spec Delta

## ADDED Requirements

### Requirement: 收藏产生作者可见的具名通知

收藏成功时系统 SHALL 为帖子作者生成一条 `post_collect` 通知，包含收藏者标识、展示名与头像；收藏者与帖子作者为同一账号时 MUST NOT 生成通知；取消收藏 MUST 撤回该通知。该行为 MUST NOT 改变「我的收藏」列表只对本人开放的既有口径：作者收到的是「谁收藏了我的帖子」，不是他人的收藏夹内容。

#### Scenario: 作者收到收藏通知

- **WHEN** 用户 A 收藏用户 B 的已发布帖子
- **THEN** B 收到一条 `post_collect` 通知
- **AND** 条目中 `actorId`、`actorName`、`actorAvatar` 指向 A

#### Scenario: 收藏自己的帖子

- **WHEN** 用户 B 收藏自己的帖子
- **THEN** B 不收到任何通知

#### Scenario: 取消收藏撤回通知

- **WHEN** A 取消对 B 帖子的收藏
- **THEN** 该 `post_collect` 通知从 B 的列表中消失

#### Scenario: 收藏列表口径不变

- **WHEN** A 收藏 B 的帖子后，B 请求自己的收藏列表
- **THEN** B 的收藏列表中不出现该帖子
- **AND** 只有 A 本人的收藏列表包含它
