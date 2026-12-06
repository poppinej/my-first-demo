# Auth 核心契约 — Spec 文档

> **一句话描述**：定义用户四种状态到 HTTP 状态码的唯一映射、豁免端点的边界、抗枚举口径，以及**用户信息类接口**响应字段的安全白名单。
> **数据依赖**：需要持久化（User 表）。当前 `backend/` 尚无 datasource、JPA 与 Flyway，本契约的落地以 `database-convention` 规范建立的用户表为前提。
> **独立交付**：可独立测试（按状态驱动鉴权拦截的用例集），但不可脱离用户表独立交付。
> **文档层级**：契约层。注册、邮箱验证、登录、注销、密码重置等**流程接口**不在本文档内，各自单独成文。
> **技术约束**：JDK 17 + Spring Boot 3.4.4，统一响应体 `{code, message, data}`，字段命名 camelCase，主键雪花 `BIGINT` 对外序列化为字符串。

## 1. 模块边界

### 1.1 包含的功能

| 功能 | 说明 |
|---|---|
| 用户状态模型 | 定义 `active` / `locked` / `deleted` / `email_unverified` 四态的语义、取值与转移规则 |
| 端点分层 | 划分「受保护端点」与「豁免端点」，只有前者参与状态判定 |
| 状态 → 状态码映射 | 规定「端点分层 × 凭证有效性 × 账号状态」组合下的唯一 HTTP 状态与业务 `code` |
| 判定优先级 | 参数校验 → 凭证校验 → 状态判定，三层顺序固定，不得换序 |
| 每请求状态校验 | token 只证明身份，状态每次从存储读取，锁定/注销后旧 token 立即失效 |
| Token 策略 | 双 token：短效 access（JWT）+ 长效 refresh（不透明随机串）。claims 保持最小集，账号状态 MUST NOT 进 claims |
| 抗枚举一致性 | 登录、注册、重发验证对「账号是否存在」的应答口径统一，含计时通道 |
| 响应字段白名单 | 用户对象响应的合法字段闭集；超集即缺陷 |
| 敏感信息边界（本期范围） | 只覆盖**用户信息类接口**的响应；响应体、错误文案、日志、URL 四类载体均不得出现密码哈希、盐、验证码 |
| 兜底机制 | 全局响应过滤器作为纵深防御，剥离用户对象中的敏感键 |
| 客户端动作约定 | 三码三动作（401 / 403 / 423）的统一处理口径 |
| 表示约定 | 标识字符串化、状态字面量、邮箱规范化、时间格式、错误码段位 |

### 1.2 不包含的功能（Out of Scope）

- **注册**入口的请求/响应结构。本文档只约束它的**应答口径**（Scenario 14）与「成功不签发会话」的结果（Scenario 23），不定义其字段。
- **邮箱验证**入口：校验码位数、有效期、重发频率、字段结构。本文档只约束它不得泄漏账号存在性、不得让验证码进入 URL。
- **登录**入口的请求/响应结构、凭证形式（密码 / 验证码 / 第三方）、失败计数。
- **注销**入口的调用方式与二次确认。恢复窗口已在本文档否证（Scenario 26、待定项 3）。
- **密码重置**全流程（申请、令牌、重置）。本文档只约束它引发的后果：凭据变更后旧 token 立即失效（Scenario 29）。
- **资料编辑**（`nickname` 写入）：本期无写入路径，响应中 `nickname` 恒为 `null`；唯一性与可改性随该单元确定。
- `locked` 的**操作入口**（管理员锁定 / 解锁接口）。触发参数（5 次 / 15 分钟）与自动解除口径已在本文档固定（1.3、Scenario 25）。
- 角色与权限（RBAC）、MFA、多设备会话管理界面（会话列表与单设备下线）、接口限流。
- **其他敏感字段的安全边界**：头像、简介、支付信息、第三方凭证等非用户核心字段的脱敏规则，后续单独成文。
- **手机号注册 / 短信验证、第三方 OAuth 登录**：本期不做。凭证形式固定为「邮箱 + 密码」，故不引入手机号与 OAuth 相关的状态分支。
- **表 B 中四个端点的交付分工**：登出随 `add-auth-session` 交付，重发验证与完成验证随 `add-email-verification` 交付，密码重置申请仍不在本期；接口细节以对应 change 的规格为准。
- 前端呈现：登录页、验证引导页、锁定提示页的具体设计与路由。

以上每一项落地时，各自新建 Spec 文档与 OpenSpec change，不在本文档内追加。

### 1.3 前置依赖与假设

- **用户表尚不存在**：`backend/pom.xml` 目前只有 web 与 validation，`application.yml` 无 datasource。用户表按 3.2 的字段落地，公共字段与索引规则遵循 `database-convention`。
- **`ErrorCode` 需扩容**：现有枚举只有 `40000` / `40001` / `40400` / `50000`，本文档要求的 `40100` / `40300` / `42300` 尚不存在，落地时须新增。
- **需要一个 `PasswordEncoder` 与一枚固定的哑哈希**：账号不存在时仍要执行一次等价校验，否则计时通道会泄漏账号存在性（Scenario 12）。
- **锁定场景需要可控时钟**：复用 `backend/src/main/java/com/learn/app/config/ClockConfig.java` 注入的 `Clock`，不直接调用 `Instant.now()`。
- **软删除与邮箱唯一性的冲突已存在**：`docs/decisions/0004-database-conventions.md` 记录「软删除行仍占用 `uq_users_email`，注销后同邮箱无法重新注册」。该取舍属于注销流程，列在 5 节待定项。
- 本文档假设账号状态是**服务端存储的权威事实**，不接受由 token 载荷携带的状态快照。
- **凭证形式固定为「邮箱 + 密码」**：邮箱未验证前账号即为 `email_unverified`，因此 Scenario 3 与 Scenario 14 均有实现归属。
- **只有登录签发 JWT**：注册不签发任何会话（Scenario 23）；不存在「受限 token」这类第二凭证，也不存在「未验证但持有效 token」的状态。
- **宽限期与回收路径**：`email_unverified` 账号超 7 天即为可回收；回收由注册路径惰性触发，不引入定时任务。
- **注销不可逆**：`deleted` 是真终态，无恢复窗口、无恢复端点；注销账号占用的邮箱永久不可再次注册——用该邮箱注册返回沉默响应，但不发信、不建号。
- **锁定参数**：连续 5 次密码错误锁 15 分钟；`locked_until` 落库，到期自动回 `active`，登录成功清零计数。
- **验证码参数**：6 位数字，库中只存哈希，TTL 15 分钟，同一码最多校验 5 次；明文只出现在发往邮箱的正文中。
- **凭据变更即失效**：users 表含 `password_changed_at`（注册时等于创建时间，每次改密刷新）。改密时 MUST 撤销该用户全部 refresh 行；access 侧以 `iat` 早于该值兜底，按 401 / `40100` 处理，复用已有的按主键查行，不新增查询。
- **refresh 需要一张新表与一次随机数生成**：refresh 是 32 字节 CSPRNG 的不透明串，库中只存 SHA-256 哈希（见 3.9）；原文只在一枚 `Set-Cookie` 中出现一次，之后永不可再读出。
- **`nickname` 本期恒为 `null`**：注册只收邮箱与密码，无资料编辑接口，因此响应中该字段恒为 `null`，不得用空串代替。字段位保留在白名单里，避免后续加编辑接口时改动响应形状。
- **JWT 签名密钥从环境变量读取**，缺失或长度不足时应用启动失败；密钥 MUST NOT 出现在仓库、配置样例、日志与错误响应中。
- **每请求一次状态查询的代价**：「状态不进 claims」的代价是受保护端点每次请求多一次按主键查询。本期接受该代价；状态版本号之类的缓存优化不在范围内。
- **CORS 需允许凭证**：`application.yml` 的 `app.cors.allowed-origins` 已列 `http://localhost:5173`，但 Cookie 方案还要求 `allowCredentials=true`，前端 `fetch` 需 `credentials: 'include'`。
- **SSR 取数需显式转发 cookie**：Next.js 服务端组件调用后端时不会自动携带浏览器 cookie，必须手动转发；否则服务端渲染的受保护页面永远看不到登录态。**SSR 侧 MUST NOT 触发续期**——它只转发 `auth_token`，遇到 401 就按未登录态渲染；否则会与浏览器争用同一枚 refresh，触发 Scenario 31 的链级撤销。

## 2. 核心场景

### 2.1 状态机

```
                           注册 / 初始化
                                |
                                v
                    +----------------------+
                    |  email_unverified    |  未验证邮箱
                    +----------------------+
                                |
                       完成邮箱验证（后续单元）
                                |
                                v
                    +----------------------+
             +----->|        active        |  正常可用
             |      +----------------------+
             |            |         |
        解除锁定          |         |  注销（任意状态可进入）
      （后续单元）        |         |
             |      锁定（后续单元）  |
             |            v         v
             |      +-----------+  +-----------+
             +------|  locked   |  |  deleted  |
                    +-----------+  +-----------+
                      只能被拒       终态，软删除
```

| 状态 | 语义 | 受保护端点是否放行 |
|---|---|---|
| `active` | 邮箱已验证、未被锁定、未注销 | 放行 |
| `locked` | 账号被锁定，拒绝一切业务访问 | 拒绝（423） |
| `deleted` | 已注销，`deleted_at` 非空（软删除） | 拒绝（401） |
| `email_unverified` | 已注册但邮箱未验证 | 拒绝（403） |

转移规则：

- `email_unverified --完成验证--> active`
- `active <--解除锁定 / 锁定--> locked`
- `任意状态 --注销--> deleted`
- `deleted` 是**终态**：MUST NOT 存在 `deleted -> active` 或 `deleted -> email_unverified` 的转移；本期不提供任何恢复窗口或恢复端点。

### 2.2 端点分层

```
                    收到请求
                        |
                        v
                +---------------+
                |  参数校验     |--失败--> 400 / 40000（终止）
                +---------------+
                        | 通过
                        v
                +---------------+
                | 端点是否豁免  |
                +---------------+
                   |         |
        豁免端点    |         |   受保护端点
                   v         v
        +-----------------+  +------------------+
        | 不看账号状态     |  | 校验凭证          |--无效--> 401 / 40100
        | 由流程定义成功响应|  +------------------+
        +-----------------+          | 有效
                                     v
                            +------------------+
                            | 读取并判定状态    |
                            +------------------+
                              |      |      |
                        active| locked|  deleted / email_unverified
                              v      v      v
                            200    423    401 / 403
```

| 层 | 端点 | 是否参与状态判定 | 本期是否交付 |
|---|---|---|---|
| 豁免端点 | 登录 | 仅判锁定，不做业务拦截（表 C） | 是 |
| 豁免端点 | 刷新（`POST /api/auth/refresh`） | 不看锁定与未验证，仅拒 `deleted`（表 B） | 是 |
| 豁免端点 | 登出、重发验证、完成验证 | 否 | 是（随 `add-auth-session` / `add-email-verification`） |
| 豁免端点 | 密码重置申请 | 否 | 否（预留，仅保留豁免规则） |
| 受保护端点 | 用户信息类接口（如 `GET /api/auth/me`） | 是 | 是 |

设计意图：豁免名单是**脱困通道**。若登出也被状态拦截，`locked` 用户既用不了业务、也清不掉本地会话；若重发验证被拦截，`email_unverified` 用户永远无法自助恢复。

### 正常路径

#### Scenario 1: active 账号访问受保护端点

- **WHEN** 请求携带由该账号签发的有效 token，账号状态为 `active`，请求参数合法
- **THEN** 鉴权阶段放行，接口返回 HTTP 200 与 `code=0`
- **AND** 鉴权不修改账号状态，也不隐式延长任何锁定计时

### 异常路径

#### Scenario 2: locked 账号访问受保护端点

- **WHEN** 请求携带有效 token，账号状态为 `locked`
- **THEN** 返回 HTTP 423，`code=42300`
- **AND** `data` 仅含 `retryAfterSeconds`（`locked_until - now` 向上取整，最大 900），不含任何业务数据
- **AND** 不签发新的 token

#### Scenario 3: email_unverified 账号访问受保护端点

- **WHEN** 请求携带有效 token，账号状态为 `email_unverified`
- **THEN** 返回 HTTP 403，`code=40300`
- **AND** `data` 为 `null`
- **AND** 403 的文案不区分账号注册时长（刚注册 / 已超过宽限期但尚未回收），也不因验证码是否过期而变化
- **AND** 验证码过期属于「完成验证」端点的错误，MUST NOT 改变登录与受保护端点的 403 文案

#### Scenario 4: deleted 账号访问受保护端点

- **WHEN** 请求携带有效 token，账号状态为 `deleted`
- **THEN** 返回 HTTP 401，`code=40100`，`message` 与「凭证无效」逐字节相同
- **AND** 响应中不出现 `deleted`、`注销`、`disabled` 字样，也不出现其它可推断账号曾存在的字段

#### Scenario 5: 凭证无效时不得泄漏状态

- **WHEN** 请求携带错误密码、过期 token 或缺失凭证，且账号不处于 `locked`
- **THEN** 无论账号真实状态为 `active` / `email_unverified` / `deleted` / 根本不存在，一律返回 HTTP 401 与 `code=40100`
- **AND** MUST NOT 返回 423 或 403，也 MUST NOT 通过 `message` 差异暴露账号存在性
- **AND** `locked` 账号不适用本条：其 423 在凭证校验之前产生（见 Scenario 25 与 6 节）

#### Scenario 6: 状态判定顺序

- **WHEN** 账号状态为 `deleted` 且提交的密码错误
- **THEN** 返回 HTTP 401 与 `code=40100`，响应体与 Scenario 4、Scenario 5 完全一致
- **AND** 处理路径不得先判状态后判凭证（否则响应或耗时会暴露状态）

#### Scenario 7: 签发后状态变化

- **WHEN** 某 token 在账号 `active` 期间签发，之后账号被锁定或注销
- **THEN** 该 token 的下一次请求返回 423 或 401
- **AND** MUST NOT 因 token 未过期而继续放行

#### Scenario 8: 已注销账号不可再被读出

- **WHEN** 按标识查询一个 `status=deleted` 的用户
- **THEN** 面向业务的读取不返回该用户（`deleted_at` 非空即不可见）
- **AND** 该行仍保留在表中，不以物理删除代替

#### Scenario 9: 响应字段越界

- **WHEN** 接口返回用户对象
- **THEN** 响应 JSON 的键集合不超出 3.2 的白名单
- **AND** 任一键名匹配 `hash`、`salt`、`code`（大小写不敏感）即判定为缺陷，与值是否为空无关

#### Scenario 10: 敏感信息出现在错误文案或日志

- **WHEN** 任一请求失败并产生错误响应或日志行
- **THEN** 该文本不含密码原文、验证码原文、密码哈希、盐
- **AND** 不含可直接反推上述内容的部分片段（如哈希前 8 位）

#### Scenario 11: 豁免端点不受状态拦截

- **WHEN** `locked` 账号调用登出，或 `email_unverified` 账号调用重发验证
- **THEN** 两者均正常处理，返回该流程定义的成功响应
- **AND** MUST NOT 返回 423 或 403，MUST NOT 因状态而拒绝

#### Scenario 12: 账号不存在与密码错误不可区分

- **WHEN** 提交一个从未注册过的邮箱
- **THEN** 返回 HTTP 401 与 `code=40100`，响应体与「密码错误」逐字节相同
- **AND** 处理过程中 MUST 对固定的哑哈希执行一次等价代价的校验
- **AND** 该请求的总耗时与「账号存在但密码错误」处于同一量级（MUST NOT 因提前返回而显著更快）

#### Scenario 13: 参数校验优先于鉴权

- **WHEN** 请求同时缺少必填字段且未携带有效凭证
- **THEN** 返回 HTTP 400 与 `code=40000`，`data` 含字段级错误
- **AND** MUST NOT 返回 401，也 MUST NOT 因凭证问题跳过参数校验

#### Scenario 14: 注册与重发验证的沉默响应

- **WHEN** 以「已注册邮箱」与「未注册邮箱」分别调用注册或重发验证
- **THEN** 两次调用的 HTTP 状态、`code`、`message` 完全一致
- **AND** 差异只体现在邮件是否真的发出，MUST NOT 出现在响应体或响应耗时上

#### Scenario 15: 敏感信息不进 URL

- **WHEN** 任一接口的请求进入访问日志或被浏览器记录 Referer
- **THEN** URL 与 query string 中不含验证码、密码、token 或密码重置令牌
- **AND** 验证码与一次性令牌 MUST 通过请求体或请求头传递

#### Scenario 16: 邮箱大小写与空白变体指向同一账号

- **WHEN** 先用 `User@Example.com` 注册，再用 ` user@example.com ` 登录或查询
- **THEN** 两次操作指向同一账号
- **AND** 唯一约束建在 `trim` 并转小写后的值上，MUST NOT 允许大小写变体绕过唯一性

#### Scenario 17: 全局过滤器不误伤响应信封

- **WHEN** 任一接口返回 `{code, message, data}`，且 `data` 中含用户对象
- **THEN** 信封的 `code`、`message`、`data` 三个键均完整保留
- **AND** 只有用户对象内部的敏感键被剥离，`message` 文本不被改写

#### Scenario 18: DTO 漏写敏感字段时的兜底

- **WHEN** 某 DTO 意外声明了 `passwordHash` 之类的敏感字段并被序列化
- **THEN** 该字段在响应中被全局过滤器剥离，不呈现给调用方
- **AND** 记录一条不含字段值的告警日志；该缺陷仍由测试判定为失败（兜底不等于合规）

#### Scenario 19: access token 载荷与校验口径

- **WHEN** 解码任一已签发的 access token
- **THEN** 载荷仅含 `sub`、`iat`、`exp`，不含 `status` 或其它用户属性
- **AND** 将算法头篡改为 `none` 的 token 被拒，返回 401 / `40100`
- **AND** 签名错、过期、格式错、算法不符四种情况的响应完全一致
- **AND** refresh token 不是 JWT：对它做 base64 解码得不到任何字段，也不参与签名校验，只做哈希比对（3.9）

#### Scenario 20: 登录下发的两枚 cookie 与响应体

- **WHEN** 登录成功
- **THEN** 响应携带两枚 `Set-Cookie`：`auth_token=<jwt>; HttpOnly; SameSite=Lax; Path=/; Max-Age=900`，`refresh_token=<opaque>; HttpOnly; SameSite=Lax; Path=/api/auth/refresh; Max-Age=604800`
- **AND** 响应体中 MUST NOT 出现任何 token 原文或等价凭证
- **AND** access 的 `exp` 与 `auth_token` 的 `Max-Age` 一致；refresh 的 `expires_at` 与 `refresh_token` 的 `Max-Age` 一致，不为 cookie 单独延寿
- **AND** `refresh_token` 的 `Path` MUST 为 `/api/auth/refresh`，MUST NOT 为 `/`

#### Scenario 21: 401 只清除 access，保留 refresh

- **WHEN** 任一受保护端点返回 401 / `40100`
- **THEN** 该响应携带 `Set-Cookie: auth_token=; Path=/; Max-Age=0`
- **AND** MUST NOT 在同一响应里清除 `refresh_token`——前端需先尝试一次续期（Scenario 30）；只有 refresh 端点自身判定失败时才两枚全清（Scenario 32）
- **AND** 前端无需、也无法自行删除任一 cookie（均为 `HttpOnly`）

#### Scenario 22: 非 JSON 的状态变更请求被拒

- **WHEN** 以 `application/x-www-form-urlencoded` 或 `text/plain` 提交状态变更请求
- **THEN** 返回 HTTP 400 与 `code=40000`，不执行业务处理
- **AND** 即使该请求携带有效 cookie，也 MUST NOT 生效

#### Scenario 23: 注册成功不签发会话

- **WHEN** 以合法邮箱与密码注册成功
- **THEN** 返回 HTTP 200 与 `code=0`，`data` 为 `null`，响应 MUST NOT 携带任何 `Set-Cookie`
- **AND** 账号以 `email_unverified` 创建：用该账号登录返回 403 / `40300`；无凭证访问受保护端点返回 401 / `40100`
- **AND** 本节原口径「注册即下发与登录相同的两枚 cookie」已作废，以 `openspec/specs/auth-api` 的注册需求为准

#### Scenario 24: 过期未验证账号在注册时被惰性回收

- **WHEN** 某邮箱存在一条 `email_unverified` 且创建时间早于 7 天的账号，此时用该邮箱注册
- **THEN** 旧行被软删除（`deleted_at` 非空），新账号以 `email_unverified` 创建
- **AND** 响应与「用全新邮箱注册」完全一致（Scenario 14）
- **AND** 回收只发生在注册路径：登录一个已超宽限期的未验证账号仍返回 403，不返回 401

#### Scenario 25: 连续失败导致锁定与自动解除

- **WHEN** 同一账号连续提交错误密码
- **THEN** 第 1–5 次返回 401 / `40100`，第 6 次起返回 423 / `42300`
- **AND** `retryAfterSeconds` 等于 `locked_until - now` 向上取整，最大 900
- **AND** 失败计数按账号维护，MUST NOT 因更换 IP 或客户端而重置
- **AND** `locked_until` 到期后自动回到 `active`，无需人工介入
- **AND** 密码正确且状态 `active` 的登录成功将失败计数清零

#### Scenario 26: 不存在注销恢复路径

- **WHEN** 以任何方式尝试恢复一个 `deleted` 账号（如请求 `POST /api/auth/restore`）
- **THEN** 该路径不存在，返回统一 404 错误体，不修改任何状态
- **AND** 数据层不存在任何把 `status` 从 `deleted` 改写为其他值的写入路径（由测试与代码审阅共同守护）

#### Scenario 27: 已注销邮箱再次注册时的沉默处理

- **WHEN** 用一个已注销账号占用的邮箱注册
- **THEN** 返回与「全新邮箱注册」完全一致的状态码与文案（Scenario 14）
- **AND** MUST NOT 真正发送验证邮件，MUST NOT 创建新账号
- **AND** 响应中不得出现「已注销」「已停用」等提示，也不得透露该邮箱曾被使用

#### Scenario 28: 验证码不以明文存在

- **WHEN** 生成一封邮箱验证码并发送
- **THEN** 库中只有该码的哈希，不存在可读出原文的列或字段
- **AND** 明文只出现在发往该邮箱的邮件正文中，不出现在响应、日志与 URL
- **AND** 同一码最多校验 5 次，超限后该码作废，需重新获取

#### Scenario 29: 凭据变更后旧 token 立即失效

- **WHEN** 某账号完成密码变更（重置或修改），此前签发的 token 仍在 `exp` 有效期内
- **THEN** 该 token 的下一次请求返回 401 / `40100`，响应与「凭证无效」逐字节一致（Scenario 5）
- **AND** 判定依据为 access token 的 `iat` 早于账号的 `password_changed_at`，复用现有的按主键查行，MUST NOT 为此新增查询
- **AND** 变更后重新登录签发的新 token 不受影响

#### Scenario 30: 续期与轮换

- **WHEN** 携带有效 `refresh_token` 调用 `POST /api/auth/refresh`，此时 access 已过期
- **THEN** 返回 HTTP 200 与 `code=0`，同时签发新的 access 与新的 refresh
- **AND** 旧 refresh 行 MUST 立即写入 `revoked_at` 与 `replaced_by`（指向新行），旧值不再可用
- **AND** 新旧两枚 refresh 共享同一 `family_id`
- **AND** 响应体 MUST NOT 出现任何 token 原文

#### Scenario 31: 已作废的 refresh 被重放

- **WHEN** 一枚已被轮换作废的 refresh token 再次被提交
- **THEN** 该请求返回 401 / `40100`
- **AND** 该 token 所属 `family_id` 下的**全部** refresh 行被撤销，包括当前有效的那枚
- **AND** 响应同时清除 `auth_token` 与 `refresh_token` 两枚 cookie，用户需重新输入密码登录
- **AND** 判定为泄漏后 MUST NOT 提供容忍期内补救（如仍返回上次的新 token）：宁可误踢一次，也不给攻击者第二次机会

#### Scenario 32: refresh 失效时的统一响应

- **WHEN** 提交缺失、格式错、已过期、已作废的 refresh，或该 refresh 所属账号为 `deleted`
- **THEN** 一律返回 HTTP 401 与 `code=40100`，以上五种情况的响应逐字节一致
- **AND** 响应 MUST 同时清除 `auth_token` 与 `refresh_token`
- **AND** MUST NOT 返回 423 或 403：锁定与未验证账号在这条路径上照常续期（表 B）

#### Scenario 33: 改密后所有 refresh 失效

- **WHEN** 账号完成密码变更
- **THEN** 该用户全部 refresh 行的 `revoked_at` 被写入，包括其他设备上的会话
- **AND** 任一旧 refresh 调用续期返回 401 / `40100`，并清两枚 cookie（Scenario 32）
- **AND** 旧 access 由 `password_changed_at` 兜底失效（Scenario 29），两者不互相替代

#### Scenario 34: refresh cookie 不随业务请求发出

- **WHEN** 浏览器发起任意非 `/api/auth/refresh` 的请求
- **THEN** 请求头中只出现 `auth_token`，不出现 `refresh_token`
- **AND** 该行为由 `Path=/api/auth/refresh` 保证，MUST NOT 依赖前端过滤
- **AND** 服务端访问日志中 MUST NOT 记录任一 cookie 原文

## 3. 数据结构

### 3.1 状态枚举

```typescript
/** 用户状态，取值与库中 CHECK 约束逐字一致，不做驼峰转换 */
export type UserStatus = "active" | "locked" | "deleted" | "email_unverified";
```

| 约束 | 说明 |
|---|---|
| 字面量 | 小写下划线，`email_unverified` 不得写作 `emailUnverified` 或 `unverified` |
| 落库形态 | `VARCHAR(32)` + `CHECK` 约束，取值集合为上述四值 |
| 未知值处理 | 读取到四值之外的数据 MUST 视为服务端故障（500），MUST NOT 降级为 `active` |

### 3.2 用户对象响应（白名单）

```typescript
/** 对外暴露的用户对象。字段闭集：不得增删，除非走 Spec 变更 */
export interface UserResponse {
  /** 雪花标识，字符串形式（直传 64 位整数会在 JS 端丢精度） */
  id: string;
  /** 登录邮箱，按落库的规范化值返回 */
  email: string;
  /** 昵称。本期恒为 null（无写入路径）；将来启用时 1-40 字符 */
  nickname: string | null;
  /** 四态之一 */
  status: UserStatus;
  /** 创建时间，UTC ISO-8601（如 2026-12-04T08:30:00.000Z） */
  createdAt: string;
}
```

| 字段 | 类型 | 必填 | 约束 |
|---|---|---|---|
| `id` | `string` | 是 | 十进制数字字符串，与库中 `BIGINT` 逐位一致 |
| `email` | `string` | 是 | 已规范化（`trim` + 小写），长度 ≤ 254 |
| `nickname` | `string \| null` | 是 | 本期恒为 `null`（无写入路径）；将来启用时 1–40 字符，不用空串代替 |
| `status` | `UserStatus` | 是 | 见 3.1 |
| `createdAt` | `string` | 是 | UTC ISO-8601，毫秒精度 |

> **本期安全边界的覆盖范围**：只针对「返回用户对象的响应」——即用户信息类接口，以及注册 / 登录成功响应中的 user 部分。其他接口的其它敏感字段（见 1.2）不在本期范围；但只要落入用户对象，就仍受本白名单约束。

**禁止出现的字段**（不限于此列表，以白名单为准）：

| 禁出字段 | 常见泄漏形态 | 说明 |
|---|---|---|
| `password_hash` | `passwordHash`、`password`、`pwd` | 任何形式的密码摘要与原文 |
| `salt` | `passwordSalt`、`hashSalt` | 盐值；若采用 BCrypt / Argon2 单列编码则盐内嵌于哈希串，库中不应存在独立盐列 |
| `verification_code` | `verificationCode`、`verifyCode`、`code`（作为用户属性时） | 邮箱验证码原文或可复用的等价物；**这一条同时适用于落库**，库中只存哈希 |
| 审计与内部字段 | `version`、`deletedAt`、`updatedAt` | 属于数据层细节，不下发 |

> 白名单是唯一判定依据。黑名单只用于说明「已发生过的高危形态」，新增字段必须先进白名单才能下发。

### 3.3 状态 → 状态码映射

**表 A：受保护端点**

| 参数校验 | 凭证 | 账号状态 | HTTP | `code` | 说明 |
|---|---|---|---|---|---|
| 失败 | 任意 | 任意 | 400 | 40000 | 参数优先，`data` 含字段级错误 |
| — | 未校验 | `locked` | 423 | 42300 | 锁定判定先于凭证校验，故密码对错不影响结果 |
| 通过 | 无效 / 缺失 | 非 `locked`（含账号不存在） | 401 | 40100 | 先判凭证，故不出现 423 / 403 |
| 通过 | 有效 | `active` | 200 | 0 | 放行；成功状态码由具体接口决定（201 / 204 由对应流程单元声明） |
| 通过 | 有效 | `locked` | 423 | 42300 | 拒绝，`data.retryAfterSeconds` |
| 通过 | 有效 | `email_unverified` | 403 | 40300 | 拒绝，`data` 为 `null` |
| 通过 | 有效 | `deleted` | 401 | 40100 | 与「凭证无效」完全同形 |

**表 B：豁免端点的判定方式**

| 端点 | 判定方式 |
|---|---|
| 登录 | 不参与「凭证 → 状态」拦截链，但需先判锁定；完整顺序见表 C |
| 刷新（`POST /api/auth/refresh`） | 判据为「refresh 行有效（未过期、未作废）」+「账号未注销」。`locked` / `email_unverified` 照常签发 access，状态拦截留给它们访问受保护端点时发生（否则锁定期会把会话彻底踢掉） |
| 登出、重发验证、完成验证 | 完全豁免：不看账号状态（登出随 `add-auth-session`，重发与完成随 `add-email-verification` 交付） |
| 密码重置申请 | 完全豁免：不看账号状态（仍为预留） |

**表 C：登录端点的判定顺序**（顺序固定，不得换序）

| 步骤 | 条件 | HTTP | `code` |
|---|---|---|---|
| 1 | 参数校验失败 | 400 | 40000 |
| 2 | 账号锁定且 `locked_until` 未到期 | 423 | 42300 |
| 3 | 账号不存在或密码错误（含哑哈希等价校验） | 401 | 40100 |
| 4 | 密码正确且状态 `active` | 200 | 0 |
| 5 | 密码正确且状态 `email_unverified` | 403 | 40300 |
| 6 | 密码正确且状态 `deleted` | 401 | 40100 |

约束：

- 映射是**全域且互斥**的：任意（层级, 凭证, 状态）组合都必须命中且仅命中一行。
- `deleted` 与「凭证无效」共用 `401 + 40100` 是**刻意设计**，用于抗账号枚举。任何给注销态分配独立 `code` 或独立 `message` 的改动都会破坏该性质，必须视为契约变更。
- `423` 是**唯一**允许携带 `data` 的错误，且仅允许 `retryAfterSeconds` 一个字段；其余错误 `data` 为 `null`。
- 「账号不存在」不是状态，在表 A 中并入「凭证无效」一行，但实现必须执行 Scenario 12 的等价校验。
- 表 C 的第 2 步先于第 3 步，因此 `locked` 账号的 423 与密码是否正确无关；这是为抗爆破而**刻意接受**的枚举泄漏（见 6 节）。

### 3.4 错误码

```java
// 落地时在 com.learn.app.common.ErrorCode 新增（现有枚举无此三项）
AUTH_REQUIRED(40100, "认证信息无效", HttpStatus.UNAUTHORIZED),
EMAIL_UNVERIFIED(40300, "请先完成邮箱验证", HttpStatus.FORBIDDEN),
ACCOUNT_LOCKED(42300, "账号已被锁定", HttpStatus.LOCKED);
```

| `code` | HTTP | `message` 口径 | 触发 |
|---|---|---|---|
| `40100` | 401 | 认证信息无效 | 凭证无效、缺失、过期，账号不存在，或账号已注销（四者文案一致） |
| `40300` | 403 | 请先完成邮箱验证 | 凭证有效且状态为 `email_unverified` |
| `42300` | 423 | 账号已被锁定 | 锁定判定命中（先于凭证校验），或凭证有效且状态为 `locked` |

- `message` 面向用户，不得包含账号标识、状态枚举原名或内部字段名。
- 错误响应仍使用 `{code, message, data}` 结构。

### 3.5 表示约定

| 项 | 约定 |
|---|---|
| 标识 | HTTP 层一律 `string`；Java 侧 `long`，序列化时转字符串 |
| 状态 | 见 3.1，小写下划线字面量 |
| 邮箱 | 落库前 `trim` + 转小写；唯一约束建在规范化后的值上 |
| 时间 | UTC ISO-8601，毫秒精度，以 `Z` 结尾 |
| 字段命名 | camelCase（与项目既有约定一致）；库中列名 snake_case |
| 错误码段位 | `4xxxx` 前三位对齐 HTTP 状态：400 → `40000`、401 → `40100`、403 → `40300`、423 → `42300`；后续 409 / 429 依此类推，不另立新规则 |

### 3.6 客户端动作约定

| HTTP / `code` | 客户端动作 |
|---|---|
| 200 / `0` | 正常渲染 |
| 400 / `40000` | 表单字段级报错，不跳转，不清理凭证 |
| 401 / `40100`（来自业务端点） | 若有 `refresh_token`：静默调 `POST /api/auth/refresh` 并重放原请求**一次**；成功则用户无感，失败时两枚 cookie 已被服务端清空，跳登录页（不提示「账号已注销」） |
| 401 / `40100`（来自刷新端点） | 直接跳登录页；MUST NOT 重试刷新（否则形成循环并触发 Scenario 31） |
| 403 / `40300` | **保留**凭证，跳「验证邮箱」引导页 |
| 423 / `42300` | **保留**凭证，展示锁定提示，按 `retryAfterSeconds` 倒计时 |

续期实现约束：

- **单飞（single-flight）**：同一时刻只允许一个续期请求在飞；其余 401 请求排队等它的结果，不得各自发起刷新。并发使用同一枚 refresh 会被判为重放，整链被撤销（Scenario 31）。
- **只重放一次**：续期后原请求仍返回 401 即视为失败，不得二次续期。
- **SSR 不参与续期**：服务端渲染只转发 `auth_token`，遇 401 按未登录态渲染（1.3）。
- 前端 MUST NOT 读取或解析任一 token 的内容，两者均为 `HttpOnly`。

### 3.7 全局响应过滤器（纵深防御）

| 规则 | 说明 |
|---|---|
| 定位 | **只做减法**：只能剥离，不能放行。白名单由 DTO 保证，过滤器不承担「允许哪些字段」的职责 |
| 作用范围 | 只处理用户对象（含嵌套对象与数组元素），MUST NOT 触碰响应信封 |
| 信封豁免 | 信封的 `code` / `message` / `data` MUST NOT 被剥离或改写——`code` 同时是禁出键名，极易被误伤 |
| 匹配口径 | 键名大小写不敏感，同时覆盖 `snake_case` 与 `camelCase` |
| 命中行为 | 剥离字段并记录一条告警日志（不含字段值） |
| 失效风险 | 过滤器未命中即静默放行，因此测试必须同时验证「DTO 层已阻止」与「过滤器能兜住 DTO 漏写」两条 |

### 3.8 Token 策略（双 token）

**Access token**

| 项 | 约定 |
|---|---|
| 形态 | JWT，HS256 |
| 载荷内容 | 仅 `sub`（用户标识，字符串）、`iat`、`exp`；MUST NOT 含 `status`、邮箱、昵称、角色、`family_id` |
| 有效期 | 15 分钟（`exp = iat + 900`），不滑动续期 |
| 存放 | cookie `auth_token`：`HttpOnly` + `SameSite=Lax` + `Path=/` + `Max-Age=900`；HTTPS 环境 MUST 带 `Secure`；MUST NOT 出现在响应体、localStorage、URL |
| 状态权威 | claims 不含状态，受保护端点每次请求按 `sub` 查库判定（Scenario 7） |
| 算法校验 | 固定 HS256，MUST NOT 信任头部声明的 `alg` |
| 校验失败 | 签名错、过期、格式错、算法不符四种情况 MUST 返回完全相同的 401 / `40100`（Scenario 19） |
| 凭据变更 | `iat` 早于账号 `password_changed_at` 即无效（Scenario 29） |
| 被动失效上限 | 无撤销动作时，access 最长再活 15 分钟——这是保留无状态 JWT 换来「少查一次凭据表」的代价 |

**Refresh token**

| 项 | 约定 |
|---|---|
| 形态 | **不透明随机串**：32 字节 CSPRNG，base64url 编码；不是 JWT，不含任何可解码信息 |
| 有效期 | 7 天（`expires_at = 签发 + 604800s`），每次轮换重新计时 |
| 存放 | cookie `refresh_token`：`HttpOnly` + `SameSite=Lax` + `Path=/api/auth/refresh` + `Max-Age=604800`；HTTPS 环境 MUST 带 `Secure` |
| Path 隔离 | `Path` MUST 限定为 `/api/auth/refresh`，使浏览器不在其它请求上携带它（Scenario 34） |
| 服务端存储 | 只存 SHA-256 十六进制哈希，原文仅在一枚 `Set-Cookie` 中出现（3.9） |
| 轮换 | 每次使用即作废并签发新的一枚（一次性）；新旧共享 `family_id`（Scenario 30） |
| 重用检测 | 已作废的 refresh 被再次提交即视为泄漏，撤销整个 `family_id` 并清两枚 cookie（Scenario 31） |
| 撤销时机 | 改密全量撤销、注销全量撤销、重用检测链级撤销、自然过期（Scenario 33） |

**两者共同**

| 项 | 约定 |
|---|---|
| 清除口径 | 业务端点 401 只清 `auth_token`（Scenario 21）；refresh 端点 401 清两枚（Scenario 32） |
| 登出 | `POST /api/auth/logout`（随 `add-auth-session` 交付）：任意凭证状态返回 200、清两枚 cookie、撤销 refresh 链；失效也可来自轮换撤销、改密、注销或过期 |
| 泄漏面 | 任一 token MUST NOT 出现在 URL、query、响应体、localStorage 与日志（Scenario 15） |
| CSRF 防护 | 两枚均 `SameSite=Lax`；状态变更接口只接受 `application/json`，且 MUST NOT 用 GET 改状态（Scenario 22） |
| 密钥 | JWT 签名密钥从环境变量读取（1.3）；refresh 是随机串，哈希用 SHA-256 且不加盐——值本身已是高熵，慢哈希无收益 |

### 3.9 refresh token 存储

```sql
-- user_refresh_tokens（命名与列风格遵循 database-convention）
id           BIGINT       PRIMARY KEY   -- 雪花
user_id      BIGINT       NOT NULL      -- 归属用户
family_id    BIGINT       NOT NULL      -- 轮换链标识，首枚取自身 id，后续继承
token_hash   VARCHAR(64)  NOT NULL      -- SHA-256 hex，唯一
issued_at    TIMESTAMP    NOT NULL
expires_at   TIMESTAMP    NOT NULL
revoked_at   TIMESTAMP    NULL          -- 作废时间：轮换 / 改密撤销 / 重用检测
replaced_by  BIGINT       NULL          -- 轮换链指针，仅用于审计，不参与撤销
-- 公共列：created_at / updated_at / version / deleted_at
```

| 规则 | 说明 |
|---|---|
| 唯一约束 | `uq_refresh_token_hash(token_hash)` |
| 索引 | `idx_refresh_user(user_id)`、`idx_refresh_family(family_id)`；加主键共 4 条，未超 `database-convention` 的 5 条上限 |
| 撤销实现 | 链级撤销按 `family_id` 批量写 `revoked_at`；全量撤销（改密、注销）按 `user_id` 批量写 |
| 行不删除 | 撤销与过期都只写时间戳，行保留给重用检测用；仅当 `expires_at` 超过保留期（30 天）后才允许清理 |
| 与软删除的关系 | `deleted_at` 是数据层软删除，`revoked_at` 是业务失效，两者并存；有效判定只看 `revoked_at IS NULL AND expires_at > now` |
| 不可逆 | `token_hash` 无法还原原文；查询只能「拿候选值算哈希再比对」 |
| 写入量 | 登录与注册各 1 次插入；每次续期 1 次插入 + 1 次更新 |

## 4. 验收标准（ACCEPTANCE Checklist）

### 状态机与映射验收

- [ ] 四态字面量与库中 `CHECK` 取值逐字一致，无驼峰变体（3.1）
- [ ] `active` + 有效凭证放行，`code=0`（Scenario 1）
- [ ] `locked` + 有效凭证返回 423 / `42300`，`data` 仅含 `retryAfterSeconds`，不签发 token（Scenario 2）
- [ ] `email_unverified` + 有效凭证返回 403 / `40300`，`data` 为 `null`（Scenario 3）
- [ ] `deleted` + 有效凭证返回 401 / `40100`，响应与凭证无效逐字节一致（Scenario 4）
- [ ] 锁定或注销后，此前签发的 token 下一次请求即被拒（Scenario 7）
- [ ] 已注销用户不出现在任何业务读取结果中，行仍保留（Scenario 8）
- [ ] 不存在 `deleted -> active` / `deleted -> email_unverified` 的代码路径
- [ ] 读取到四值之外的状态值时报 500，而非降级为 `active`

### 端点分层与优先级验收

- [ ] `locked` 账号调用登出、`email_unverified` 账号调用重发验证，均正常处理（Scenario 11）
- [ ] 豁免端点不因账号状态返回 423 / 403（Scenario 11）
- [ ] 参数缺失 + 凭证无效的组合返回 400 / `40000`，而非 401（Scenario 13）

### 抗枚举验收

- [ ] 凭证无效时，四种状态响应完全一致，均为 401 / `40100`（Scenario 5）
- [ ] `deleted` + 密码错误与 `deleted` + 密码正确返回完全相同（Scenario 6）
- [ ] 账号不存在时仍执行一次哑哈希校验，响应与「密码错误」同形（Scenario 12）
- [ ] 「账号存在但密码错」与「账号不存在」的耗时处于同一量级（Scenario 12）
- [ ] 已注册邮箱与未注册邮箱调用注册 / 重发验证，状态码与文案完全一致（Scenario 14）

### 安全边界验收

- [ ] 用户对象响应的键集合等于白名单五项，无第六项（Scenario 9）
- [ ] 本期 `nickname` 恒为 `null`，不出现空串（3.2）
- [ ] 任一响应 JSON 中不存在匹配 `hash`、`salt`、`code` 的键名（大小写不敏感）
- [ ] `password_hash` / `salt` / `verification_code` 不出现在响应、错误文案、日志三处（Scenario 10）
- [ ] 验证码、密码、token 不出现在 URL 与 query string（Scenario 15）
- [ ] 错误 `message` 不含账号标识与状态枚举原名
- [ ] 盐以哈希串内嵌方式存在时，库中无独立 `salt` 列（若最终选型如此）

### 安全边界与兜底验收

- [ ] 信封 `code` / `message` / `data` 三键不被过滤器剥离或改写（Scenario 17）
- [ ] DTO 漏写敏感字段时，过滤器剥离并记录不含值的告警（Scenario 18）
- [ ] 过滤器只做减法：白名单之外的新字段不会因过滤器存在而被「允许」下发
- [ ] 本期断言只覆盖用户信息类接口的响应，1.2 列出的其他敏感字段未被误纳入

### Token 验收

- [ ] access token 载荷仅含 `sub` / `iat` / `exp`，无状态与用户属性（Scenario 19）
- [ ] 对 refresh token 做 base64 解码得不到任何字段，服务端只按哈希比对（Scenario 19）
- [ ] 算法头被改为 `none` 的 token 返回 401 / `40100`（Scenario 19）
- [ ] 签名错、过期、格式错、算法不符四种情况的响应逐字节一致
- [ ] 密钥缺失或过短时应用启动失败；密钥不出现在日志、配置样例与错误响应
- [ ] 受保护端点的每次请求都执行状态查询，不依赖 token 内的任何快照
- [ ] 登录响应携带两枚 `Set-Cookie`：`auth_token`（`Path=/`，`Max-Age=900`）与 `refresh_token`（`Path=/api/auth/refresh`，`Max-Age=604800`），均含 `HttpOnly` 与 `SameSite=Lax`（Scenario 20）
- [ ] 登录响应体不含任何 token 原文（Scenario 20）
- [ ] 业务端点 401 只下发清除 `auth_token` 的 `Set-Cookie`，`refresh_token` 未被清除（Scenario 21）
- [ ] 非 JSON 的状态变更请求返回 400 / `40000`，不执行业务（Scenario 22）
- [ ] 状态变更接口不使用 GET，GET 请求不修改任何账号状态
- [ ] 注册成功响应为 200 / `code=0` / `data:null`，且不含任何 `Set-Cookie`（Scenario 23）
- [ ] 注册后直接用该账号登录返回 403 / `40300`（Scenario 23）
- [ ] 超 7 天的未验证账号在同邮箱再次注册时被软删除并重建，响应与新邮箱注册一致（Scenario 24）
- [ ] 超宽限期的未验证账号登录仍返回 403，不返回 401（Scenario 24）
- [ ] 连续 5 次密码错误后第 6 次返回 423 / `42300`，`retryAfterSeconds` ≤ 900（Scenario 25）
- [ ] 锁定期间即使密码正确也返回 423，不返回 200（表 C 第 2 步）
- [ ] `locked_until` 到期后无需人工介入即恢复 `active`（Scenario 25）
- [ ] 登录成功后失败计数清零（Scenario 25）
- [ ] 不存在能把 `deleted` 改回其他状态的端点或数据写入路径（Scenario 26）
- [ ] 请求不存在的恢复接口返回统一 404 错误体，状态不变（Scenario 26）
- [ ] 用已注销邮箱注册时响应与全新邮箱完全一致，且不发信、不建号（Scenario 27）
- [ ] 验证码在库中仅有哈希，无任何可读出原文的列（Scenario 28）
- [ ] 同一验证码第 6 次校验被拒，且该码作废（Scenario 28）
- [ ] 密码变更后，变更前签发的 token 下一次请求返回 401 / `40100`，与凭证无效同形（Scenario 29）
- [ ] 凭据变更失效的判定不引入额外查询（复用按主键取行）

### 续期与撤销验收

- [ ] 有效 refresh 调用 `POST /api/auth/refresh` 返回 200 / `code=0`，同时下发新 access 与新 refresh（Scenario 30）
- [ ] 被轮换掉的 refresh 行写入 `revoked_at` 与 `replaced_by`，旧值立即不可用（Scenario 30）
- [ ] 新旧 refresh 共享同一 `family_id`（Scenario 30）
- [ ] 续期响应体不含任何 token 原文（Scenario 30）
- [ ] 重放已作废的 refresh 返回 401 / `40100`，且同族其余 refresh 全部被撤销（Scenario 31）
- [ ] 重放检测命中时两枚 cookie 均被清除，重新登录方可恢复（Scenario 31）
- [ ] refresh 缺失 / 格式错 / 过期 / 已作废 / 账号已注销 五种情况响应逐字节一致（Scenario 32）
- [ ] refresh 端点 401 同时清除两枚 cookie（Scenario 32）
- [ ] `locked` 与 `email_unverified` 账号续期返回 200，不返回 423 / 403（表 B、Scenario 32）
- [ ] 改密后该用户全部 refresh 行被撤销，含其他设备（Scenario 33）
- [ ] 非 `/api/auth/refresh` 的请求不携带 `refresh_token`（Scenario 34）
- [ ] 前端并发 401 只触发一次续期（3.6 单飞约束）

### 规范化验收

- [ ] `User@Example.com` 与 ` user@example.com ` 指向同一账号（Scenario 16）
- [ ] 唯一约束建在规范化值上，大小写变体无法注册成第二个账号（Scenario 16）

### 可测试性验收

- [ ] 状态码映射以参数化测试覆盖表 A 的全部组合，用例数与表 A 数据行一致
- [ ] 豁免端点的「不受状态拦截」由独立用例覆盖，不夹带在受保护端点的用例里
- [ ] 「字段白名单」由 JSON 键快照断言守护，新增字段未进白名单时测试失败
- [ ] 敏感字段断言同时匹配 camelCase 与 snake_case 两种形态
- [ ] 锁定与验证过期场景通过注入 `Clock` 驱动，不依赖真实等待

### 待定项阻塞提醒

- [ ] 5 节任一待定项在对应流程单元落地前，本文档 2 节场景不得被改写以迁就实现

## 5. 待定项（等你拍板，本版不预设）

| # | 待定项 | 影响面 | 建议方向 |
|---|---|---|---|
| 1 | ~~注册方式~~ | 已定：邮箱 + 密码；保留 `email_unverified`，403 分支成立 | — |
| 2 | ~~注册是否自动签发受限 token~~ | 已定：注册不签发会话，只有登录下发 token（`add-auth-backend` 变更后更新） | — |
| 3 | ~~注销可恢复窗口~~ | 已定：真终态，不可恢复；无恢复端点、无恢复窗口 | — |
| 4 | ~~注销后同邮箱能否重新注册~~ | 已定：邮箱永久占用；再注册返回沉默响应但不发信 | — |
| 5 | ~~锁定触发与解除~~ | 已定：连续 5 次密码错误锁 15 分钟，`locked_until` 到期自动解除，无管理员锁定 | — |
| 6 | ~~验证码存储形态~~ | 已定：6 位数字码，存哈希，TTL 15 分钟，5 次尝试上限 | — |
| 7 | ~~密码重置路径~~ | 已定（旧 token 失效口径）：凭据变更即失效，users 加 `password_changed_at`，`iat` 早于即 401；重置流程本身归密码重置单元 | — |
| 8 | ~~`email_unverified` 是否有寿命~~ | 已定：7 天宽限期，注册路径惰性回收（旧行软删除） | — |
| 9 | ~~`nickname` 是否唯一、是否可改~~ | 已定：本期无写入路径，恒为 `null`；唯一性与可改性随资料编辑单元确定 | — |
| 10 | ~~Token 的存放与传输方式~~ | 已定：双 token 均走 `HttpOnly` + `SameSite=Lax` cookie；access `Path=/`，refresh `Path=/api/auth/refresh` | — |
| 11 | ~~Token 有效期与是否续期~~ | 已定：access 15 分钟；refresh 7 天，由 `/api/auth/refresh` 轮换续期 | — |
| 12 | ~~登出是否纳入本期~~ | 已定：纳入；由 `add-auth-session` 交付 `POST /api/auth/logout`，同时保留 refresh 撤销（改密 / 注销 / 重用检测）与自然过期 | — |
| 13 | ~~是否采用双 token、refresh 如何轮换~~ | 已定：双 token；refresh 一次性轮换 + 重用检测整链撤销，用 `family_id` 标识轮换链 | — |

> 13 项全部定稿，无待定项。密码重置流程与资料编辑（`nickname` 写入）的接口细节随各自单元确定，不影响本契约的 2 节场景。

## 6. 已知缺口与风险（标注，本版不解决）

| 风险 | 说明 | 处置 |
|---|---|---|
| **无限流** | 抗枚举只堵住了「问」，没堵住「猜」；现有 5 次/15 分钟的账号级锁定是最弱防护，分布式爆破仍无遮拦 | 待限流单元 |
| **自动锁定泄漏账号存在性** | 第 6 次请求的 423 直接确认该邮箱已注册，与 Scenario 4/5/12 的抗枚举目标相反 | 已接受：优先抗爆破；彻底解决需按 IP 限流，或在未注册邮箱上做虚拟计数 |
| **自动锁定可被用于 DoS** | 任何人可用他人邮箱错 5 次，将其锁 15 分钟；按账号计数使该攻击成立 | 已接受（15 分钟上限可控）；缓解需改为「邮箱 + IP」双维计数 |
| **雪花 ID 的信息量** | 对外 `id` 近似有序，可估算注册时间与用户总量 | 若需彻底切断，得引入随机 `publicId`，牵动数据层，属架构变更 |
| **`retryAfterSeconds` 精度** | 依赖服务端与客户端时钟偏差，客户端倒计时可能偏几秒 | 仅作展示，不得作为授权依据 |
| **豁免端点可能被滥用** | 豁免端点是攻击面（尤其登录、重发验证、刷新） | 由限流单元覆盖，不在契约层解决 |
| **误注销不可逆** | 无恢复窗口，误点注销后账号与邮箱永久报废 | 已接受；产品侧需在注销入口做二次确认（属注销流程 spec） |
| **已注销邮箱的死胡同** | 用户重新注册会看到「邮件已发送」但永远收不到，从用户视角是静默失败 | 已接受；若要改善需改走墓碑改写（会改动邮箱唯一性语义） |
| **全局过滤器存在盲区** | 只拦得住 HTTP 响应；日志对象、事件、内部调用、非 JSON 序列化路径都绕过它 | 过滤器是纵深防御，不是唯一防线；DTO 白名单才是主防线 |
| **access 仍有 15 分钟撤销空窗** | refresh 能撤销，但已签发的 access 无法单独作废：改密或撤销会话后，旧 access 最多还能用 15 分钟 | 已接受（15 分钟是刻意上限）；要消除需每请求查会话表或引入 jti 名单 |
| **重用检测会误伤并发客户端** | 同一枚 refresh 被并发使用（多标签页、Service Worker、脚本重试）会被判为重放，整链撤销把合法用户踢出；3.6 的单飞只能管住单页面内的并发 | 已接受：主要缓解是跨标签页用 Web Locks API 互斥，且 SSR 不续期（1.3）；未实现前会偶发误踢 |
| **refresh 表把无状态变成有状态** | 每次续期 1 次插入 + 1 次更新，会话规模直接变成写压力与存储压力，还需清理过期行 | 已接受；行清理是运维任务，不是正确性依赖（校验只看 `revoked_at` / `expires_at`） |
