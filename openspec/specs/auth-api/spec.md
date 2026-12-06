# auth-api Specification

## Purpose

定义 WanderChina 后端认证接口的可观察契约：注册、登录、会话续期与令牌校验四个端点，以及它们共享的字段约束、状态判定顺序、错误码、凭证下发与清除口径，使前端页面与后续受保护页面只需依赖一种成功形态与一套失败语义。

## Requirements

### Requirement: 凭证接口只接受 POST 与 JSON

注册与登录 SHALL 只接受 `POST` 与 `application/json`，媒体类型判定 MUST 只比较分号前的值。媒体类型不符 SHALL 返回 HTTP 415 与 `code=41500`；请求体不是合法 JSON SHALL 返回 HTTP 400 与 `code=40000`；非 `POST` 方法 SHALL 返回 HTTP 405 与 `code=40500`。以上三种情况 MUST NOT 下发任何 `Set-Cookie`，MUST NOT 改变账号状态与失败计数。

#### Scenario: 表单编码被拒

- **WHEN** 以 `application/x-www-form-urlencoded` 向 `/api/auth/login` 提交合法邮箱与密码
- **THEN** 返回 HTTP 415 与 `code=41500`，响应中不含任何 `Set-Cookie`

#### Scenario: 参数化媒体类型

- **WHEN** 分别以 `application/json; charset=utf-8` 与 `text/plain; profile=application/json` 提交同一份凭证
- **THEN** 前者正常处理，后者返回 HTTP 415 与 `code=41500`

#### Scenario: 请求体不是合法 JSON

- **WHEN** 以 `application/json` 提交截断或语法错误的 JSON
- **THEN** 返回 HTTP 400 与 `code=40000`，账号状态与失败计数均未改变

#### Scenario: 非 POST 方法不生效

- **WHEN** 以 `GET`、`PUT` 或 `DELETE` 请求 `/api/auth/login` 或 `/api/auth/register`
- **THEN** 返回 HTTP 405 与 `code=40500`，响应中不含 `Set-Cookie`，账号状态与失败计数均未改变

### Requirement: 邮箱字段的约束与规范化

`email` SHALL 为必填的 JSON 字符串，长度 MUST ≤254 字符，且 MUST 形如「本地部分@域名.顶级域」。服务端 SHALL 在落库前去除首尾空白并转为小写，唯一性 MUST 建在规范化后的值上；除大小写与首尾空白外 MUST NOT 改写用户输入。违反任一约束 SHALL 返回 HTTP 400 与 `code=40000`，对应错误项的 `field` 取 `email`。

#### Scenario: 大小写与空白指向同一账号

- **WHEN** 先用 `User@Example.com` 注册，再用 ` user@example.com ` 注册或登录
- **THEN** 两次操作指向同一账号，MUST NOT 建立第二个账号

#### Scenario: 超长邮箱被拒

- **WHEN** 提交长度为 255 的邮箱
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 中存在 `field` 为 `email` 的项

#### Scenario: 格式不合法被拒

- **WHEN** 提交不含 `@` 或缺少域名部分的邮箱
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 中存在 `field` 为 `email` 的项

### Requirement: 密码字段的约束

`password` SHALL 为必填的 JSON 字符串，长度 MUST 在 8–64 字符之间（按字符计，不按字节）。服务端 MUST NOT 去除或改写密码中的任何字符，首尾空格属于密码本身。服务端 MUST NOT 以可还原形式保存密码，MUST NOT 在响应、错误文案或日志中输出密码原文。长度违规 SHALL 返回 HTTP 400 与 `code=40000`，对应错误项的 `field` 取 `password`。

#### Scenario: 长度不足

- **WHEN** 提交 7 位密码
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 中存在 `field` 为 `password` 的项

#### Scenario: 长度超限

- **WHEN** 提交 65 位密码
- **THEN** 返回 HTTP 400 与 `code=40000`，`data.fields` 中存在 `field` 为 `password` 的项

#### Scenario: 边界值通过

- **WHEN** 分别以 8 位与 64 位密码提交注册
- **THEN** 两次均返回 HTTP 200 与 `code=0`

#### Scenario: 首尾空格属于密码本身

- **WHEN** 以包含首尾空格的密码注册后，改用去掉空格的同一密码登录
- **THEN** 登录返回 HTTP 401 与 `code=40100`

### Requirement: 注册的沉默响应

对「从未注册」「已注册」「已注销」三类邮箱，注册接口 SHALL 返回完全一致的 HTTP 状态、`code`、`message`、`data` 与响应头集合。差异 MUST 只体现为是否真的发出验证邮件，MUST NOT 体现在响应内容、响应耗时或是否建立账号上。响应 MUST NOT 出现「已注册」「已被使用」「已存在」等可推断邮箱曾被使用的措辞。

#### Scenario: 三类邮箱响应完全一致

- **WHEN** 分别用全新邮箱、已注册邮箱与已注销账号占用的邮箱提交注册
- **THEN** 三次响应的状态码、`code`、`message`、`data` 与 `Set-Cookie` 集合完全相同

#### Scenario: 已注册邮箱不被覆盖

- **WHEN** 用已注册邮箱提交一个不同的密码
- **THEN** 返回与全新邮箱一致的响应，原账号密码未被修改，登录仍只接受原密码

#### Scenario: 已注销邮箱不建号不发信

- **WHEN** 用已注销账号占用的邮箱注册
- **THEN** 返回与全新邮箱一致的响应，MUST NOT 创建新账号，MUST NOT 发出验证邮件

### Requirement: 注册不签发会话

注册成功 SHALL 返回 HTTP 200、`code=0` 与 `data` 为 `null`，且 MUST NOT 下发任何 `Set-Cookie`，与邮箱是否已存在无关。登录态 SHALL 只能由登录或续期建立。注册响应体 MUST NOT 内联用户对象或回显邮箱。

#### Scenario: 成功响应不含 cookie

- **WHEN** 检查一次成功注册响应
- **THEN** 响应头不存在任何 `Set-Cookie`，响应体键集合恰为 `code`、`message`、`data`

#### Scenario: 注册后仍是未登录态

- **WHEN** 注册成功后立即访问 `GET /api/auth/me`
- **THEN** 返回 HTTP 401 与 `code=40100`，因为请求未携带任何凭证

### Requirement: 未验证账号的宽限期与惰性回收

创建超过 7 天且仍处于未验证状态的账号 SHALL 在该邮箱再次注册时被软删除，并以新账号重建；回收 MUST 只发生在注册路径，MUST NOT 依赖定时任务。登录一个超过宽限期的未验证账号 SHALL 仍返回 HTTP 403 与 `code=40300`，MUST NOT 返回 401。

#### Scenario: 超期账号在同邮箱注册时被重建

- **WHEN** 用创建于 8 天前的未验证账号邮箱再次注册
- **THEN** 旧账号被软删除、新账号创建，响应与全新邮箱注册完全一致

#### Scenario: 超期不改变登录的 403

- **WHEN** 用创建于 8 天前的未验证账号与正确密码登录
- **THEN** 返回 HTTP 403 与 `code=40300`，`data` 为 `null`

### Requirement: 登录的状态判定顺序

登录 SHALL 按固定顺序判定：参数校验 → 锁定 → 凭证 → 账号状态，顺序 MUST NOT 换序。参数校验失败返回 400 与 `40000`；锁定未到期返回 423 与 `42300`；凭证无效、账号不存在与账号已注销三者返回逐字节一致的 401 与 `40100`；密码正确且状态为 `active` 返回 200 与 `0`；密码正确且状态为 `email_unverified` 返回 403 与 `40300`。

#### Scenario: 参数缺失优先于凭证

- **WHEN** 请求同时缺少 `password` 且未携带有效凭证
- **THEN** 返回 HTTP 400 与 `code=40000`，MUST NOT 返回 401

#### Scenario: 锁定优先于凭证校验

- **WHEN** 处于锁定期的账号提交正确密码
- **THEN** 返回 HTTP 423 与 `code=42300`，MUST NOT 返回 200

#### Scenario: 凭证错误

- **WHEN** 用已注册邮箱与错误密码登录
- **THEN** 返回 HTTP 401 与 `code=40100`，响应中不含 `Set-Cookie`

#### Scenario: 未验证账号密码正确

- **WHEN** 用未验证账号与正确密码登录
- **THEN** 返回 HTTP 403 与 `code=40300`，`data` 为 `null`，响应中不含 `Set-Cookie`

#### Scenario: 已注销账号与凭证无效同形

- **WHEN** 分别用已注销账号的正确密码、已注销账号的错误密码与从未注册的邮箱登录
- **THEN** 三次响应的状态码、`code` 与 `message` 逐字节一致

### Requirement: 抗枚举的等价凭证校验

账号不存在时，服务端 MUST 仍执行一次与真实密码校验等价代价的校验，使「账号不存在」与「密码错误」在响应与耗时上不可区分。两条路径 SHALL 各执行且仅执行一次代价相当的密码校验。

#### Scenario: 不存在邮箱与密码错误同形

- **WHEN** 分别用从未注册的邮箱与已注册邮箱加错误密码登录
- **THEN** 两次响应的状态码、`code`、`message` 与响应头集合完全相同

#### Scenario: 两条路径都执行等价校验

- **WHEN** 以测试替身统计密码校验的调用次数
- **THEN** 「账号不存在」与「密码错误」两条路径各执行一次，次数相同

### Requirement: 连续失败导致的锁定与自动解除

同一账号连续 5 次密码错误后，第 6 次起的登录 SHALL 返回 HTTP 423 与 `code=42300`。`data` MUST 仅含 `retryAfterSeconds`，取值为解锁时刻与当前时刻之差向上取整，且 MUST 介于 1 与 900 之间。锁定期满 SHALL 自动回到可用状态；一次成功登录 SHALL 将失败计数清零。失败计数 SHALL 按账号维护，MUST NOT 因来源 IP 或客户端变化而重置。

#### Scenario: 第 6 次被锁定

- **WHEN** 对同一账号连续提交 6 次错误密码
- **THEN** 前 5 次返回 401 与 `code=40100`，第 6 次返回 423 与 `code=42300`

#### Scenario: 剩余秒数只有一项

- **WHEN** 检查任一锁定响应的 `data`
- **THEN** 键集合恰为 `retryAfterSeconds`，其值为 1 到 900 之间的整数

#### Scenario: 锁定期满自动解除

- **WHEN** 在注入时钟上把当前时间推进到解锁时刻之后，再用正确密码登录
- **THEN** 返回 HTTP 200 与 `code=0`

#### Scenario: 成功登录清零计数

- **WHEN** 连续 4 次密码错误后登录成功，再连续提交 5 次错误密码
- **THEN** 第 5 次仍返回 HTTP 401，MUST NOT 返回 423

### Requirement: 登录成功下发两枚 cookie

登录成功 SHALL 下发两枚 cookie：`auth_token`（`HttpOnly`、`SameSite=Lax`、`Path=/`、`Max-Age=900`）与 `refresh_token`（`HttpOnly`、`SameSite=Lax`、`Path=/api/auth/refresh`、`Max-Age=604800`）。HTTPS 环境下两枚 MUST 带 `Secure`，本地 http 环境 MUST NOT 带。`refresh_token` 的 `Path` MUST NOT 为 `/`。响应体 MUST NOT 出现任何 token 原文。

#### Scenario: 两枚齐备且属性正确

- **WHEN** 检查一次成功登录的响应头
- **THEN** 存在两枚 `Set-Cookie`，属性与上述规定逐项一致

#### Scenario: 响应体不含凭证

- **WHEN** 检查成功登录的响应体
- **THEN** 仅含 `code`、`message`、`data` 三个键，且不存在任何 token 原文

#### Scenario: Secure 按协议取值

- **WHEN** 在 `http://` 与 `https://` 两种环境下分别登录
- **THEN** 前者的两枚 cookie 不含 `Secure`，后者两枚均含 `Secure`

### Requirement: 业务端点失败的凭证清除口径

登录失败（400、401、403、423）MUST NOT 下发任何 `Set-Cookie`，包括清除型。受保护端点返回 401 与 `40100` 时 SHALL 只下发清除 `auth_token` 的 `Set-Cookie`，MUST NOT 在同一响应清除 `refresh_token`。两枚同时清除只允许发生在续期端点的失败路径与登出端点。

#### Scenario: 登录失败不清凭证

- **WHEN** 分别触发登录的 400、401、403、423 四种失败
- **THEN** 四次响应中均不含任何 `Set-Cookie`

#### Scenario: 业务端点 401 只清 access

- **WHEN** `GET /api/auth/me` 因凭证无效返回 401
- **THEN** 响应携带清除 `auth_token` 的 `Set-Cookie`，且不携带针对 `refresh_token` 的 `Set-Cookie`

#### Scenario: 登出同时清除两枚

- **WHEN** 调用 `POST /api/auth/logout`
- **THEN** 同一响应中同时携带针对 `auth_token` 与 `refresh_token` 的清除型 `Set-Cookie`

### Requirement: 用户对象响应的字段白名单

`GET /api/auth/me` 在凭证有效且账号为 `active` 时 SHALL 返回 HTTP 200 与 `code=0`，`data` 为当前账号的用户对象。该对象键集合 MUST 恰为 `id`、`email`、`nickname`、`status`、`createdAt` 五项；`id` MUST 为十进制数字字符串；`nickname` 本期恒为 `null`，MUST NOT 用空串代替；`createdAt` MUST 为 UTC ISO-8601 毫秒精度。响应 MUST NOT 含匹配 `hash`、`salt`、`code` 的键名（大小写不敏感）。

#### Scenario: 正常返回

- **WHEN** 携带有效 token 访问该端点且账号为 `active`
- **THEN** 返回 HTTP 200，`code` 为 `0`，`data` 键集合恰为上述五项

#### Scenario: 标识以字符串呈现

- **WHEN** 检查响应中的 `id`
- **THEN** 其类型为字符串，内容为十进制数字，与库中整数逐位一致

#### Scenario: 越界字段判定为缺陷

- **WHEN** 响应中出现 `passwordHash`、`salt` 或作为用户属性的 `code`
- **THEN** 该响应判定为缺陷，与这些键的取值是否为空无关

#### Scenario: 非 active 状态的映射

- **WHEN** 携带有效 token 分别访问状态为 `email_unverified`、`locked`、`deleted` 的账号
- **THEN** 依次返回 403 与 `40300`（`data` 为 `null`）、423 与 `42300`（`data` 仅含 `retryAfterSeconds`）、401 与 `40100`（与凭证无效同形）

### Requirement: access token 的载荷与校验口径

`auth_token` SHALL 为 HS256 签名的 JWT，载荷 MUST 仅含 `sub`、`iat`、`exp`，MUST NOT 含账号状态或其它用户属性。账号状态 MUST 在每次请求时按 `sub` 从存储读取，MUST NOT 由载荷决定。算法头被改为 `none`、签名错误、已过期、格式错误四种情况 SHALL 返回逐字节一致的 401 与 `40100`。`iat` 早于账号最近一次密码变更时刻的 token SHALL 视为无效。

#### Scenario: 载荷只有三个键

- **WHEN** 解码任一已签发的 `auth_token`
- **THEN** 载荷键集合恰为 `sub`、`iat`、`exp`

#### Scenario: 状态变化立即生效

- **WHEN** 一个在 `active` 期间签发的 token，在账号被锁定后再次使用
- **THEN** 返回 423 与 `code=42300`，MUST NOT 因 token 未过期而放行

#### Scenario: 四种非法 token 同形

- **WHEN** 分别用算法头为 `none`、签名错误、已过期与格式错误的 token 访问受保护端点
- **THEN** 四次响应逐字节一致，均为 HTTP 401 与 `code=40100`

#### Scenario: 改密后旧 token 失效

- **WHEN** 账号完成密码变更后，使用变更前签发的 token 访问受保护端点
- **THEN** 返回 HTTP 401 与 `code=40100`，与「凭证无效」逐字节一致

### Requirement: 续期与 refresh 轮换

携带有效 `refresh_token` 调用 `POST /api/auth/refresh` SHALL 返回 HTTP 200 与 `code=0`，并同时下发新的 `auth_token` 与新的 `refresh_token`。旧 refresh MUST 立即作废并记录其被替换的指向；新旧两枚 MUST 属于同一轮换链。`locked` 与 `email_unverified` 账号 SHALL 照常获得新 token，MUST NOT 返回 423 或 403。响应体 MUST NOT 出现任何 token 原文。

#### Scenario: 续期换新

- **WHEN** 携带有效 refresh 调用续期端点
- **THEN** 返回 HTTP 200 与 `code=0`，响应头含两枚新的 `Set-Cookie`，响应体不含 token 原文

#### Scenario: 旧 refresh 立即失效

- **WHEN** 用刚被轮换掉的 refresh 再次调用续期端点
- **THEN** 返回 HTTP 401 与 `code=40100`

#### Scenario: 锁定与未验证账号照常续期

- **WHEN** 账号状态为 `locked` 或 `email_unverified` 时调用续期端点
- **THEN** 返回 HTTP 200 与 `code=0`，MUST NOT 返回 423 或 403

### Requirement: 续期失败的统一响应与重放检测

refresh 缺失、格式错误、已过期、已被轮换作废、所属账号已注销五种情况 SHALL 返回逐字节一致的 HTTP 401 与 `code=40100`，并在同一响应中清除两枚 cookie。提交一枚已被轮换作废的 refresh SHALL 撤销其所属轮换链上的全部 refresh，包括当前有效的那枚。续期端点 MUST NOT 返回 423 或 403。

#### Scenario: 五种失败同形

- **WHEN** 分别以缺失、格式错误、已过期、已作废的 refresh 与已注销账号的 refresh 调用续期端点
- **THEN** 五次响应的状态码、`code` 与 `message` 逐字节一致

#### Scenario: 失败清除两枚 cookie

- **WHEN** 任一种续期失败发生
- **THEN** 响应携带两枚清除型 `Set-Cookie`，分别针对 `auth_token` 与 `refresh_token`

#### Scenario: 重放撤销整链

- **WHEN** 提交一枚已被轮换掉的 refresh，且该链上另存在一枚当前有效的 refresh
- **THEN** 该链上全部 refresh 被撤销，随后用那枚原本有效的 refresh 续期返回 401

### Requirement: 敏感信息与签名密钥边界

任一响应、错误文案与日志行 MUST NOT 含密码原文、验证码原文、密码哈希、盐或 token 原文，也 MUST NOT 含可反推上述内容的部分片段。凭证与 token MUST NOT 出现在 URL 或 query string。JWT 签名密钥 SHALL 从环境变量读取；密钥缺失或长度不足时应用 MUST 启动失败，且密钥 MUST NOT 出现在仓库、配置样例、日志与错误响应中。

#### Scenario: 错误响应无敏感内容

- **WHEN** 触发任一失败响应并检查响应体
- **THEN** 不含密码原文、密码哈希、盐或 token 原文

#### Scenario: 日志不含凭证

- **WHEN** 检查一次登录成功与一次续期成功产生的日志行
- **THEN** 不含密码原文、任何 token 原文或 cookie 原文

#### Scenario: 密钥缺失即启动失败

- **WHEN** 以缺失或长度不足的签名密钥启动应用
- **THEN** 应用启动失败，且错误输出中不含密钥内容

### Requirement: 登出端点清除两枚 cookie 并撤销 refresh

`POST /api/auth/logout` SHALL 在任意凭证状态下返回 HTTP 200、`code=0` 与 `data=null`，并下发两枚清除型 `Set-Cookie`（`auth_token` 与 `refresh_token`）。请求携带有效 `refresh_token` 时 SHALL 撤销其所属轮换链上的全部 refresh。该端点 MUST NOT 因账号处于 `locked`、`email_unverified` 或 `deleted` 而拒绝。

#### Scenario: 携带 refresh 登出

- **WHEN** 携带有效 `refresh_token` 调用登出端点
- **THEN** 返回 200，并下发两枚清除型 `Set-Cookie`
- **AND** 随后用该 `refresh_token` 续期返回 401

#### Scenario: 无凭证登出

- **WHEN** 未携带任何 cookie 调用登出端点
- **THEN** 返回 200 与两枚清除型 `Set-Cookie`，不出现 4xx

#### Scenario: 锁定账号登出

- **WHEN** 账号处于 `locked` 状态时调用登出端点
- **THEN** 返回 200，MUST NOT 返回 423

#### Scenario: 方法错误

- **WHEN** 以 GET 或 PUT 请求登出端点
- **THEN** 返回 HTTP 405 与 `code=40500`，响应中不含 `Set-Cookie`
