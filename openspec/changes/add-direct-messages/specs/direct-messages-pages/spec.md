# Spec Delta

## ADDED Requirements

### Requirement: 私信页面的登录门禁与故障分流

`/messages`、`/messages/{id}` 与 `/messages/new` SHALL 在服务端校验会话：无 `auth_token` 时 MUST NOT 请求后端并直接重定向 `/login?next=<当前路径>`；后端返回 401、403、423 时 MUST 重定向到同一地址。列表或详情接口返回 502、网络失败或超时时 MUST 渲染错误态与重试入口，MUST NOT 重定向登录页，MUST NOT 清空已加载的消息。

#### Scenario: 无凭证访问列表

- **WHEN** 浏览器无 `auth_token` 访问 `/messages`
- **THEN** 服务端不请求后端，浏览器重定向到 `/login?next=%2Fmessages`

#### Scenario: 会话不属于当前账号

- **WHEN** 登录用户访问他人会话地址
- **THEN** 页面呈现「会话不存在」形态，不渲染任何消息
- **AND** 不跳转登录页

#### Scenario: 后端不可达

- **WHEN** 会话详情接口返回 502
- **THEN** 页面显示错误态与重试入口
- **AND** 不跳转登录页

### Requirement: 会话列表的呈现

`/messages` SHALL 按最后消息时间倒序渲染会话列表；每项 MUST 显示对端头像与名称、最后一条消息摘要、时间与会话级未读数。未读数大于 0 时 MUST 显示数字徽标并带可访问名称，为 0 时 MUST NOT 显示徽标或 `0`。对端已注销时 MUST 显示「用户已注销」占位，MUST NOT 出现破图。

#### Scenario: 有未读的会话排在前面

- **WHEN** 一个会话刚收到未读消息，另一个会话早已已读
- **THEN** 前者排在上面并显示未读数字

#### Scenario: 无未读不显示徽标

- **WHEN** 会话内消息全部已读
- **THEN** 该会话不渲染未读徽标

#### Scenario: 对端已注销

- **WHEN** 某会话对端账号已注销
- **THEN** 该会话显示「用户已注销」与首字符占位
- **AND** 仍可点开查看历史消息

### Requirement: 会话列表的空态

调用方没有任何有消息的会话时 MUST 显示空态文案与引导，MUST NOT 渲染空列表或留白块。

#### Scenario: 无会话

- **WHEN** 调用方进入 `/messages` 且没有会话
- **THEN** 显示「暂无会话」与「从帖子或通知中找到作者发起对话」

### Requirement: 对话页的消息呈现

`/messages/{id}` SHALL 以「最新在底部」的顺序渲染消息；调用方自己发送的消息 MUST 与对方消息在视觉上可区分，且 MUST 带可被屏幕阅读器辨识的发送方信息。消息正文 MUST 按纯文本渲染，MUST NOT 解析 Markdown 或链接。首次进入 MUST 定位在最新一条。

#### Scenario: 最新在底部

- **WHEN** 会话有 5 条消息时进入对话页
- **THEN** 第 5 条位于列表底部，首屏可见

#### Scenario: 自己与对方消息可区分

- **WHEN** 会话中同时存在双方消息
- **THEN** 两类消息的气泡对齐或配色不同
- **AND** 每条消息有 `sr-only` 的发送方说明

#### Scenario: 纯文本渲染

- **WHEN** 消息正文包含 `**粗体**` 与 `https://example.com`
- **THEN** 页面按原样显示这些字符
- **AND** 不生成链接或加粗元素

### Requirement: 加载更早消息

对话页 SHALL 提供加载更早消息的入口，使用会话详情返回的 `before` 游标；加载成功后 MUST 把更早消息追加到列表顶部，MUST NOT 重复或丢失，MUST NOT 让滚动位置跳动。没有更多历史时 MUST NOT 继续提供加载入口。

#### Scenario: 加载更早一页

- **WHEN** 首屏之后点击「加载更早消息」
- **THEN** 顶部出现下一页更早消息
- **AND** 原有消息位置不跳动

#### Scenario: 没有更早消息

- **WHEN** 首屏 `hasMore` 为 `false`
- **THEN** 页面不显示「加载更早消息」入口

#### Scenario: 加载失败

- **WHEN** 更早消息请求返回 502
- **THEN** 显示可读错误与重试入口
- **AND** 已渲染的消息不被清空

### Requirement: 发送消息交互

对话页 SHALL 提供纯文本输入与发送按钮。空白正文 MUST 在本地阻止提交并给出可读错误；超过 1000 个码点 MUST 在本地阻止提交；提交期间按钮 MUST 不可重复触发。发送成功后 MUST 把新消息追加到列表底部并清空输入框；发送失败 MUST 保留已输入内容并显示可读错误。

#### Scenario: 发送成功

- **WHEN** 输入 `Hello` 并点击发送
- **THEN** 新消息出现在列表底部
- **AND** 输入框被清空

#### Scenario: 空白消息

- **WHEN** 输入框只有空格时点击发送
- **THEN** 不发起请求，输入框旁显示可读错误

#### Scenario: 提交中防重复

- **WHEN** 发送请求尚未完成时再次点击发送
- **THEN** 只产生一条消息

#### Scenario: 发送失败保留输入

- **WHEN** 发送接口返回 500
- **THEN** 输入框中仍是原来的正文
- **AND** 显示可读错误

### Requirement: 发起入口页面

`/messages/new?to={userId}` SHALL 在服务端取回或创建与目标用户的会话后重定向到 `/messages/{id}`；缺少 `to` 参数 MUST 重定向到 `/messages`；`to` 指向不存在或已注销用户时 MUST 渲染「该用户不可用」提示，MUST NOT 创建空会话。

#### Scenario: 发起后进入对话

- **WHEN** 已登录用户访问 `/messages/new?to=<有效标识>`
- **THEN** 浏览器最终停在 `/messages/{id}`

#### Scenario: 缺少目标参数

- **WHEN** 访问 `/messages/new` 且没有 `to`
- **THEN** 浏览器重定向到 `/messages`

#### Scenario: 目标用户不存在

- **WHEN** 访问 `/messages/new?to=<不存在标识>`
- **THEN** 页面显示「该用户不可用」
- **AND** 不产生新的会话记录

### Requirement: 私信页面的双视口与可访问性

三个页面 MUST 在 1400 与 390 两个视口下无横向溢出；消息正文 MUST 换行而不撑破容器；输入框与发送按钮 MUST 可键盘聚焦并有可见焦点环；发送按钮 MUST 有可访问名称。

#### Scenario: 移动视口

- **WHEN** 在 390 宽视口打开对话页
- **THEN** 长消息文本换行，页面不出现横向滚动

#### Scenario: 键盘发送

- **WHEN** 仅用键盘聚焦输入框并激活发送按钮
- **THEN** 消息正常发送，焦点样式可见
