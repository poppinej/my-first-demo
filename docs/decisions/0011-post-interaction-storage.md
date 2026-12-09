# ADR-0011：帖子互动的存储形态、快照口径与计数来源

- 状态：已采纳（accepted）
- 日期：2026-12-09
- 决策者：项目维护者 + AI 编码代理

## 背景

帖子详情页要加三类互动：点赞/点踩（一人一票）、收藏（一人一收）、两层评论。三者同时撞上既有约定：

- `database-convention` 规定软删除（业务读取过滤 `deleted_at IS NULL`），以及公共五列、不建物理外键。
- `api-convention` 规定统一响应信封与「64 位标识序列化为字符串」。
- 前端详情页要在一次渲染里拿到「三个计数 + 我的投票与收藏状态」，并且点击后立即反映新状态。

这三条决策在 `add-post-interactions` 的规划阶段确定（design D1 / D2 / D11），实施后固化为本 ADR。

## 决策

### D1 可撤销关系：投票与收藏取消即物理删行，评论软删除

- `post_votes` / `post_collects`：关系取消即 `DELETE` 行；`UNIQUE (post_id, user_id)` 表达「一人一条」。
- `post_comments`：软删除，删除后行仍在，以便子回复有锚点、列表能显示「该评论已删除」占位。
- 两张关系表仍保留五列公共字段（`id` / `created_at` / `updated_at` / `deleted_at` / `version`），`deleted_at` 恒为 `NULL`，读取时的 `deleted_at IS NULL` 恒真，不与既有软删除要求冲突。
- 唯一键**不能**包含 `deleted_at`：`NULL` 参与比较会让唯一约束对「已删除行 + 新行」失效，重复数据将无法被数据库拒绝。

### D2 互动快照独立成端点，写端点回传同形状快照

- `GET /api/posts/{id}/interactions` 返回 `{upCount, downCount, collectCount, userVote, userCollected}`。
- `POST /vote`、`POST /collect` 成功时返回**同一形状**的完整快照，而不是只回被改动的那一个字段。
- 客户端因此只需维护一份状态；「投票后收藏状态不变」「收藏后票数不变」变成可断言的一致性，而不是前端补状态。

### D11 计数实时聚合，不加冗余列

- `upCount` / `downCount` / `collectCount` 全部来自 `COUNT(*)`（走 `post_id` 索引或唯一键前缀）。
- `posts` 表结构不变，互动**不**推进 `posts.updated_at`。

## 备选方案与取舍

| 方案 | 优点 | 代价 | 为什么未采纳 |
| --- | --- | --- | --- |
| 投票/收藏也用软删除 | 与评论统一，一套规则 | 唯一键必须含 `deleted_at`，而 `NULL` 让其失效；替代方案是「有效行部分唯一索引」，MySQL 不支持 | 物理删行让 `UNIQUE (post_id, user_id)` 天然成立，而「谁曾点过赞」没有回看价值 |
| 互动字段并入帖子详情响应 | 少一个端点 | 详情页被互动状态污染；详情缓存失效条件变复杂 | 详情是帖子内容，互动是独立关注点 |
| 写端点只返回被修改的字段 | 响应更小 | 客户端要自己合并状态，最容易出现「投票后收藏状态被清空」 | 同形状快照让状态只有一个来源 |
| `posts` 加 `up_count` / `down_count` / `collect_count` | 读取一次到位 | 需要事务补偿与对账；写帖子行会推进 `updated_at`，污染「内容更新时间」语义 | 带索引的计数查询在当前规模足够，`updated_at` 语义不能再被破坏 |
| 计数放 Redis 计数器 | 高并发下更快 | 引入外部依赖与一致性窗口 | 当前规模不需要 |

## 后果

**正面**

- 一人一票/一收由数据库唯一键保证，并发重复提交只需按「已存在」处理，不需要分布式锁或应用层去重。
- 前端只有一个状态源：详情、投票、收藏三处响应同构，集成测试可直接比较 JSON 节点。
- 计数没有第二份真源，不存在「计数与明细不一致」的补偿逻辑。

**负面 / 需要承担的代价**

- 每次详情页要跑多个聚合查询（赞、踩、收、我的状态各一次），数据量上来后需要重新评估。
- 评论回复全量内联，单条爆款评论会放大响应体（阈值见 design D6：单条超 200 条回复时改折叠分页）。
- 帖子删除后互动行成为孤儿（不级联清理）；恢复帖子后互动会回来，这是有意为之。
- 规则层要为「可撤销关系表」保留一个门类，读者必须先判断表属于哪一类再决定删除语义。

**触发重新评估的条件**

- 单表互动数据到万级且详情页 P95 明显受聚合查询拖累 → 评估冗余列或缓存，届时要同时解决 `posts.updated_at` 污染。
- 出现「热门帖子」排序需求 → 计数需要参与排序，`COUNT(*)` 不再够用。
- 单条顶层评论回复超过 200 条 → 按 design D6 改折叠分页（不动表结构）。

## 关联

- 规格：`openspec/specs/post-votes/spec.md`、`openspec/specs/post-collects/spec.md`、`openspec/specs/post-comments/spec.md`、`openspec/specs/database-convention/spec.md`（可撤销关系表）
- 契约：`docs/api/openapi.json`（`/interactions`、`/vote`、`/collect`、`/comments`）
- 前序决策：ADR-0004（数据库规范）、ADR-0008（契约只描述形状）
- 变更：`openspec/changes/add-post-interactions/`（design D1 / D2 / D6 / D11）
- 实现：`backend/src/main/java/com/learn/app/` 下 `entity` / `repository` / `service` / `controller` 的互动相关类
- 规则：`.qoder/rules/database-conventions.md`、`.qoder/rules/api-conventions.md`
