# post-comments Specification

## Purpose

为已发布帖子提供读者之间的两层讨论：读者可以发表顶层评论、回复某条顶层评论、删除自己的评论，并按最新在前分页读取，使详情页能承载围绕一篇攻略的对话。

## Requirements

### Requirement: 发表顶层评论

已认证用户 SHALL 能对已发布帖子发表评论，作者标识 MUST 取自访问凭证；正文 MUST 为 1–2000 字符的纯文本，提交时 MUST NOT 做去除首尾空白以外的改写。

#### Scenario: 发表成功

- **WHEN** 携带有效凭证向一条已发布帖子提交 `content`
- **THEN** 返回 HTTP 200 与 `code=0`
- **AND** `data.parentCommentId` 为 `null`，`data.deleted` 为 `false`
- **AND** `data.authorId` 等于凭证 `sub`

#### Scenario: 正文为空被拒

- **WHEN** 提交空串或仅含空白的 `content`
- **THEN** 返回 HTTP 400 与 `code=40000`
- **AND** `data.fields` 中 `field` 为 `content`

#### Scenario: 正文超长被拒

- **WHEN** 提交 2001 个字符的 `content`
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 中 `field` 为 `content`

#### Scenario: 正文原样存储

- **WHEN** 提交首尾带空格、中间含换行的正文
- **THEN** 响应中的 `content` 与提交内容逐字相同，换行被保留

#### Scenario: 未登录被拒

- **WHEN** 未携带凭证提交合法正文
- **THEN** 返回 HTTP 401 与 `code=40100`

#### Scenario: 参数校验优先于鉴权

- **WHEN** 未携带凭证且 `content` 为空
- **THEN** 返回 HTTP 400 与 `code=40000`，而不是 401

### Requirement: 回复顶层评论

用户 SHALL 能回复一条未删除的顶层评论；`parentCommentId` MUST 指向同一篇帖子的顶层评论，指向回复、指向其他帖子的评论或指向已删除评论 MUST 被拒绝。

#### Scenario: 回复成功

- **WHEN** 携带有效凭证提交 `content` 与某条顶层评论的标识作为 `parentCommentId`
- **THEN** 返回 HTTP 200 与 `code=0`，`data.parentCommentId` 等于该顶层评论标识
- **AND** 该顶层评论的 `replyCount` 增加 1

#### Scenario: 对回复再回复被拒

- **WHEN** `parentCommentId` 指向一条回复
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 中 `field` 为 `parentCommentId`

#### Scenario: 父评论不属于该帖子

- **WHEN** `parentCommentId` 指向另一篇帖子的评论
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 中 `field` 为 `parentCommentId`

#### Scenario: 父评论已被删除

- **WHEN** `parentCommentId` 指向一条已软删除的评论
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 中 `field` 为 `parentCommentId`

### Requirement: 分页读取顶层评论

系统 SHALL 按最新在前返回该帖子的顶层评论分页，`size` 默认 20、上限 100；`total` MUST 只计可见的顶层评论；每条顶层评论 MUST 内联其全部未删除回复，回复按发表时间正序排列。

#### Scenario: 默认分页

- **WHEN** 一篇帖子有 25 条顶层评论，请求评论列表且不带参数
- **THEN** 返回 HTTP 200 与 `code=0`
- **AND** `data.page` 为 1、`data.size` 为 20、`data.total` 为 25，`items` 长度为 20

#### Scenario: 最新在前

- **WHEN** 先后发表两条顶层评论后请求第一页
- **THEN** 后发表的那条排在 `items` 前面

#### Scenario: 回复内联并按时间正序

- **WHEN** 某条顶层评论先后收到两条回复
- **THEN** 该条评论的 `replies` 长度为 2，顺序与发表先后一致
- **AND** `replyCount` 等于 `replies` 长度

#### Scenario: 匿名可读

- **WHEN** 不带任何凭证请求已发布帖子的评论列表
- **THEN** 返回 HTTP 200 与 `code=0`

#### Scenario: 分页参数越界

- **WHEN** 请求 `page=0` 或 `size=101`
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 指出具体字段

#### Scenario: 上限内的每页条数被接受

- **WHEN** 请求评论列表时携带 `size=100`
- **THEN** 返回 HTTP 200 与 `code=0`，`items` 长度不超过 100

#### Scenario: 评论列表不提供游标参数

- **WHEN** 请求评论列表时额外携带 `cursor`
- **THEN** 该参数不改变返回的条目范围，结果与不携带时一致

### Requirement: 已删除评论以占位呈现

被软删除的顶层评论 MUST 在其仍有未删除回复时保留位置并标记 `deleted=true`，其正文与作者信息 MUST NOT 下发；没有未删除回复的已删除评论 MUST NOT 出现在列表，也 MUST NOT 计入 `total`。

#### Scenario: 有回复的已删除评论

- **WHEN** 一条有两个回复的顶层评论被删除后请求第一页
- **THEN** 该条仍在 `items` 中且 `deleted` 为 `true`
- **AND** `content`、`authorId`、`authorName` 均为 `null`
- **AND** `replies` 仍完整返回

#### Scenario: 无回复的已删除评论

- **WHEN** 一条没有回复的顶层评论被删除后请求第一页
- **THEN** 该条不在 `items` 中，`total` 相应减少

### Requirement: 评论沿袭帖子可见性

评论的读取与发表 MUST 沿袭帖子自身的可见性判定：不存在、已软删除或他人草稿的帖子 MUST 返回与标识不存在完全相同的 404；作者本人 MUST NOT 能对自己的草稿发表评论。

#### Scenario: 他人草稿的评论列表

- **WHEN** 请求他人草稿帖子的评论列表
- **THEN** 返回 HTTP 404 与 `code=40400`，与请求不存在的标识一致

#### Scenario: 已删除帖子的评论列表

- **WHEN** 请求一篇已删除帖子的评论列表
- **THEN** 返回 HTTP 404 与 `code=40400`

#### Scenario: 对草稿发表评论

- **WHEN** 作者携带有效凭证向自己的草稿提交评论
- **THEN** 返回 HTTP 400 与 `code=40001`，提示草稿不可互动

### Requirement: 删除自己的评论

评论作者 SHALL 能删除自己的评论；删除 MUST 为软删除，他人的删除请求 MUST 返回 `40302`，重复删除与不存在同形。

#### Scenario: 作者删除自己的评论

- **WHEN** 携带评论作者凭证提交 `DELETE`
- **THEN** 返回 HTTP 200 与 `code=0`，`data` 为 `null`
- **AND** 再次读取该评论列表时该条 `deleted` 为 `true`

#### Scenario: 非作者删除被拒

- **WHEN** 携带另一个账号的有效凭证删除他人评论
- **THEN** 返回 HTTP 403 与 `code=40302`
- **AND** 该评论内容仍可读

#### Scenario: 重复删除与不存在同形

- **WHEN** 对已删除的评论再次提交 `DELETE`，或对不存在的评论提交 `DELETE`
- **THEN** 两次均返回 HTTP 404 与 `code=40400`

### Requirement: 评论作者展示名由标识派生

评论 MUST 下发 `authorName` 字段，其取值 MUST 由作者标识派生为 `用户` 加标识的后 6 位数字；该字段的形状 MUST 在接入真实昵称后保持不变。

#### Scenario: 派生规则

- **WHEN** 某条评论的作者标识以 `89012345` 结尾
- **THEN** 该评论的 `authorName` 为 `用户012345`

#### Scenario: 标识不足六位

- **WHEN** 作者标识不足 6 位
- **THEN** `authorName` 使用该标识的全部数字，不补零
