# Spec Delta

## ADDED Requirements

### Requirement: `/notifications` 页面的登录门禁与故障分流

`/notifications` SHALL 在服务端校验会话：无 `auth_token` 时 MUST NOT 请求后端并直接重定向 `/login?next=%2Fnotifications`；后端返回 401、403、423 时 MUST 重定向到同一地址。资料列表接口返回 502、网络失败或超时时 MUST 渲染错误态与重试入口，MUST NOT 重定向登录页。

#### Scenario: 无凭证访问

- **WHEN** 浏览器无 `auth_token` 访问 `/notifications`
- **THEN** 服务端不向后端发起通知请求
- **AND** 浏览器重定向到 `/login?next=%2Fnotifications`

#### Scenario: 凭证失效

- **WHEN** 携带失效凭证访问且通知接口返回 401
- **THEN** 浏览器重定向到 `/login?next=%2Fnotifications`

#### Scenario: 后端不可达

- **WHEN** 通知接口返回 502 或连接失败
- **THEN** 页面渲染「通知暂时打不开」与重试入口
- **AND** 不跳转登录页

### Requirement: 通知列表的呈现

页面 SHALL 按时间倒序渲染通知列表；每条 MUST 显示操作者头像与名称、类型化的动作描述、目标帖子标题与相对时间。未读条目 MUST 有可访问的未读标识，MUST NOT 只用颜色区分。作者无头像时 MUST 渲染首字符占位，MUST NOT 出现破图。

#### Scenario: 有通知时的列表

- **WHEN** 调用方有两条通知，较新的一条未读
- **THEN** 较新的排在上面
- **AND** 未读条目带有对屏幕阅读器可见的「未读」文本

#### Scenario: 四种类型均可辨识

- **WHEN** 列表中出现 `post_vote`、`post_comment`、`comment_reply`、`post_collect` 四种类型
- **THEN** 每条都能从可见文案区分是点赞、评论、回复还是收藏

#### Scenario: 无头像时首字符占位

- **WHEN** 某条通知的操作者没有头像
- **THEN** 该位置显示操作者名首字符的圆形占位
- **AND** 不发起头像图片请求

### Requirement: 点击通知条目标读并跳转

点击或键盘激活一条通知 MUST 先标记该条为已读再导航到目标帖子详情；`comment_reply` MUST 定位到被回复评论的锚点。标记已读请求失败时 MUST 仍然完成导航，MUST NOT 阻塞用户。

#### Scenario: 点击未读通知

- **WHEN** 点击一条未读的 `post_vote` 通知
- **THEN** 浏览器进入该帖子详情页
- **AND** 再次进入 `/notifications` 时该条显示为已读

#### Scenario: 点击回复通知

- **WHEN** 点击一条 `comment_reply` 通知
- **THEN** 浏览器进入帖子详情页并定位到被回复的评论

#### Scenario: 标读请求失败

- **WHEN** 标读接口返回 500 而用户点击通知
- **THEN** 导航仍然发生
- **AND** 页面不显示阻断性错误

### Requirement: 全部已读交互

页面 SHALL 提供「全部标为已读」按钮；调用成功后 MUST 把所有条目切换为已读样式并使未读徽标消失；调用失败 MUST 显示可读错误并保持原状态，MUST NOT 静默失败。提交期间按钮 MUST 不可重复触发。

#### Scenario: 全部标为已读

- **WHEN** 页面有未读通知时点击「全部标为已读」
- **THEN** 所有条目变为已读样式
- **AND** 账户区未读徽标不再显示

#### Scenario: 提交中防重复

- **WHEN** 按钮提交尚未完成时再次点击
- **THEN** 不产生第二次请求

#### Scenario: 全部标读失败

- **WHEN** 全部标读接口返回 500
- **THEN** 页面显示可读错误提示
- **AND** 条目仍保持未读样式

### Requirement: 通知页的空态

调用方没有任何通知时 MUST 显示空态文案与引导，MUST NOT 渲染空列表或留白块；空态下「全部标为已读」MUST NOT 作为可点击操作出现。

#### Scenario: 无通知

- **WHEN** 调用方进入 `/notifications` 且 `total` 为 0
- **THEN** 显示「暂无通知」与「收到点赞、评论或收藏后会出现在这里」
- **AND** 页面不显示「全部标为已读」按钮

### Requirement: 通知页错误态不清空已加载内容

列表加载失败时 MUST 显示错误态与重试入口；重试期间 MUST 保持页面布局稳定；重试成功后 MUST 用新数据替换错误态。

#### Scenario: 重试成功

- **WHEN** 首次加载失败后点击重试且后端恢复
- **THEN** 错误卡片消失，列表正常渲染

#### Scenario: 重试中

- **WHEN** 重试请求进行中
- **THEN** 重试按钮显示进行中文案且不可重复点击

### Requirement: 通知页的双视口与可访问性

页面 MUST 在 1400 与 390 两个视口下无横向溢出；列表 MUST 使用有序语义（`ul` / `li` 或等价角色）；所有交互元素 MUST 可键盘聚焦并有可见焦点环；图标按钮 MUST 有可访问名称。

#### Scenario: 移动视口

- **WHEN** 在 390 宽视口打开通知页
- **THEN** 条目文字换行而不横向滚动
- **AND** 时间与操作者名称不被截断成不可读片段

#### Scenario: 键盘遍历

- **WHEN** 仅用键盘从页首遍历到页尾
- **THEN** 每条通知与「全部标为已读」按钮都能获得焦点
- **AND** 焦点样式可见
