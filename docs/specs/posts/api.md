# Posts（站内旅行攻略 / Story）API — Spec 文档

> **一句话描述**：站内注册用户撰写的旅行攻略长文，正文为 Markdown，支持创建、编辑、公开列表与详情四种行为。
> **数据依赖**：需要 API（4 个端点）+ 进程内存储（无数据库）。
> **独立交付**：本单元只交付后端端点契约，可独立开发、独立测试、独立交付；前端列表页 / 详情页 / 编辑器另立单元。
> **技术约束**：JDK 17 + Spring Boot 3.4.4，统一响应体 `{code, message, data}`，字段命名 camelCase，标识对外序列化为字符串，时间取自注入的 `Clock`。
> **实体边界**：本单元与 `homepage-hot-posts` 是两份不同实体，MUST NOT 合并。后者是 reddit / youtube **外链摘要**（字段 `source` / `heatScore` / `url`），本单元是站内 **Markdown 长文**（字段 `content` / `tags` / `status`）。两者共用「帖子」一词，但字段集合、生命周期与可见性互不相通，MUST NOT 复用 `PostSummaryDTO`。

## 1. 模块边界

### 1.1 包含的功能

| 功能 | 说明 |
|---|---|
| `POST /api/posts` | 创建帖子；作者取自凭证 `sub`；`status` 缺省 `draft`，可创建即发布 |
| `PATCH /api/posts/{id}` | 编辑帖子；仅作者；支持部分更新与 `draft` / `published` 双向切换 |
| `GET /api/posts` | 公开列表；仅已发布；`tag` 过滤 + `page` / `size` 分页 |
| `GET /api/posts/{id}` | 详情；已发布公开可见，草稿仅作者可见（他人视同不存在） |
| 状态模型 | 两态 `draft` / `published`，`publishedAt` 非空当且仅当已发布 |
| 可见性规则 | 草稿对非作者一律 404，不泄漏存在性 |
| 字段约束 | `title` / `content` / `coverImage` / `tags` / `status` 的取值边界与字段级错误 |
| 鉴权口径 | 写端点沿用 `auth-api` 的 401 / 403 / 423 判定链，不新增认证语义 |
| 存储抽象 | `PostStore` 接口 + 进程内实现；重启丢数据是已知限制 |

### 1.2 不包含的功能（Out of Scope）

- **前端页面**：列表页、详情页、创建/编辑表单与 Markdown 渲染。本单元只保证 `content` 是 Markdown 原文。
- **Markdown 渲染与清洗**：由前端渲染端负责（渲染库选型、禁用原始 HTML、XSS 清洗），后端 MUST NOT 下发已渲染 HTML，也 MUST NOT 对正文做实体转义。
- **删除 / 回收站**：无删除端点，`status` 也不含 `deleted` 态；帖子只增不减。
- **图片上传**：`coverImage` 只接受绝对 `http(s)` URL，不提供上传端点与存储桶。
- **数据库持久化**：不引入 JPA、Flyway 与数据源配置；数据库化另立 `add-posts-persistence`。
- **作者资料**：不返回邮箱、昵称、头像；只返回 `authorId` 字符串。
- **互动数据**：评论、点赞、收藏、浏览量、热度排序均不做。
- **全文搜索**：列表只支持 `tag` 全等过滤，不支持关键词检索。
- **乐观锁与冲突提示**：并发修改为 last-writer-wins，不返回 `version`。
- **游标分页 / 无限流**：只做 `page` / `size` 偏移分页。
- **复用 `homepage-hot-posts` 的数据集与 DTO**：两者不共享存储、不共享形状。

### 1.3 前置依赖与假设

- **鉴权可复用**：`auth-api` 已定义受保护端点的判定顺序与 401 / 403 / 423 口径，本单元只声明「沿用同一判定链」。作者标识取自 access token 的 `sub`，后端已有解析能力（`auth/security/TokenService`、`AccessTokenClaims`）。
- **需要新增一枚错误码**：现有 `ErrorCode` 九枚中没有「无权操作」语义，`40300` 的文案是「当前账号不可用」。本单元需新增 `POST_FORBIDDEN(40301, "无权操作该帖子", HttpStatus.FORBIDDEN)`；新码不被既有 `GlobalExceptionHandlerTest` 覆盖，落地时须补用例。
- **需要新增存储与时间依赖**：`PostStore` 接口、`InMemoryPostStore` 实现、`PostService`、`PostController` 与 `dto/` 下的请求/响应 `record`。时间一律取 `config/ClockConfig` 暴露的 `Clock`，`src/main` 中 `Instant.now()` 保持 0 处。
- **标识不是雪花**：项目当前没有雪花生成器，`AuthService` 用的是进程内 `AtomicLong idSequence`。本单元沿用同一做法：标识由进程内单调递增序列生成，**对外序列化为十进制字符串**。数据库化时替换为雪花标识，对外形状不变。
- **内存存储重启即清空**：与 auth 的 `InMemory*Store` 一致，后端重启后全部帖子视为不存在。这是**已知限制**，不是缺陷。
- **接口形状变更会牵连契约门禁**：新增 4 个端点后必须重新生成 `docs/api/openapi.json` 与前端 `lib/api-schema.d.ts`，否则 `api-contract` 门禁为红。
- **列表是第一处对象形 `data`**：既有端点 `data` 均为数组或 `null`，本单元 `data` 为 `{items, page, size, total}`。`api-conventions` 明确「等第一个分页需求出现时在 spec 里定义 `page` / `size` 语义」，本单元即该时点；前端 `lib/api.ts` 的类型别名派生需按新形状调整。

## 2. 核心场景

### 正常路径

#### Scenario 1: 默认创建为草稿

- **WHEN** 携带有效凭证提交 `title` 与 `content`，不含 `status`
- **THEN** 返回 HTTP 200 与 `code=0`，`data.status` 为 `draft`，`data.publishedAt` 为 `null`
- **AND** `data.authorId` 等于凭证 `sub`

#### Scenario 2: 创建即发布

- **WHEN** 提交 `title`、`content` 与 `status=published`
- **THEN** 返回 HTTP 200 与 `code=0`，`data.status` 为 `published`，`data.publishedAt` 非空

#### Scenario 3: 客户端指定作者无效

- **WHEN** 请求体额外携带 `authorId` 为另一个账号的标识
- **THEN** 响应中的 `authorId` 仍为凭证 `sub`
- **AND** 请求不因该字段失败，也不以该值建帖

#### Scenario 4: 部分更新

- **WHEN** 仅提交 `title` 的新值，其余字段省略
- **THEN** 返回 HTTP 200 与 `code=0`
- **AND** `content`、`tags`、`coverImage`、`status`、`publishedAt` 与更新前一致
- **AND** `updatedAt` 严格晚于更新前的值

#### Scenario 5: 清空封面与标签

- **WHEN** 提交 `coverImage: null` 与 `tags: []`
- **THEN** 响应中 `coverImage` 为 `null`，`tags` 为 `[]`

#### Scenario 6: 发布与撤回

- **WHEN** 对一条草稿提交 `status=published`，随后再提交 `status=draft`
- **THEN** 前一次响应 `publishedAt` 非空，后一次响应 `publishedAt` 为 `null`
- **AND** 两次均返回 HTTP 200 与 `code=0`

#### Scenario 7: 正文编辑不刷新发布时间

- **WHEN** 先发布一条帖子并记录 `publishedAt`，随后仅修改 `content`
- **THEN** 响应中 `publishedAt` 与记录值逐字相同

#### Scenario 8: 重复发布不刷新发布时间

- **WHEN** 对一条已发布帖子再次提交 `status=published`
- **THEN** 返回 HTTP 200 与 `code=0`，`publishedAt` 与提交前逐字相同

#### Scenario 9: 匿名读已发布详情

- **WHEN** 未携带任何凭证请求一条 `status=published` 帖子的详情
- **THEN** 返回 HTTP 200 与 `code=0`，`data` 含完整正文

#### Scenario 10: 作者读自己的草稿

- **WHEN** 携带作者本人凭证请求其 `status=draft` 帖子的详情
- **THEN** 返回 HTTP 200 与 `code=0`，`data.status` 为 `draft`

#### Scenario 11: 默认分页

- **WHEN** 请求 `GET /api/posts` 且数据集有 25 条已发布帖子
- **THEN** 返回 HTTP 200 与 `code=0`
- **AND** `data.page` 为 1，`data.size` 为 20，`data.total` 为 25，`items` 长度为 20

#### Scenario 12: 排序稳定

- **WHEN** 两条帖子 `publishedAt` 相同且都在结果集中
- **THEN** `id` 较小的一条排在前面
- **AND** 重复请求两次，顺序完全相同

#### Scenario 13: 按标签筛选

- **WHEN** 请求 `GET /api/posts?tag=food`
- **THEN** `items` 中每一项的 `tags` 均包含 `food`
- **AND** `total` 等于含该标签的已发布帖子数

#### Scenario 14: 标签去重保序

- **WHEN** 创建时提交 `tags` 为 `["food","food","city-walk"]`
- **THEN** 响应中 `tags` 为 `["food","city-walk"]`

#### Scenario 15: 正文首尾空白被保留

- **WHEN** 提交以空行开头与结尾的 `content`
- **THEN** 详情响应中的 `content` 与提交值逐字符相同

#### Scenario 16: 空存储返回空页

- **WHEN** 在无任何数据的新进程中请求公开列表
- **THEN** 返回 HTTP 200 与 `code=0`，`items` 为 `[]`，`total` 为 0

### 异常路径

#### Scenario 17: 未携带凭证创建

- **WHEN** 未携带任何凭证提交合法的创建请求
- **THEN** 返回 HTTP 401 与 `code=40100`
- **AND** 数据集中不新增任何帖子

#### Scenario 18: 参数校验优先于鉴权

- **WHEN** 提交创建请求时同时缺少 `title` 且未携带凭证
- **THEN** 返回 HTTP 400 与 `code=40000`，MUST NOT 返回 401

#### Scenario 19: 锁定账号写操作

- **WHEN** 携带锁定账号的有效凭证提交创建请求
- **THEN** 返回 HTTP 423 与 `code=42300`，`data` 仅含 `retryAfterSeconds`
- **AND** 数据集中不新增任何帖子

#### Scenario 20: 未验证账号写操作

- **WHEN** 携带 `email_unverified` 账号的有效凭证提交编辑请求
- **THEN** 返回 HTTP 403 与 `code=40300`，`data` 为 `null`

#### Scenario 21: 非作者编辑已发布帖子

- **WHEN** 携带另一个账号的有效凭证编辑一条已发布帖子
- **THEN** 返回 HTTP 403 与 `code=40301`
- **AND** 帖子内容未被修改

#### Scenario 22: 非作者编辑草稿

- **WHEN** 携带另一个账号的有效凭证编辑一条草稿
- **THEN** 返回 HTTP 404 与 `code=40400`，与「标识不存在」逐字节一致
- **AND** 该草稿未被修改

#### Scenario 23: 他人读草稿与不存在同形

- **WHEN** 分别请求一条他人草稿的详情与一个不存在的标识
- **THEN** 两次响应逐字节一致，均为 HTTP 404 与 `code=40400`

#### Scenario 24: 公开列表排除草稿

- **WHEN** 数据集中同时存在草稿与已发布帖子
- **THEN** 公开列表只包含已发布帖子，`total` 只计已发布条数

#### Scenario 25: 空补丁被拒

- **WHEN** 提交 `{}` 或只含未知字段的请求体
- **THEN** 返回 HTTP 400 与 `code=40000`，帖子未被修改

#### Scenario 26: 标识格式非法

- **WHEN** 请求 `GET /api/posts/abc`
- **THEN** 返回 HTTP 400 与 `code=40000`

#### Scenario 27: 标识不存在

- **WHEN** 请求一个格式合法但不存在的标识
- **THEN** 返回 HTTP 404 与 `code=40400`，`data` 为 `null`

#### Scenario 28: 未知标签返回空集

- **WHEN** 请求 `GET /api/posts?tag=no-such-tag`
- **THEN** 返回 HTTP 200 与 `code=0`，`items` 为 `[]`，`total` 为 0

#### Scenario 29: 超出末页

- **WHEN** 请求 `GET /api/posts?page=99`
- **THEN** 返回 HTTP 200 与 `code=0`，`items` 为 `[]`，`total` 保持真实总数

#### Scenario 30: 分页参数越界

- **WHEN** 分别请求 `size=51`、`size=0` 与 `page=0`
- **THEN** 三次均返回 HTTP 400 与 `code=40000`
- **AND** 响应 `data.fields` 指出越界的字段名

#### Scenario 31: 标签查询参数格式非法

- **WHEN** 请求 `GET /api/posts?tag=Not_A_Tag`
- **THEN** 返回 HTTP 400 与 `code=40000`，`message` 指明 `tag` 格式不合法

#### Scenario 32: 标题去空白后为空

- **WHEN** 提交 `title` 为纯空格的字符串
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 含 `field` 为 `title` 的项

#### Scenario 33: 正文长度超限

- **WHEN** 提交 50001 字符的 `content`
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 含 `field` 为 `content` 的项

#### Scenario 34: 封面拒绝非 http 形态

- **WHEN** 分别提交 `coverImage` 为 `/cover.png`、`data:image/png;base64,AAAA` 与 `javascript:alert(1)`
- **THEN** 三次均返回 HTTP 400 与 `code=40000`，`field` 为 `coverImage`

#### Scenario 35: 标签数量超限

- **WHEN** 提交 9 个标签
- **THEN** 返回 HTTP 400 与 `code=40000`，`field` 为 `tags`

#### Scenario 36: 未知状态值

- **WHEN** 提交 `status=archived`
- **THEN** 返回 HTTP 400 与 `code=40000`，`field` 为 `status`

#### Scenario 37: 无效凭证不阻断公开读

- **WHEN** 携带一个已过期的 `auth_token` 请求已发布帖子的详情
- **THEN** 返回 HTTP 200 与 `code=0`，MUST NOT 返回 401、403 或 423

#### Scenario 38: 写端点非 JSON

- **WHEN** 以 `application/x-www-form-urlencoded` 提交创建或编辑请求，即使携带有效凭证
- **THEN** 返回 HTTP 415 与 `code=41500`，帖子数据未被修改

#### Scenario 39: 未声明的方法

- **WHEN** 以 `DELETE` 请求 `/api/posts/{id}`，或以 `PUT` 请求 `/api/posts`
- **THEN** 返回 HTTP 405 与 `code=40500`
- **AND** 帖子数据未被修改

## 3. 数据结构

### 3.1 端点总览

```
GET    /api/posts?page=1&size=20&tag=food    -> 200 { code, message, data: PostPage }
GET    /api/posts/{id}                       -> 200 { code, message, data: PostDetail }
POST   /api/posts                            -> 200 { code, message, data: PostDetail }
PATCH  /api/posts/{id}                       -> 200 { code, message, data: PostDetail }
```

| 端点 | 认证 | 可见范围 | 成功 `data` |
|---|---|---|---|
| `GET /api/posts` | 无 | 仅 `published` | `PostPage` |
| `GET /api/posts/{id}` | 无（凭证可选） | `published` 全部；`draft` 仅作者 | `PostDetail` |
| `POST /api/posts` | 需要 | — | `PostDetail` |
| `PATCH /api/posts/{id}` | 需要 + 作者 | — | `PostDetail` |

约束：写端点只接受 `application/json`；`data` 恒为对象，MUST NOT 为 `null`（错误时 `data` 为 `null` 或 `{fields}`，见 3.4）。

### 3.2 请求体

`POST /api/posts` → `PostCreateRequest`：

```typescript
export interface PostCreateRequest {
  title: string;                 // 必填，去首尾空白后 1–200 字符
  content: string;               // 必填，Markdown 原文，1–50000 字符，原样存储
  coverImage?: string | null;    // 可选，绝对 http(s) URL，≤2048
  tags?: string[];               // 可选，≤8 个，kebab-case，去重保序
  status?: 'draft' | 'published'; // 可选，缺省 draft
}
```

`PATCH /api/posts/{id}` → `PostUpdateRequest`：上述字段全部可选，但**至少出现一个可识别字段**；省略即保持原值；`coverImage: null` 清空封面；`tags: []` 清空标签。未知字段 SHALL 被忽略，若忽略后没有任何可识别字段则返回 400。

| 字段 | 类型 | 必填 | 约束 |
|---|---|---|---|
| `title` | `string` | 创建必填，编辑可选 | 去首尾空白后 1–200 字符 |
| `content` | `string` | 创建必填，编辑可选 | 1–50000 字符；MUST NOT 去除首尾空白、转义、截断或转 HTML |
| `coverImage` | `string \| null` | 可选 | 非 `null` 时必须是绝对 `http`/`https` URL，≤2048；拒绝相对路径、`data:`、`javascript:` |
| `tags` | `string[]` | 可选 | 每项 1–32 字符 kebab-case；≤8 项；重复项去重并保留首次出现顺序 |
| `status` | `string` | 可选 | 仅 `draft` / `published` |

字段校验同时失败时，`data.fields` 顺序 MUST 为 `title`、`content`、`coverImage`、`tags`、`status`。

### 3.3 响应对象

`PostDetail`（创建 / 编辑 / 详情）：

```typescript
export interface PostDetail {
  id: string;              // 十进制数字字符串，进程内单调递增
  title: string;
  content: string;         // Markdown 原文，MUST NOT 为已渲染 HTML
  coverImage: string | null;
  tags: string[];
  status: 'draft' | 'published';
  authorId: string;        // 十进制数字字符串，取自凭证 sub
  createdAt: string;       // UTC ISO-8601，毫秒精度，以 Z 结尾
  updatedAt: string;
  publishedAt: string | null; // 非空当且仅当 status = published
}
```

`PostListItem`（列表项，**MUST NOT 含 `content`**）：

```typescript
export interface PostListItem {
  id: string;
  title: string;
  coverImage: string | null;
  tags: string[];
  authorId: string;
  publishedAt: string;
}
```

`PostPage`（列表 `data`）：

```typescript
export interface PostPage {
  items: PostListItem[];
  page: number;   // 从 1 开始
  size: number;   // 1–50，默认 20
  total: number;  // 满足筛选条件的已发布帖子总数
}
```

字段闭集：`PostDetail` 恰 10 键、`PostListItem` 恰 6 键、`PostPage` 恰 4 键。越界字段（`version`、`deletedAt`、`source`、`heatScore`、`url` 等）判定为缺陷，与取值是否为空无关。

### 3.4 错误映射

| 场景 | HTTP | `code` | `data` |
|---|---|---|---|
| 参数校验失败（字段级） | 400 | `40000` | `{fields:[{field,message}]}` |
| 路径标识非十进制数字 | 400 | `40000` | `{fields:[{field:"id",...}]}` |
| 空补丁 / 无可识别字段 | 400 | `40000` | `{fields:[...]}` |
| 写端点凭证缺失或无效 | 401 | `40100` | `null` |
| 账号为 `email_unverified` | 403 | `40300` | `null` |
| 非作者编辑已发布帖子 | 403 | `40301`（**新增**） | `null` |
| 标识不存在 / 他人草稿 | 404 | `40400` | `null` |
| 未声明的方法 | 405 | `40500` | `null` |
| 写端点非 JSON | 415 | `41500` | `null` |
| 账号锁定 | 423 | `42300` | `{retryAfterSeconds}` |
| 未捕获异常 | 500 | `50000` | `null` |

约束：
- 错误只从 `GlobalExceptionHandler` 一个出口出去，controller MUST NOT 返回 `code != 0` 但 HTTP 200 的响应。
- `40301` 是新码，`code` 前三位 `403` 与 HTTP 状态一致，同段位内不与 `40300` 冲突；新码 MUST 补 `GlobalExceptionHandlerTest` 用例。
- `42300` 是唯一允许携带业务 `data` 的错误，且仅 `retryAfterSeconds` 一个字段。

### 3.5 存储、标识与时间

| 项 | 约定 |
|---|---|
| 存储 | `PostStore` 接口 + `InMemoryPostStore`；MUST NOT 引入 JPA / Flyway / 数据源配置 |
| 标识 | 进程内 `AtomicLong` 单调递增，对外 `string`；数据库化时换雪花，形状不变 |
| 时间 | 一律来自注入的 `Clock`，`src/main` 中 `Instant.now()` 保持 0 处 |
| 并发 | 同一帖子的并发修改为 last-writer-wins，不返回 `version`，不做冲突提示 |
| 重启 | 进程重启后全部帖子视为不存在，公开列表 `total` 为 0 |
| 可见性判定 | 写端点看凭证；公开读端点忽略无效凭证，按匿名处理 |

## 4. 验收标准（ACCEPTANCE Checklist）

### 端点契约验收

- [ ] `POST /api/posts` 默认创建 `draft`，`publishedAt` 为 `null`，`authorId` 等于凭证 `sub`（Scenario 1）
- [ ] `POST` 携带 `status=published` 时 `publishedAt` 非空（Scenario 2）
- [ ] 请求体中的 `authorId` 被忽略，不改变作者（Scenario 3）
- [ ] `PATCH` 省略字段保持原值，`updatedAt` 严格前进（Scenario 4）
- [ ] `PATCH` 传 `coverImage: null` / `tags: []` 能清空（Scenario 5）
- [ ] `status` 可双向切换，发布置 `publishedAt`、撤回置 `null`（Scenario 6）
- [ ] 编辑正文与重复发布均不改变 `publishedAt`（Scenario 7、Scenario 8）
- [ ] `GET /api/posts/{id}` 匿名可读已发布（Scenario 9），作者可读自己草稿（Scenario 10）

### 列表与分页验收

- [ ] 默认 `page=1`、`size=20`、`total` 为真实总数（Scenario 11）
- [ ] `publishedAt` 降序 + `id` 升序，两次请求顺序一致（Scenario 12）
- [ ] `tag` 过滤生效，`total` 同步为筛选后条数（Scenario 13）
- [ ] 未知 `tag` 返回 200 + 空集（Scenario 28）
- [ ] `page` 超出末页返回空 `items`、`total` 不变（Scenario 29）
- [ ] `page=0`、`size=0`、`size=51` 均返回 400 且 `data.fields` 指出字段（Scenario 30）
- [ ] `tag=Not_A_Tag` 返回 400（Scenario 31）
- [ ] 空存储返回 `items=[]`、`total=0`（Scenario 16）

### 可见性与权限验收

- [ ] 他人读草稿与读不存在逐字节一致，均为 404（Scenario 23）
- [ ] 公开列表不含草稿，`total` 不计草稿（Scenario 24）
- [ ] 非作者编辑已发布帖子返回 403 / `40301`，内容未变（Scenario 21）
- [ ] 非作者编辑草稿返回 404 / `40400`，与不存在同形（Scenario 22）
- [ ] 写端点未携带凭证返回 401 / `40100`（Scenario 17）
- [ ] 参数校验失败先于鉴权，返回 400 而非 401（Scenario 18）
- [ ] 锁定账号写操作返回 423 / `42300`，`data` 仅 `retryAfterSeconds`（Scenario 19）
- [ ] 未验证账号写操作返回 403 / `40300`，`data` 为 `null`（Scenario 20）
- [ ] 公开读端点遇无效凭证按匿名处理，不返回 401 / 403 / 423（Scenario 37）

### 字段约束验收

- [ ] 纯空格 `title` 返回 400，`field` 为 `title`（Scenario 32）
- [ ] 50001 字符 `content` 返回 400，`field` 为 `content`（Scenario 33）
- [ ] `content` 首尾空白与换行原样保留（Scenario 15）
- [ ] `coverImage` 为相对路径 / `data:` / `javascript:` 均 400（Scenario 34）
- [ ] 9 个标签返回 400；重复标签去重保序（Scenario 35、Scenario 14）
- [ ] `status=archived` 返回 400，`field` 为 `status`（Scenario 36）
- [ ] 多字段同时失败时 `data.fields` 顺序为 title → content → coverImage → tags → status

### 表示与契约验收

- [ ] 成功响应键集合恰为 `code` / `message` / `data`，`code=0`（Scenario 27 的反向：错误时 `code != 0`）
- [ ] `id` 与 `authorId` 为 JSON string，非 number
- [ ] `createdAt` / `updatedAt` / `publishedAt` 均为以 `Z` 结尾、三位毫秒的 ISO-8601 字符串
- [ ] `PostDetail` 恰 10 键、`PostListItem` 恰 6 键（无 `content`）、`PostPage` 恰 4 键
- [ ] 响应中不存在 `source` / `heatScore` / `url`（不与 `homepage-hot-posts` 混淆）
- [ ] 写端点非 JSON 返回 415 / `41500`（Scenario 38）
- [ ] `DELETE` / `PUT` 返回 405 / `40500` 且数据未变（Scenario 39）
- [ ] 路径标识非法返回 400，格式合法但不存在返回 404（Scenario 26、Scenario 27）
- [ ] 新增 `40301` 已在 `GlobalExceptionHandlerTest` 中有对应用例

### 技术约束验收

- [ ] 时间全部来自注入 `Clock`，`src/main` 中 `Instant.now()` 为 0 处
- [ ] `POST` / `PATCH` 只接受 `application/json`；controller 只做绑定 + `@Valid` + 委派
- [ ] DTO 为 `record` 且放 `dto/`；实体/存储对象不直接出网关
- [ ] 未引入 JPA、Flyway、数据源配置；`pom.xml` 依赖不变
- [ ] 接口形状变更后已重新生成 `docs/api/openapi.json` 与 `frontend/lib/api-schema.d.ts`
- [ ] `mvn -f backend/pom.xml -q spotless:check` 与 `mvn -f backend/pom.xml test` 通过

### TDD 纪律

- [ ] RED：先写 `PostControllerTest`（含 400 / 401 / 403 / 404 / 405 / 415 / 423 与分页、可见性用例）与 `InMemoryPostStoreTest`，运行确认失败并保留失败证据
- [ ] GREEN：最小实现通过全部用例，后端全量套件无回归
- [ ] REFACTOR：抽出可见性判定与字段校验，不改变已通过的断言
- [ ] 门禁：`node .harness/gates/check.mjs` 退出码为 0

## 5. 待定项（等你拍板，本版不预设）

| # | 待定项 | 影响面 | 建议方向 |
|---|---|---|---|
| 1 | 作者如何找回自己的草稿：是否本期增加 `GET /api/posts/mine` | 端点数量（4 → 5）、作者视角可见性规则 | 建议纳入。当前草稿只有创建响应带回的 `id` 可达，离开编辑器后即成死角；若不加，需在 `add-posts-pages` 一并解决 |
| 2 | 是否需要 `archived` / `hidden` 第三态 | 状态机、列表过滤、`publishedAt` 语义 | 建议维持两态。内容下架可由「转回草稿」实现；真要第三态，必须在本文档重写 Scenario 6 与 24 |
| 3 | 是否允许非作者协作编辑 | `40301` 的边界 | 建议不允许。协作者与权限模型单独立 spec，不在此处开口子 |

## 6. 已知缺口与风险（标注，本版不解决）

| 风险 | 说明 | 处置 |
|---|---|---|
| **重启丢数据** | 内存存储在后端重启后清空，任何人创建的内容都会消失 | 已接受：与 auth 的内存 store 一致，属开发态能力；数据库化另立 `add-posts-persistence` |
| **多实例不一致** | 每个进程各持一份内存数据，负载均衡后同一 `id` 在不同实例上可能不存在 | 已接受：当前单实例部署；数据库化前一并解决 |
| **无删除** | 帖子只增不减，错误内容只能转草稿，无法真正下架 | 已接受：删除涉及软删除语义与 `database-convention` 的 `deleted_at` 规则，单独立单元 |
| **并发写 last-writer-wins** | 两个编辑同时提交时后者覆盖前者，用户无感知 | 已接受：无乐观锁；需要时引入 `version` + `412`，属契约变更 |
| **公开读忽略凭证错误** | 过期 token 访问详情不会收到 401，前端无法感知会话过期 | 已接受：读是公开的，401 会误伤匿名可读内容；会话过期由 `account-session` 的 `/api/auth/me` 负责暴露 |
| **`40301` 无既有测试覆盖** | 新错误码的映射只由本单元用例守护 | 落地时必须同步补 `GlobalExceptionHandlerTest`，否则属新增缺口 |
| **`tag` 只做全等匹配** | 无法支持模糊检索、多标签交集、按标签计数 | 已接受：检索能力单独立单元 |
| **`total` 为全量计数** | 内存实现无成本；数据库化后大表 `COUNT(*)` 会变慢 | 已接受：数据库化时按 `database-convention` 建 `(status, published_at)` 索引并评估缓存 |
| **对象形 `data` 是首例** | 前端 `lib/api.ts` 的 `Payload<K>` 派生按数组假设写过，需按 `PostPage` 调整 | 落地时同步改类型别名与 `api-contract` 快照，否则 `typecheck` 会红 |
| **无内容安全过滤** | 后端按原文存 Markdown，XSS 防线完全在前端渲染端 | 已接受：本单元范围内；前端单元必须禁用原始 HTML 并做清洗，否则视为缺陷 |
