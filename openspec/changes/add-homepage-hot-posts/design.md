# Design

## Context

- 后端已有 `HomeController` + 统一响应体 `ApiResponse` + `ErrorCode`（`INVALID_PARAM=40000`），运营卡片单元确立了「静态 JSON 数据集 → 启动时加载 → 请求期过滤/裁剪 → DTO 只下发必要字段」的模板（见 `config/OpsCardCatalog`）。
- `GlobalExceptionHandler` 已覆盖请求体 `@Valid` 校验（`MethodArgumentNotValidException`）、MVC 标准异常与兜底异常，但未覆盖方法参数校验抛出的 `ConstraintViolationException`（当前会落到兜底变成 500）。
- 前端首页 `page.tsx` 目前是无参同步组件；`HomeShell` 已有 `hotPosts` 插槽（缺省渲染骨架）；`lib/api.ts` 的 `request` 只接受 path，不支持 query 参数。
- Next.js 16 App Router 中 `searchParams` 是 Promise，页面需为 async 才能读取；运营卡片 `ops-cards.tsx` 已示范「server component 取数 + 纯展示视图 + 失败返回静默/空态」的结构。
- ESLint `react-hooks/error-boundaries` 禁止在 try/catch 内构造 JSX（运营卡片单元已因此调整结构），本单元沿用。

## Goals / Non-Goals

**Goals:**

- 用最小改动把「带查询参数的内容端点」模式立起来：参数命名、默认值、取值范围、校验错误语义一次定清，供热门景点单元复用。
- 首页热门帖子区块完整可用：默认 TOP5、带参过滤、空态与失败降级，且不影响运营卡片与其余区块。
- 时间窗口行为可确定性测试（不依赖真实当前时间）。

**Non-Goals:**

- 不实现筛选器 UI、不实现 URL 非法值清洗（属 `homepage-city-topic-filter`）。
- 不引入数据库、缓存、分页或热度算法；不改变 `api-convention` 等既有规格。
- 不做帖子详情页、抓取管道与来源平台接入。

## Decisions

### D1 数据源：静态 JSON + ISO 时间戳 + 可注入 Clock

数据集 `backend/src/main/resources/hot-posts.json` 存放 `publishedAt`（ISO-8601 Instant）、`city`、`topic`、`heatScore` 等字段；`HotPostCatalog` 注入 `java.time.Clock`（默认 `Clock.systemUTC()`），启动时加载，请求时用 `clock.instant().minus(days, DAYS)` 计算窗口下界。

- 否决「数据集存 `publishedDaysAgo` 相对天数」：与将来真实抓取数据的字段契约不一致，迁移时整层要改；且「过期排除」失去真实语义。
- 否决「直接入库」：超出本单元范围，且数据库单元尚未落地。
- 用 Clock 注入而非直接 `Instant.now()`：测试可固定时间，避免「8 天前」用例随真实日期漂移。

### D2 参数校验：Bean Validation 方法级校验 + 统一异常映射

在 `HomeController` 上加 `@Validated`，方法参数用 `@RequestParam(defaultValue=...)` + `@Min/@Max` + `@Pattern`（city/topic 为 `^[a-z0-9]+(-[a-z0-9]+)*$`），并在 `GlobalExceptionHandler` 增加 `ConstraintViolationException` 处理器，映射为 HTTP 400 + `code=40000` + 具体参数消息。非数字参数（如 `limit=abc`）由 MVC 类型转换异常走既有 `handleExceptionInternal` → 400/40000，无需额外处理。

- 否决「controller 里手写 if 判断」：校验规则会散落，错误消息手写容易与 `ErrorCode` 口径分叉，且每个参数都要重复。
- 否决「用 `@ModelAttribute` 请求对象 + `@Valid`」：为本单元引入额外参数类与字段级错误结构，收益不足。

### D3 排序：热度降序 + 确定性次级顺序

`heatScore` 降序 → `publishedAt` 降序 → `id` 升序。规格只要求热度降序，但同一数据集重复请求必须稳定，次级顺序避免测试与演示时顺序抖动。

### D4 启动时一次加载，请求期过滤

数据集在构造时解析为不可变列表（解析失败抛 `IllegalStateException` fail-fast，文件缺失视为空数据集），每次请求只做内存过滤、排序、`limit`。数据量小、无 I/O，无需缓存层。

### D5 字段边界：配置记录与下发 DTO 分离

`HotPostConfig`（含 `publishedAt`/`city`/`topic`）仅内部使用；`PostSummaryDTO` 只含 `id`/`title`/`source`/`heatScore`/`url`。加载时校验 `source` 属于 `reddit|youtube`，非法值让启动失败，避免把脏数据下发到前端。

### D6 前端取数：async 页面 + 参数透传

`app/page.tsx` 改为 async，`const params = await searchParams`，取 `city`/`topic` 的字符串值（数组取第一个、trim 后为空则丢弃），传给 `hot-posts.tsx`。`lib/api.ts` 的 `getHotPosts({ city?, topic? })` 用 `URLSearchParams` 仅在值非空时拼参，`days`/`limit` 交给后端默认值。运营卡片 `getOpsCards()` 保持无参，从结构上保证不联动。

- 否决「客户端组件自行 fetch」：与运营卡片一致走 server component，首页首屏无额外请求瀑布；也避免引入客户端状态。
- 否决「本单元顺手做 URL 非法值清洗」：`CITIES`/`TOPICS` 常量属筛选单元，提前引入会让两个单元的边界纠缠；非法值透传会得到后端 400，前端按空态降级，行为仍可控。

### D7 空态语义：可见文案，而非静默

与运营卡片不同，热门帖子返回空数组或请求失败时渲染「暂无热门帖子」空态（`HotPostsView` 统一出口），因为内容单元需要给用户可见反馈；页面不白屏、不进入错误页。遵循 lint 规则，`try` 只包围 `await`，JSX 在 try 外构造。

### D8 测试策略

- 后端单元：`HotPostCatalogTest` 用固定 `Clock` + `ByteArrayResource` 注入数据集，覆盖窗口过滤、排序/次级顺序、limit、city/topic 过滤、空数据集、非法 source fail-fast。
- 后端接口：`HomeControllerTest` 增加 `@TestConfiguration` 提供固定 `Clock`，并用 `@TestPropertySource` 指向测试数据集 `hot-posts-test.json`，覆盖默认查询、字段边界（`data[0].*` 数量、内部字段不存在）、越界 400/40000、城市过滤、空结果 `[]`。
- 前端：`api.test.ts` 断言带参/无参 URL；`hot-posts-view.test.tsx` 断言行内容、外链属性、空态、无横向溢出类；`hot-posts.test.tsx` mock `@/lib/api` 断言成功、空、失败三种路径。

## Risks / Trade-offs

- [静态数据集日期会随真实时间老化] → 一段时间后默认窗口内无数据，首页展示空态。缓解：数据集在 `design`/数据文件注释中标注「演示数据，演示前需刷新日期」；目检时若已过期先更新日期。根治依赖后续 DB 化单元。
- [方法级校验依赖新增异常处理器] → 忘记注册时 `days=0` 会变成 500。缓解：`HomeControllerTest` 直接断言 400/40000，作为回归护栏。
- [Next 16 `searchParams` 为 Promise] → 忘记 `await` 会得到 `[object Promise]`。缓解：页面类型标注为 `Promise<...>`，由 typecheck 拦截。
- [未清洗的非法筛选值会触发后端 400] → 该区块降级为空态，用户看不到数据。可接受：筛选单元会做清洗；本单元保证降级不扩散。
- [城市/主题为自由字符串匹配] → 数据集大小写或拼写不一致会导致过滤为空。缓解：规格约束 kebab-case，数据集按同一规范维护，过滤做小写归一。

## Migration Plan

- 部署：新增后端端点与静态数据集、前端区块装配，无需数据迁移；旧版本首页的 hot-posts 插槽仍是骨架，兼容。
- 回滚：`page.tsx` 去掉 `hotPosts` 装配即回到骨架；后端删端点不影响其他接口。无破坏性变更。

## Compatibility

- `/api/health`、`/api/home/ops-cards` 行为不变；运营卡片请求仍不带筛选参数。
- `HomeShell` 插槽契约不变，仅 `hotPosts` 插槽从骨架变为真实内容。
- 数据集缺失时端点返回空数组（与运营卡片一致），不抛 500。
