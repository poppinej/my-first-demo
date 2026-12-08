# Spec Delta

## MODIFIED Requirements

### Requirement: 错误码前三位与 HTTP 状态一致

错误响应中的 `code` SHALL 以其实 HTTP 状态的前三位为段位前缀，后两位自 `00` 起：`400` 对应 `40000`、`401` 对应 `40100`、`403` 对应 `40300`、`404` 对应 `40400`、`405` 对应 `40500`、`409` 对应 `40900`、`415` 对应 `41500`。MUST NOT 把不同 HTTP 状态映射到同一段位前缀。

#### Scenario: 方法不被支持

- **WHEN** 以未声明的 HTTP 方法请求一个已存在的接口
- **THEN** 返回 HTTP 405 且 `code` 为 `40500`

#### Scenario: 媒体类型不被支持

- **WHEN** 以服务端不解析的 `Content-Type` 提交请求体
- **THEN** 返回 HTTP 415 且 `code` 为 `41500`

#### Scenario: 路径不存在

- **WHEN** 请求不存在的 `/api` 路径
- **THEN** 返回 HTTP 404 且 `code` 为 `40400`

#### Scenario: 并发更新冲突

- **WHEN** 一条记录在读取后、写回前被另一次写入改动，本次写入因版本不匹配失败
- **THEN** 返回 HTTP 409 且 `code` 为 `40900`，`message` 可直接展示给用户

#### Scenario: 未捕获异常仍在服务端段位

- **WHEN** 处理请求时抛出未捕获的运行时异常
- **THEN** 返回 HTTP 500 且 `code` 为 `50000`
