# Proposal

## Why

站内攻略长文（Posts）的三个前端单元（列表页、详情页、创建/编辑编辑器）全部依赖同一套后端端点，而这套端点目前只存在于 `docs/specs/posts/api.md` 这份自由格式文档里，后端一行实现都没有。前端若先开工，只能继续对着 mock 写，等后端落地时四处对齐形状，返工不可避免。

现在做的另一个理由：这一版是 MySQL 迁移的**行为基线**。用户已确认本单元完成后立刻进入数据层迁移；先有一份与存储无关、可逐条断言的验收基线，迁移时才能用同一套用例证明 SQL 实现的行为没有漂移。

推迟的代价：前端三个单元无法开工只能空转；MySQL 迁移没有可对照的既有行为，只能一边建表一边猜语义。

## What Changes

**端点（5 个）**

- `POST /api/posts` 创建；作者取自凭证 `sub`；`status` 缺省 `draft`，可创建即发布
- `PATCH /api/posts/{id}` 编辑；仅作者；支持部分更新与 `draft` / `published` 双向切换
- `DELETE /api/posts/{id}` 删除；仅作者；软删除，删除后对所有人视同不存在
- `GET /api/posts` 公开列表；仅已发布；`tag` 全等过滤 + `page` / `size` 偏移分页
- `GET /api/posts/{id}` 详情；已发布公开可见，草稿仅作者可见（他人视同不存在）

**新增代码（`backend/` 子仓库，按 ADR-0009 分层归位）**

- `entity/BaseEntity.java`：承载 `id` / `createdAt` / `updatedAt` / `deletedAt` / `version` 五列公共字段。**本单元不加 JPA 注解**，MySQL 迁移时只加注解、不改字段
- `entity/PostEntity.java`：`extends BaseEntity`，业务字段 `authorId` / `title` / `content` / `coverImage` / `tags` / `status` / `publishedAt`
- `entity/PostStatus.java`：`DRAFT` / `PUBLISHED`
- `repository/PostStore.java`：持久化接口，签名按「未来可翻译成 SQL」设计
- `repository/InMemoryPostStore.java`：本单元实现；进程重启即清空
- `service/PostService.java`：可见性判定、作者校验、状态迁移、分页与标签处理
- `controller/PostController.java`：只做绑定 + `@Valid` + 委派
- `dto/` 五个 `record`：`PostCreateRequest` / `PostUpdateRequest` / `PostDetailResponse` / `PostListItemResponse` / `PostPageResponse`

**契约与错误码**

- `common/ErrorCode` 新增 `POST_FORBIDDEN(40301, "无权操作该帖子", FORBIDDEN)`；`GlobalExceptionHandlerTest` 补对应用例
- 重新生成 `docs/api/openapi.json` 与 `frontend/lib/api-schema.d.ts`（列表 `data` 是本项目第一处对象形 `data`）

**文档**

- `docs/specs/posts/api.md` 归档时删除，内容已迁入 `openspec/specs/posts-api/spec.md`，避免两处真源漂移

## Capabilities

### New Capabilities

- `posts-api`: 站内攻略长文的创建、编辑、软删除、公开列表与详情读取，含字段约束、草稿可见性规则、分页与标签过滤、以及写端点的认证判定链

### Modified Capabilities

（无。新增的 `40301` 落在 `api-convention` 已规定的 `403` 段位内，不改变该能力的需求；新增端点由 `api-contract` 的既有机制覆盖，也不改变其需求。）

## Impact

**代码**

- `backend/`：新增约 20 个主代码与测试文件；`pom.xml` **不变**（不引入 JPA、Flyway、数据源）
- `frontend/`：仅 `lib/api-schema.d.ts` 由契约重新生成，本单元不改任何前端组件

**接口**

- 新增 5 个 `/api/posts` 端点，成功响应沿用 `{code, message, data}`；`PostPage` 是首个对象形 `data`

**数据**

- 无数据库、无迁移、无新依赖。数据存于进程内存，重启即清空 —— 这是已知限制，不是缺陷

## Out of Scope

- **MySQL / JPA / Flyway / 数据源配置**：另立 `add-data-layer-foundation` + `add-posts-persistence`
- **Bearer token 认证**：沿用 httpOnly cookie `auth_token`（ADR-0005 / ADR-0006）；Bearer 需连同 refresh 一起改造，属 `auth-api` 议题
- **`BaseResponse` 基类**：统一信封由既有 `ApiResponse` 承担
- **`PUT` 全量替换**：与「省略即保持原值」的验收要求互斥，本单元用 `PATCH`
- **前端列表页 / 详情页 / 编辑器 / Markdown 渲染与清洗**：另立单元
- **图片上传与存储桶**：`coverImage` 只接受绝对 `http(s)` URL
- **评论、点赞、收藏、浏览量、热度排序**
- **全文搜索**：`tag` 只做全等匹配
- **作者资料**（邮箱 / 昵称 / 头像）：只返回 `authorId`
- **回收站与恢复**：软删除后不可恢复
- **乐观锁与冲突提示**：不返回 `version`，并发写为 last-writer-wins
- **游标分页 / 无限流**
- **复用 `homepage-hot-posts` 的数据集与 `PostSummaryDTO`**：两者是不同实体，形状互不相通
