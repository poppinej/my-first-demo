# Tasks

## 1. 前置确认

- [ ] 1.1 确认 `add-user-profile` 已归档：`backend/.../common/DisplayName.java`、`frontend/components/user/avatar.tsx`、三分支会话读取均存在；验证：三个文件存在且 `git -C backend log --oneline -3` 含对应提交
  - 未达成：`add-user-profile` 在本工作区与三个远端仓库均不存在（无 `DisplayName.java`、无 `users.avatar_url`）。按用户决定「先做能做的、做不了的记录」，本轮先交付不依赖它的部分，豁免与延后见文末「阻塞与延后」。—— 2026-12-14

## 2. 通知数据层（后端）

- [x] 2.1 新增 `backend/src/main/resources/db/migration/V7__create_notifications.sql`：七列 + 三个索引（`recipient_id, created_at` / `recipient_id, read_at` / `post_id, actor_id, type`）+ `CHECK` 四类型；验证：`mvn -f backend/pom.xml -q test -Dtest=JpaPostStoreTest` 启动上下文时 Flyway 应用 V7 且 `ddl-auto=validate` 通过（⚠ 本机无 DB 凭据，Flyway 验证待补）
- [x] 2.2 新增 `backend/src/main/java/com/learn/app/entity/NotificationType.java`（四枚举）与 `NotificationTypeConverter.java`（`VARCHAR` 存可读值，仿 `VoteTypeConverter`）；验证：`mvn -f backend/pom.xml -q compile` 通过
- [x] 2.3 新增 `backend/src/main/java/com/learn/app/entity/NotificationEntity.java`（`extends BaseEntity`，`postTitle` 快照列，`commentId` 可空）、`repository/NotificationJpaRepository.java`、`repository/NotificationStore.java` 接口；验证：`mvn -f backend/pom.xml -q compile` 通过
- [x] 2.4 先写 `backend/src/test/java/com/learn/app/repository/JpaNotificationStoreTest.java`：插入未读、按接收人倒序分页、`countUnread`、单条标读（已读不改时间）、全部标读返回受影响行数、按来源撤销物理删行；验证：测试先 RED（编译期「找不到符号」）
- [x] 2.5 新增 `backend/src/main/java/com/learn/app/repository/JpaNotificationStore.java` 实现 2.4 的接口；验证：`test-compile` 通过（⚠ DB 用例待凭据）

## 3. 事件源（后端）

- [x] 3.1 先写 `backend/src/test/java/com/learn/app/service/NotificationServiceTest.java`：`record` 在接收人等于操作者时不插入、正常时插入未读、`revoke` 删除对应行、写入异常被调用方捕获后不外抛；验证：测试先 RED
- [x] 3.2 新增 `backend/src/main/java/com/learn/app/service/NotificationService.java`（`record` / `revoke`，`@Transactional(propagation = REQUIRES_NEW)`）；验证：3.1 转绿（6/6 通过）
- [x] 3.3 先改 `backend/src/test/java/com/learn/app/controller/PostInteractionControllerTest.java`：点赞产生 `post_vote` 通知、取消点赞后该通知消失、给自己点赞不产生通知；验证：该测试先 RED
  - 实施偏差：断言落在 `service/VoteServiceTest.java`（离线可跑，新增 4 条），控制器级用例待 DB 凭据与 profile 合并后补；RED 证据为「构造器不匹配」编译失败
- [x] 3.4 修改 `backend/src/main/java/com/learn/app/service/VoteService.java`：首次插入成功后调用 `record`，取消时调用 `revoke`，两者用 try/catch 包住只记 WARN；验证：3.3 转绿（11/11 通过；顺带修掉 `changeType` 就地改写导致撤销用错票型的缺陷）
- [x] 3.5 先改同一测试：收藏产生 `post_collect` 通知、取消收藏后通知消失、自收藏不产生通知；验证：该测试先 RED
  - 实施偏差：同 3.3，断言落在 `service/CollectServiceTest.java`（新增 3 条）
- [x] 3.6 修改 `backend/src/main/java/com/learn/app/service/CollectService.java` 按 3.4 的方式接入；验证：3.5 转绿（15/15 通过）
- [x] 3.7 先改 `backend/src/test/java/com/learn/app/controller/CommentControllerTest.java`：顶层评论给帖子作者产生 `post_comment`、回复给父评论作者产生 `comment_reply` 且带 `commentId`、自评不产生通知；验证：该测试先 RED
  - 实施偏差：同 3.3，断言落在 `service/CommentServiceTest.java`（新增 4 条，含「删除评论不撤销通知」）
- [x] 3.8 修改 `backend/src/main/java/com/learn/app/service/CommentService.java` 在 `create` 落库后按 `parentId` 分流写入，并复用已加载的帖子标题；验证：3.7 转绿（19/19 通过）

## 4. 通知接口（后端）

- [x] 4.1 先写 `backend/src/test/java/com/learn/app/controller/NotificationControllerTest.java`：列表 11 键、倒序、`size=51` 与 `page=0` 返回 400、未登录 401、锁定 423；验证：`mvn -f backend/pom.xml -q test -Dtest=NotificationControllerTest` 先 RED
  - 本机只能做到「编译通过 + 运行时报 `缺少环境变量 DB_USERNAME`」；断言级 RED→GREEN 待凭据
- [x] 4.2 新增 `dto/NotificationResponse.java`、`dto/NotificationPageResponse.java`、`controller/NotificationController.java`（列表读取委派 service），`NotificationService` 增加列表方法并复用 `DisplayName` 组装 `actorName`；验证：服务层用例转绿（`NotificationServiceTest` 14/14）
  - 实施偏差：`common/DisplayName.java` 尚不存在，`actorName` 暂用 `NotificationService.displayName`（昵称优先，回退「用户 + 后 6 位」）；`actorAvatar` 恒 `null`（无 `users.avatar_url`，规格允许 null）；新增 `repository/ActorProfileStore` + `JpaActorProfileStore` 批量读昵称，display 合并后这两处改为委派 `DisplayName`
- [x] 4.3 先补 `NotificationControllerTest`：`unread-count` 有未读返回 3、全部已读返回 0、未登录 401；验证：这三条先 RED（同 4.1，待凭据）
- [x] 4.4 新增 `dto/UnreadCountResponse.java` 并在 controller 暴露 `GET /api/notifications/unread-count`；验证：服务层用例转绿
- [x] 4.5 先补 `NotificationControllerTest`：单条已读返回新计数、重复调用 200 且 `readAt` 不变、他人通知 404、不存在 404；验证：这四条先 RED（同 4.1，待凭据）
- [x] 4.6 实现 `PATCH /api/notifications/{id}/read`（按 `(id, recipientId)` 查，已读不改写）；验证：服务层用例转绿（首次标读减一 / 重复标读不改时间 / 他人与不存在同形 404）
- [x] 4.7 先补 `NotificationControllerTest`：全部已读返回 `updatedCount=3`、重复调用返回 0、未登录 401；验证：这三条先 RED（同 4.1，待凭据）
- [x] 4.8 实现 `POST /api/notifications/read-all`（单条 `UPDATE` 返回受影响行数）；验证：服务层用例转绿（`markAllReadReturnsUpdatedCount`）
- [ ] 4.9 运行 `node .harness/scripts/sync-api-contract.mjs` 重写 `docs/api/openapi.json`；验证：`mvn -f backend/pom.xml -q test -Dtest=ApiContractSnapshotTest` 绿   
  - 阻塞：两个命令都要启动 Spring 上下文（需 MySQL 与 `DB_USERNAME` / `DB_PASSWORD`），本机不具备；四个新端点的契约快照与前端派生类型仍需在凭据就绪后重生

## 5. 前端取数与同源转发

- [ ] 5.1 先写 `frontend/lib/notifications.test.ts`：列表读取成功/502 分支、未读计数读取、标读与全部标读的请求方法与路径；验证：`npm --prefix frontend run test:unit -- lib/notifications` 先 RED
- [ ] 5.2 新增 `frontend/lib/notifications.ts`（服务端读 + 浏览器侧 `markRead` / `markAllRead`，复用 `sessionFetch`）；验证：5.1 转绿
- [ ] 5.3 先写 `frontend/app/api/notifications/[id]/read/route.test.ts` 与 `frontend/app/api/notifications/read-all/route.test.ts`：转发了 cookie、上游 502 时返回 `{code:50200}`；验证：两个测试先 RED
- [ ] 5.4 新增两个同源转发 `route.ts`（`forwardBackendRequest`，分别对应 `PATCH` 与 `POST`）；验证：5.3 转绿
- [ ] 5.5 运行 `npm --prefix frontend run api:types` 重新生成 `frontend/lib/api-schema.d.ts`；验证：`node .harness/scripts/check-api-types.mjs` 通过

## 6. 通知页（前端）

- [ ] 6.1 先写 `frontend/components/notifications/notification-item.test.tsx`：四种类型文案可区分、显示操作者名与目标标题、未读有 `sr-only` 文本、无头像走首字符占位；验证：该测试先 RED
- [ ] 6.2 新增 `frontend/components/notifications/notification-item.tsx`（复用 `components/user/avatar` 与 `formatDateTime`）；验证：6.1 转绿
- [ ] 6.3 先写 `frontend/components/notifications/notification-list.test.tsx`：点击条目调用标读、标读失败仍渲染链接、全部已读成功后条目转已读、提交中按钮禁用、失败显示可读错误；验证：该测试先 RED
- [ ] 6.4 新增 `frontend/components/notifications/notification-list.tsx`（client 叶子，`ul` / `li` 语义）；验证：6.3 转绿
- [ ] 6.5 先写 `frontend/app/notifications/page.test.tsx`：无凭证不请求后端并重定向 `/login?next=%2Fnotifications`、401 重定向、502 渲染「通知暂时打不开」与重试、`total=0` 渲染空态且无「全部标为已读」；验证：`npm --prefix frontend run test:unit -- app/notifications` 先 RED
- [ ] 6.6 新增 `frontend/app/notifications/page.tsx`（async server component，门禁三分支，复用 `AccountBar`）与 `frontend/app/notifications/actions.ts`；验证：6.5 转绿
- [ ] 6.7 新增 `frontend/app/notifications/loading.tsx`（列表骨架 + `aria-busy`）；验证：导航到 `/notifications` 时先见骨架，无布局跳动
- [ ] 6.8 在 1400 与 390 两个视口走查有通知、空态、错误态并截图存档；验证：截图文件与 `npm --prefix frontend run lint`、`run format:check`

## 7. 账户区徽标（前端）

- [ ] 7.1 先改 `frontend/components/auth/account-bar.test.tsx`：未读 3 时出现徽标与可访问名称「3 条未读通知」、未读 0 时无徽标且不渲染 `0`、未读计数失败时其余元素仍渲染、未登录不显示通知入口；验证：该测试先 RED
- [ ] 7.2 修改 `frontend/components/auth/account-bar.tsx`：已登录分支并行读取未读计数（失败按 0），新增指向 `/notifications` 的入口与徽标；验证：7.1 转绿，且 `frontend/app/page.test.tsx` 全绿

## 8. 详情页评论锚点（前端）

- [x] 8.1 先写 `frontend/components/posts/comment-section.test.tsx` 锚点用例：地址带 `#comment-<id>` 时对该节点调用 `scrollIntoView`、锚点不存在时不抛错；验证：该测试先 RED
- [x] 8.2 修改 `frontend/components/posts/comment-item.tsx` 给条目加 `id={'comment-' + comment.id}`，`comment-section.tsx` 挂载后按 hash 滚动并加临时高亮；验证：8.1 转绿，`comment-item.test.tsx` 仍绿

## 9. 集成验证

- [ ] 9.1 运行 `mvn -f backend/pom.xml -q spotless:check`、`npm --prefix frontend run typecheck`、`run lint`、`run test:unit`、`run format:check`；验证：全部退出码为 0
- [ ] 9.2 运行 `mvn -f backend/pom.xml test` 与 `node .harness/gates/check.mjs`；验证：完整后端测试与门禁退出码为 0
- [ ] 9.3 走查一次端到端：A 点赞 / 评论 / 回复 / 收藏 B 的帖子，B 在 `/notifications` 看到四条通知、账户区徽标为 4、全部已读后徽标消失、点击回复通知定位到评论；验证：人工走查记录与截图

## 阻塞与延后（2026-12-14 本轮）

本轮环境不具备以下条件，相关验证与任务按用户决定「先做能做的、做不了的记录，先合并主分支，等三个工作区合并后再补」延后：

1. **数据库凭据缺失**：进程、用户、机器三级环境变量都没有 `DB_USERNAME` / `DB_PASSWORD`；所有 `@SpringBootTest`（含既有 `JpaPostStoreTest`）均在启动时报 `IllegalStateException: 缺少环境变量 DB_USERNAME`。影响：
   - 2.1 的 Flyway 应用与 `ddl-auto=validate` 未实测；`JpaNotificationStoreTest`（9 条）与 `NotificationControllerTest`（9 条）只做到编译通过；
   - 4.9 契约快照 `docs/api/openapi.json` 与前端 `lib/api-schema.d.ts` 未重生（需启动应用）；
   - 9.2 的 `mvn -f backend/pom.xml test` 无法全绿。
2. **`add-user-profile` 未合并**：`common/DisplayName.java`、`users.avatar_url`、`frontend/components/user/avatar.tsx`、`frontend/lib/profile.ts` 均不存在（三个远端仓库也无）。本轮用两个可控代偿，不新建专属另一 change 的文件：
   - `actorName`：`NotificationService.displayName` 实现「昵称优先，回退用户 + 后 6 位」；昵称从新增的 `ActorProfileStore` / `JpaActorProfileStore` 批量读；profile 合并后改为委派 `common/DisplayName`。
   - `actorAvatar`：恒为 `null`（规格允许地址或 `null`，不允许空串）；`users.avatar_url` 就绪后从 `ActorProfileStore` 补上。
3. **事件源测试层级偏差**：3.3 / 3.5 / 3.7 原计划改控制器测试，实际断言落在三个 service 测试类（可离线运行，已 RED→GREEN）；待凭据就绪后在 `PostInteractionControllerTest` / `CommentControllerTest` 补控制器级用例。
4. **前端任务 5.x–8.x 不在本轮角色范围**：后端角色不修改 `frontend/` 子仓库；前端需消费的新端点与响应形状已在 `docs/api` 的 spec 里定义。

## Workflow follow-up

- 归档时修订 `openspec/specs/post-collects/spec.md` 的 Purpose 中「"我的收藏"只对本人可见」一句，补充「作者可收到具名收藏通知」。
- 代码改动在 `frontend/` 与 `backend/` 子仓库分别提交并推送 `main`，再回顶层更新指针。
- `openspec validate --all --strict` 与 `openspec archive add-user-notifications`。
