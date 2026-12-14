# Spec Delta

## MODIFIED Requirements

### Requirement: 评论作者展示名由标识派生

评论 MUST 下发 `authorName` 与 `authorAvatar` 两个字段。`authorName` MUST 优先取作者昵称；作者未设置昵称时 MUST 回退为 `用户` 加标识的后 6 位数字；该字段类型 MUST 恒为字符串，形状在接入真实昵称后保持不变。`authorAvatar` MUST 为作者头像地址或 `null`，MUST NOT 用空串代替。

#### Scenario: 作者有昵称

- **WHEN** 评论作者的昵称为 `山野旅人`
- **THEN** 该评论的 `authorName` 为 `山野旅人`

#### Scenario: 派生规则

- **WHEN** 某条评论的作者标识以 `89012345` 结尾，且作者未设置昵称
- **THEN** 该评论的 `authorName` 为 `用户012345`

#### Scenario: 作者无昵称时按标识派生

- **WHEN** 作者未设置昵称且标识以 `89012345` 结尾
- **THEN** 该评论的 `authorName` 为 `用户012345`

#### Scenario: 标识不足六位

- **WHEN** 作者未设置昵称且标识不足 6 位
- **THEN** `authorName` 使用该标识的全部数字，不补零

#### Scenario: 头像有值

- **WHEN** 评论作者已保存头像地址
- **THEN** 该评论的 `authorAvatar` 为该地址

#### Scenario: 头像为空

- **WHEN** 评论作者未设置头像
- **THEN** 该评论的 `authorAvatar` 为 `null`
- **AND** 不出现空字符串
