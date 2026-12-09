---
trigger: always_on
---

# 接口约定（指针，实施时按此写）

真源：`openspec/specs/api-convention/spec.md`、`docs/api/openapi.json`、`docs/decisions/0008-openapi-shape-contract-not-behavior.md`。
与 spec 冲突时以 spec 为准，并提 change 修正本文件。**本文件不复制响应体定义**，只留最容易被违反的几条。

## 红线

- `[门禁]` `/api/**` 成功响应恒为 `{code, message, data}` 且 `code=0`（`ApiContractSnapshotTest`）。
- `[门禁]` 参数校验失败：HTTP 400，`data` 为 `{ fields: [{ field, message }] }`，顶层 `message` 非空且可直接展示（`GlobalExceptionHandlerTest`）。
- `[门禁]` 错误码前三位等于 HTTP 状态：400→40000、401→40100、403→40300、404→40400、405→40500、415→41500、500→50000；不同状态不得共用段位。
- `[门禁]` 未捕获异常只回通用服务端码，响应体不含异常类名、堆栈或 SQL 片段。
- `[自觉]` 新增接口先在 `openspec` 的 spec 里写 WHEN/THEN，再改 controller；形状以 `docs/api/openapi.json` 为快照，改完重新生成前端类型。
- `[自觉]` 错误只从 `GlobalExceptionHandler` 一个出口出去；不要在 controller 里 `return` 一个 `code != 0` 但 HTTP 200 的响应。
- `[自觉]` 64 位标识字段一律序列化为字符串，响应 `data` 里不出现裸数字 ID。
- `[自觉]` 分页参数统一为 `page` / `size`：`page` 从 1 开始；`size` 默认 20、上限 50。当前三处（帖子列表 `GET /api/posts`、评论列表 `GET /api/posts/{id}/comments`、我的收藏 `GET /api/me/collections`）口径一致，新增分页接口沿用，不要引入 `offset` / `limit` 等第二种命名。

## 什么时候读 spec

- 要新增错误码、新增错误响应形状、改字段级校验的 `data` 结构时。
- 前端要消费一个新接口、需要确认成功/失败两种形态时。
