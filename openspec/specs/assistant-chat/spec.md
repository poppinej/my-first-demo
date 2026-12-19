# assistant-chat Specification

## Purpose

为登录用户提供真实的 AI 旅行助手对话能力：通过 SSE 流式返回模型增量回复，在 MySQL 中持久化会话与消息，并按固定上下文窗口管理多轮对话。

## Requirements

### Requirement: 聊天接口的鉴权与媒体类型

`GET /api/assistant/conversations/latest` 与 `POST /api/assistant/chat` SHALL 要求有效的登录会话凭证：未携带或凭证失效 MUST 返回 HTTP 401 与 `code=40100`，账号锁定 MUST 返回 HTTP 423 与 `code=42300`。聊天接口请求体只接受 `application/json`，其他媒体类型 MUST 返回 HTTP 415 与 `code=41500`。

#### Scenario: 未登录请求最近会话

- **WHEN** 未携带 `auth_token` 请求 `GET /api/assistant/conversations/latest`
- **THEN** 返回 HTTP 401 与 `code=40100`

#### Scenario: 未登录发送消息

- **WHEN** 未携带 `auth_token` 提交 `POST /api/assistant/chat`
- **THEN** 返回 HTTP 401 与 `code=40100`
- **AND** 不建立 SSE 流，不写入任何会话或消息

#### Scenario: 锁定账号发送消息

- **WHEN** 锁定状态的账号携带有效凭证提交 `POST /api/assistant/chat`
- **THEN** 返回 HTTP 423 与 `code=42300`

#### Scenario: 非 JSON 请求体

- **WHEN** 已登录用户以 `text/plain` 向聊天接口提交消息
- **THEN** 返回 HTTP 415 与 `code=41500`

### Requirement: 聊天请求校验

`POST /api/assistant/chat` 的请求体 SHALL 为 `{conversationId?, content}`。`content` 去除首尾空白后 MUST 非空且长度不超过 500 字符，校验失败 MUST 返回 HTTP 400 与 `code=40000`，`data.fields` 含 `field` 为 `content` 的项且 MUST NOT 创建会话、写入消息或调用模型。`conversationId` 省略或为 `null` 表示新建会话；提供时 MUST 为十进制字符串，否则返回 HTTP 400 与 `code=40000`，`field` 为 `conversationId`。

#### Scenario: 空白消息

- **WHEN** 已登录用户提交仅含空白字符的 `content`
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 中 `field` 为 `content`
- **AND** 不新增会话与消息，不调用模型

#### Scenario: 超过长度上限

- **WHEN** 提交去空白后 501 个字符的 `content`
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 中 `field` 为 `content`

#### Scenario: 恰好 500 个字符

- **WHEN** 提交去空白后 500 个字符的 `content`
- **THEN** 返回 HTTP 200 与 `Content-Type: text/event-stream` 并开始流式回复

#### Scenario: 会话标识不是十进制

- **WHEN** 提交非数字字符串的 `conversationId`
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 中 `field` 为 `conversationId`

#### Scenario: 省略会话标识

- **WHEN** 提交消息时不带 `conversationId`
- **THEN** 创建一条归属当前用户的新会话
- **AND** 随后流的 `meta` 事件返回该会话的字符串标识

### Requirement: SSE 聊天流式响应协议

校验与鉴权通过后，`POST /api/assistant/chat` SHALL 返回 HTTP 200 与 `Content-Type: text/event-stream`。每帧的 `data` MUST 为 JSON 对象且含 `type` 字段，取值为 `meta`、`delta`、`done`、`error` 之一：`meta` MUST 为首帧且含字符串 `conversationId`；`delta` 含增量文本 `content`；`done` 为正常终止帧，含字符串 `conversationId` 与 `messageId`；`error` 含整数 `code` 与非空 `message`。

#### Scenario: 新会话发送完整事件序列

- **WHEN** 已登录用户不带 `conversationId` 发送 `你好`
- **THEN** 响应为 HTTP 200、`Content-Type` 为 `text/event-stream`
- **AND** 首帧为 `meta` 且含新建会话的字符串 `conversationId`，随后至少一个 `delta` 帧，末帧为 `done` 且含同一 `conversationId` 与字符串 `messageId`
- **AND** 全部 `delta` 帧的 `content` 按序拼接后与落库的助手消息正文一致

#### Scenario: 续接已有会话

- **WHEN** 已登录用户携带自己的 `conversationId` 发送消息
- **THEN** `meta.conversationId` 与请求中的值相同
- **AND** 不新增会话记录

### Requirement: 固定系统提示词与上下文窗口

每次模型调用 MUST 以一条 `system` 消息开头，其内容由定义 WanderChina 旅行助手角色的固定提示词组成，并在本次检索命中平台知识时追加平台知识资料块（口径见 `assistant-rag`）；其后 MUST 按时间正序包含本次用户消息在内的最近 N 条未删除消息（N 默认 20，可配置）。更早消息 MUST 保留在数据库中但 MUST NOT 送入本次模型调用；本次调用 MUST NOT 附带任何工具定义。

#### Scenario: 默认窗口裁剪

- **WHEN** 某会话已有 25 条消息，用户发送第 26 条消息
- **THEN** 模型收到的上下文为一条系统消息加最近 20 条消息（含本次用户消息）
- **AND** 更早的 6 条消息未送入模型，但仍存在于数据库中

#### Scenario: 角色顺序保持

- **WHEN** 会话历史交替包含用户与助手消息
- **THEN** 模型收到的非系统消息按时间正序排列，角色分别为 `user` 与 `assistant`，正文与库中一致

#### Scenario: 窗口可配置

- **WHEN** 上下文窗口配置为 5 且会话已有 10 条历史消息
- **THEN** 模型只收到一条系统消息加最近 5 条消息

#### Scenario: 不附带工具定义

- **WHEN** 助手向模型发起一次对话调用
- **THEN** 请求中只包含消息，不包含任何工具定义

### Requirement: 会话归属隔离

聊天发送与最近会话接口 MUST 按调用方隔离：使用他人会话或不存在的会话发送消息 MUST 返回 HTTP 404 与 `code=40400`，且 MUST NOT 泄漏该会话的任何消息内容；最近会话接口 MUST 只返回调用方自己的会话。

#### Scenario: 使用他人会话发送

- **WHEN** 用户 A 携带用户 B 的 `conversationId` 发送消息
- **THEN** 返回 HTTP 404 与 `code=40400`，不建立 SSE 流
- **AND** 该会话不新增任何消息，用户 A 不因此获得会话

#### Scenario: 使用不存在的会话发送

- **WHEN** 携带一个不存在的 `conversationId` 发送消息
- **THEN** 返回 HTTP 404 与 `code=40400`

#### Scenario: 最近会话只属于本人

- **WHEN** 用户 B 有会话而用户 A 没有任何会话时，用户 A 请求最近会话接口
- **THEN** 返回 HTTP 200、`code=0`、`data` 为 `null`

### Requirement: 对话持久化与最近会话恢复

每次通过校验的发送 SHALL 持久化用户消息；助手回复正常完成时 MUST 持久化助手消息并更新会话最近活跃时间。`GET /api/assistant/conversations/latest` SHALL 返回调用方最近活跃会话及该会话最近 50 条消息（按时间正序）：消息项键集合恰为 `id`、`role`、`content`、`createdAt` 四项，标识为字符串；无会话时 `data` 为 `null`。

#### Scenario: 无会话返回空数据

- **WHEN** 已登录且从未对话的用户请求最近会话
- **THEN** 返回 HTTP 200 与 `code=0`，`data` 为 `null`

#### Scenario: 首轮对话后恢复

- **WHEN** 用户完成一轮发送后请求最近会话
- **THEN** `data.id` 为字符串会话标识，`data.messages` 恰有 `user` 与 `assistant` 两条且 user 在前
- **AND** 两条的 `content` 分别与用户输入、助手回复一致

#### Scenario: 返回最近 50 条

- **WHEN** 某会话已有 60 条消息后请求最近会话
- **THEN** `data.messages` 恰好返回最近 50 条，且仍按时间正序排列

#### Scenario: 新会话成为最近会话

- **WHEN** 已有会话的用户不带 `conversationId` 又发送一条消息
- **THEN** 创建新会话，之后请求最近会话返回的是这个新会话及其消息

### Requirement: 流内错误与失败不落库

模型调用失败或输出为空时，已开始的流 MUST 以 `error` 帧终止：`code` 为 `50300`，`message` 为非空可展示中文且 MUST NOT 包含异常类名、堆栈或上游凭据。失败轮次 MUST NOT 落库助手消息，已落库的用户消息保留；客户端断开后服务端 MUST 取消模型调用，MUST NOT 落库未完成的助手消息。

#### Scenario: 模型调用失败

- **WHEN** 模型在生成过程中抛出错误
- **THEN** 客户端依次收到 `meta` 与 `error` 帧，`error.code` 为 `50300`、`message` 非空且不含异常细节
- **AND** 数据库中保留该轮用户消息，不新增助手消息

#### Scenario: 模型输出为空

- **WHEN** 模型流正常结束但未产生任何非空白文本
- **THEN** 流以 `error` 帧终止
- **AND** 不保存空内容的助手消息

#### Scenario: 客户端中止

- **WHEN** 客户端在生成中途断开连接
- **THEN** 服务端取消模型调用，不落库未完成的助手消息
