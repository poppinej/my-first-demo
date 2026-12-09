# post-votes Specification

## Purpose

让读者对已发布帖子表达赞成或反对，并把每个账号对每篇帖子的票限制为最多一条；取消与改投都要立即反映在计数与调用方自己的状态上，使详情页能稳定显示 "赞 / 踩 / 我的选择"。

## Requirements

### Requirement: 投票切换

已认证用户 SHALL 能对已发布帖子投 `up` 或 `down`：该用户对此帖子当前无票时 MUST 创建，与现有票相同时 MUST 取消该票，与现有票不同时 MUST 切换为提交的取值。

#### Scenario: 首次投票

- **WHEN** 携带有效凭证对一条已发布帖子提交 `type=up`，且此前从未投过票
- **THEN** 返回 HTTP 200 与 `code=0`
- **AND** `data.userVote` 为 `up`，`data.upCount` 比请求前多 1

#### Scenario: 再次投相同的票即取消

- **WHEN** 在已投 `up` 的状态下再次提交 `type=up`
- **THEN** 返回 HTTP 200 与 `code=0`
- **AND** `data.userVote` 为 `null`，`data.upCount` 回到首次投票前的值

#### Scenario: 投相反的票即切换

- **WHEN** 在已投 `up` 的状态下提交 `type=down`
- **THEN** 返回 HTTP 200 与 `code=0`
- **AND** `data.userVote` 为 `down`
- **AND** `data.upCount` 减少 1，`data.downCount` 增加 1

#### Scenario: 未定义的投票取值

- **WHEN** 提交 `type` 为 `up` 与 `down` 之外的值
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 中 `field` 为 `type`

### Requirement: 一人一票由数据库约束保证

同一账号对同一帖子 MUST 最多存在一条有效投票；并发提交 MUST NOT 产生两条记录，也 MUST NOT 把"重复的相同投票"误判为取消。

#### Scenario: 并发两次相同投票

- **WHEN** 同一账号对同一帖子并发提交两次 `type=up`
- **THEN** 两次都返回 HTTP 200 与 `code=0`
- **AND** 该帖子该账号最终只有一条投票记录，`userVote` 为 `up` 而不是 `null`

#### Scenario: 并发不同账号投票

- **WHEN** 两个不同账号同时对同一帖子提交 `type=up`
- **THEN** `upCount` 增加 2

### Requirement: 读取投票计数与个人状态

系统 SHALL 提供该帖子的赞数、踩数与调用方当前票；匿名调用 MUST 返回计数且 `userVote` 为 `null`，凭证缺失或不可解析 MUST NOT 使读数失败。

#### Scenario: 匿名读取

- **WHEN** 不带凭证请求互动快照
- **THEN** 返回 HTTP 200 与 `code=0`
- **AND** `data.upCount`、`data.downCount` 为真实计数，`data.userVote` 为 `null`

#### Scenario: 坏凭证按匿名处理

- **WHEN** 携带一个无法解析的凭证请求互动快照
- **THEN** 返回 HTTP 200 与 `code=0`，`data.userVote` 为 `null`

#### Scenario: 已投票的账号读取

- **WHEN** 一个已投 `down` 的账号请求互动快照
- **THEN** `data.userVote` 为 `down`

### Requirement: 投票沿袭帖子可见性

投票 MUST 只允许已发布帖子；不存在、已软删除或他人草稿的帖子 MUST 返回与标识不存在完全相同的 404，作者对本人草稿投票 MUST 返回 `40001`，未登录 MUST 返回 401。

#### Scenario: 已删除帖子不可投票

- **WHEN** 携带有效凭证向一篇已删除帖子提交投票
- **THEN** 返回 HTTP 404 与 `code=40400`

#### Scenario: 他人草稿不可投票

- **WHEN** 携带有效凭证向他人草稿提交投票
- **THEN** 返回 HTTP 404 与 `code=40400`

#### Scenario: 作者对本人草稿投票

- **WHEN** 作者携带有效凭证向自己的草稿提交投票
- **THEN** 返回 HTTP 400 与 `code=40001`

#### Scenario: 未登录投票

- **WHEN** 未携带凭证提交投票
- **THEN** 返回 HTTP 401 与 `code=40100`

### Requirement: 投票不改变帖子内容

投票 MUST NOT 修改帖子的标题、正文、标签、状态与发布时间，也 MUST NOT 推进帖子详情的 `updatedAt`。

#### Scenario: 投票后帖子不变

- **WHEN** 记录某帖子的详情响应，随后该帖子收到他人投票，再请求详情
- **THEN** 两次响应的 `title`、`content`、`tags`、`status`、`publishedAt`、`updatedAt` 逐字相同

### Requirement: 写端点回传互动快照

投票成功时 MUST 下发与互动快照同形状的响应，且其中不属于投票的字段 MUST 与紧随其后的读取结果一致，使调用方无需二次请求即可更新全部计数。

#### Scenario: 投票响应包含收藏状态

- **WHEN** 一个已收藏该帖子的账号提交投票
- **THEN** 响应中 `data.collectCount` 与投票前相同，`data.userCollected` 为 `true`
- **AND** 紧接着请求互动快照，各字段与投票响应逐字相同
