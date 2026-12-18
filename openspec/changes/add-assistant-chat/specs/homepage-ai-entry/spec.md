# Spec Delta

## ADDED Requirements

### Requirement: 真实流式对话

发送非空白消息时，系统 SHALL 通过同源代理向聊天接口发起请求，在消息列表追加用户消息与助手占位消息，并按增量事件逐步展示助手回复；发送后 MUST 清空输入框。生成期间 MUST 禁止再次发送（发送按钮禁用且 Enter 不触发新请求），完成后恢复可发送状态；浏览器 MUST NOT 直连后端地址。

#### Scenario: 发送并逐步收到回复

- **WHEN** 用户输入 `你好` 并触发发送
- **THEN** 消息列表先出现用户消息 `你好`，随后出现助手消息占位并随增量事件逐步显示文本
- **AND** 输入框清空，消息列表滚动至最新消息
- **AND** 回复完成后助手消息保留完整内容

#### Scenario: 空白消息不发送

- **WHEN** 输入框为空或仅含空白字符时触发发送
- **THEN** 不追加任何消息，也不发起聊天请求

#### Scenario: 生成期间禁止重复发送

- **WHEN** 助手回复仍在流式生成中
- **THEN** 发送按钮处于禁用状态，按 Enter 或点击发送都不会发起新请求

#### Scenario: 不直连后端

- **WHEN** 用户在对话页发送消息
- **THEN** 浏览器请求的地址为同源路径 `/api/assistant/chat`，不出现后端主机或端口字面量

### Requirement: 最近会话恢复与新对话

进入 `/assistant` 时系统 SHALL 加载当前用户最近一次会话及其历史消息并按时间正序展示；无历史会话时 SHALL 显示空态提示文案。页头 SHALL 提供「新对话」按钮：点击后清空当前消息列表并解除当前会话，之后的首条消息 MUST 不携带会话标识；生成期间 MUST 禁用该按钮。

#### Scenario: 刷新后恢复最近会话

- **WHEN** 用户已有最近会话历史并进入 `/assistant`
- **THEN** 页面按时间正序展示该会话的历史消息
- **AND** 发送新消息时携带该会话标识续接上下文

#### Scenario: 无历史会话时显示空态

- **WHEN** 用户没有任何历史会话进入 `/assistant`
- **THEN** 消息列表为空并显示可读的空态提示文案

#### Scenario: 点击新对话

- **WHEN** 用户点击「新对话」
- **THEN** 当前消息列表清空并展示空态提示
- **AND** 下一条消息发送时不携带会话标识

#### Scenario: 生成期间禁用新对话

- **WHEN** 助手回复正在生成中
- **THEN** 「新对话」按钮处于禁用状态

### Requirement: 对话错误态与加载失败提示

发送失败（非 2xx 响应、流内 `error` 事件、网络中断或流异常结束）时，系统 SHALL 展示可读错误提示且 MUST NOT 白屏；已接收的助手部分内容 SHALL 保留在当前视图中并结束生成状态。进入页面时若历史消息加载失败，SHALL 展示可读提示并仍允许发送新消息。

#### Scenario: 服务端返回错误响应

- **WHEN** 聊天接口返回 HTTP 503 或带非零 `code` 的错误响应
- **THEN** 页面显示可读错误提示（`role="alert"`），已追加消息不被清空
- **AND** 发送按钮恢复可用

#### Scenario: 流内错误事件

- **WHEN** 流开始后收到 `type` 为 `error` 的事件
- **THEN** 显示该事件的 `message` 文案并结束生成状态
- **AND** 已显示的助手部分文本保留

#### Scenario: 历史加载失败

- **WHEN** 首屏加载最近会话失败
- **THEN** 页面显示可读提示并展示空消息列表，输入区仍可正常发送

### Requirement: 助手消息 Markdown 呈现

助手消息 SHALL 按 Markdown 渲染，原始 HTML MUST 按纯文本转义呈现，链接 MUST 仅允许 `http:`、`https:` 与 `mailto:` 协议；用户消息 SHALL 按纯文本保留换行与空白。

#### Scenario: 助手回复包含 Markdown 与原始 HTML

- **WHEN** 助手回复包含加粗 Markdown 与 `<script>` 原文
- **THEN** 加粗按 Markdown 渲染，`<script>` 以文本形式显示而不被解析执行

#### Scenario: 用户消息保留原文换行

- **WHEN** 用户发送包含换行的多行文本
- **THEN** 用户气泡按原文换行显示，不解析 Markdown

## MODIFIED Requirements

### Requirement: 输入长度限制

对话输入框 MUST 将输入内容限制在 500 字符以内，达到上限后阻止继续输入；已输入内容 SHALL 能正常发送。

#### Scenario: 超长输入

- **WHEN** 用户尝试输入超过 500 个字符
- **THEN** 输入框只保留前 500 个字符
- **AND** 已保留内容可正常发送并收到助手回复

## REMOVED Requirements

### Requirement: 本地占位对话

**Reason**: 对话页已升级为连接真实后端的流式对话，固定占位应答与「全程零网络请求」不再成立。

**Migration**: 由本 change 新增的「真实流式对话」「最近会话恢复与新对话」「对话错误态与加载失败提示」取代；空白消息拦截、Enter 发送 / Shift+Enter 换行与 IME 组合防护由既有「多行自适应输入」与新增要求继续覆盖。
