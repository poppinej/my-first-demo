# Tasks

## 1. 前置确认

- [ ] 1.1 确认 `add-user-profile` 与 `add-user-notifications` 已归档：`common/DisplayName.java`、`components/user/avatar.tsx`、`notification-item.tsx`、`AccountBar` 的通知徽标均存在；验证：四个位置存在且 `git -C backend log --oneline -3`、`git -C frontend log --oneline -3` 含对应提交

## 2. 数据层（后端）

- [ ] 2.1 新增 `backend/src/main/resources/db/migration/V8__create_conversations_and_messages.sql`：两张表 + `UNIQUE(user_low_id, user_high_id)` + 四个索引 + `body` 的 `CHECK`（1–1000 字符）；验证：`mvn -f backend/pom.xml -q test -Dtest=JpaPostStoreTest` 启动上下文时 Flyway 应用 V8 且 `ddl-auto=validate` 通过
- [ ] 2.2 新增 `entity/ConversationEntity.java` 与 `entity/MessageEntity.java`（均 `extends BaseEntity`，`lastMessageAt` / `readAt` 可空）；验证：`mvn -f backend/pom.xml -q compile` 通过
- [ ] 2.3 新增 `repository/ConversationJpaRepository.java`、`repository/MessageJpaRepository.java`、`repository/ConversationStore.java`、`repository/MessageStore.java` 接口（含按 `(low, high)` 查、按用户分页、聚合未读、批量未读计数、按会话游标分页）；验证：`mvn -f backend/pom.xml -q compile` 通过
- [ ] 2.4 新增 `repository/MessageCursor.java` 与 `repository/MessageCursorCodec.java`（`Base64URL(millis:id)`，解码失败映射 `40000` 且 `field=before`）；验证：先写 `backend/src/test/java/com/learn/app/repository/MessageCursorCodecTest.java` 的往返与非法输入用例，先 RED，实现后转绿
- [ ] 2.5 先写 `backend/src/test/java/com/learn/app/repository/JpaConversationStoreTest.java`：归一化唯一（同一对用户反向插入撞唯一键）、空会话 `lastMessageAt` 为 `null`、按用户倒序分页只含有消息会话、未读聚合与批量计数；验证：测试先 RED
- [ ] 2.6 新增 `repository/JpaConversationStore.java` 与 `repository/JpaMessageStore.java`；验证：2.5 转绿
- [ ] 2.7 先写 `backend/src/test/java/com/learn/app/repository/JpaMessageStoreTest.java`：插入消息、按 `(createdAt, id)` 倒序游标分页不重不漏、标读只影响对方消息、重复标读不改时间；验证：测试先 RED
- [ ] 2.8 补齐 `JpaMessageStore` 的游标查询与标读更新；验证：2.7 转绿

## 3. 会话与消息接口（后端）

- [ ] 3.1 先写 `backend/src/test/java/com/learn/app/controller/DirectMessageControllerTest.java`：创建/取回幂等、对端不存在 404、对自己 400、`peerId` 非数字 400、未登录 401、锁定 423；验证：`mvn -f backend/pom.xml -q test -Dtest=DirectMessageControllerTest` 先 RED
- [ ] 3.2 新增 `dto/ConversationResponse.java`、`service/DirectMessageService.java` 的创建逻辑、`controller/DirectMessageController.java` 的 `POST /api/messages/conversations`（`ViewerResolver.subject`），归一化与撞唯一键回查；验证：3.1 转绿
- [ ] 3.3 先补测试：会话列表 7 键、倒序、空会话不出现、`size=51` 400、对端注销显示「用户已注销」、对端昵称与派生名两例；验证：这些用例先 RED
- [ ] 3.4 新增 `dto/ConversationPageResponse.java` 与列表方法（批量聚合未读数，复用 `DisplayName`）；验证：3.3 转绿
- [ ] 3.5 先补测试：详情返回会话摘要 + 4 键消息、首屏倒序、`before` 游标翻页不重不漏、非法游标 400、非参与者 404；验证：这些用例先 RED
- [ ] 3.6 新增 `dto/MessageResponse.java`、`dto/MessagePageResponse.java` 与 `GET /api/messages/conversations/{id}`（归属校验 + 标读 + 游标分页）；验证：3.5 转绿
- [ ] 3.7 先补测试：发送成功 4 键、空白 400、1001 码点 400、1000 码点 200、非参与者 404、`text/plain` 415、发送后会话 `lastMessageAt` 前移；验证：这些用例先 RED
- [ ] 3.8 实现 `POST /api/messages/conversations/{id}/messages`（校验 + 插入 + 同事务更新会话摘要两列）；验证：3.7 转绿
- [ ] 3.9 先补测试：全局未读会话数两例（两个会话有未读返回 2、全部已读返回 0）与未登录 401；验证：这三条先 RED
- [ ] 3.10 新增 `dto/UnreadConversationsResponse.java` 与 `GET /api/messages/unread-count`；验证：3.9 转绿
- [ ] 3.11 运行 `node .harness/scripts/sync-api-contract.mjs` 重写 `docs/api/openapi.json`；验证：`mvn -f backend/pom.xml -q test -Dtest=ApiContractSnapshotTest` 绿

## 4. 前端取数与同源转发

- [ ] 4.1 先写 `frontend/lib/messages.test.ts`：会话列表与详情读取的 200/404/502 分支、`before` 参数拼接、创建与发送的请求方法与路径；验证：`npm --prefix frontend run test:unit -- lib/messages` 先 RED
- [ ] 4.2 新增 `frontend/lib/messages.ts`（服务端读 + 浏览器侧 `createConversation` / `sendMessage` / `fetchEarlier`，复用 `sessionFetch`）；验证：4.1 转绿
- [ ] 4.3 先写三个转发路由测试：`app/api/messages/conversations/route.test.ts`、`app/api/messages/conversations/[id]/route.test.ts`、`app/api/messages/conversations/[id]/messages/route.test.ts`（转发 cookie、上游 502 → `{code:50200}`）；验证：三个测试先 RED
- [ ] 4.4 新增三个同源转发 `route.ts`（`forwardBackendRequest`）；验证：4.3 转绿
- [ ] 4.5 运行 `npm --prefix frontend run api:types` 重新生成 `frontend/lib/api-schema.d.ts`；验证：`node .harness/scripts/check-api-types.mjs` 通过

## 5. 私信页面（前端）

- [ ] 5.1 先写 `frontend/components/messages/conversation-list.test.tsx`：对端名与摘要、时间、未读数字徽标与可访问名称、无未读不渲染 `0`、对端注销显示「用户已注销」；验证：该测试先 RED
- [ ] 5.2 新增 `frontend/components/messages/conversation-list.tsx`（复用 `Avatar` 与 `formatDateTime`）；验证：5.1 转绿
- [ ] 5.3 先写 `frontend/components/messages/conversation-view.test.tsx`：首屏最新在底部、双方消息可区分且带 `sr-only` 发送方、纯文本不解析 Markdown、空白本地拦截、提交中禁用、发送成功追加并清空、失败保留正文、加载更早前插不跳动；验证：该测试先 RED
- [ ] 5.4 新增 `frontend/components/messages/conversation-view.tsx`（client 叶子，`whitespace-pre-wrap break-words`，`scrollHeight` 差修正）；验证：5.3 转绿
- [ ] 5.5 先写 `frontend/app/messages/page.test.tsx`：无凭证不请求并重定向 `/login?next=%2Fmessages`、401 重定向、502 错误态与重试、空态文案；验证：`npm --prefix frontend run test:unit -- app/messages` 先 RED
- [ ] 5.6 新增 `frontend/app/messages/page.tsx` 与 `frontend/app/messages/actions.ts`；验证：5.5 转绿
- [ ] 5.7 先写 `frontend/app/messages/[id]/page.test.tsx`：门禁、502 错误态、404 渲染「会话不存在」、200 渲染首屏消息；验证：该测试先 RED
- [ ] 5.8 新增 `frontend/app/messages/[id]/page.tsx` 与 `loading.tsx`；验证：5.7 转绿
- [ ] 5.9 先写 `frontend/app/messages/new/page.test.tsx`：缺 `to` 重定向 `/messages`、有效 `to` 重定向 `/messages/{id}`、无效 `to` 渲染「该用户不可用」且不创建；验证：该测试先 RED
- [ ] 5.10 新增 `frontend/app/messages/new/page.tsx`；验证：5.9 转绿
- [ ] 5.11 在 1400 与 390 两个视口走查列表、对话、发送失败三态并截图；验证：截图文件与 `npm --prefix frontend run lint`、`run format:check`

## 6. 发起入口（前端）

- [ ] 6.1 先改 `frontend/components/notifications/notification-item.test.tsx`：出现指向 `/messages/new?to=<actorId>` 的入口、点击入口不触发标读；验证：该测试先 RED
- [ ] 6.2 修改 `frontend/components/notifications/notification-item.tsx` 增加入口并阻止冒泡；验证：6.1 转绿
- [ ] 6.3 先改 `frontend/components/posts/post-detail-view.test.tsx`：已登录非作者时出现「发私信」、作者本人与匿名时不出现、作者名与头像仍不是链接；验证：该测试先 RED
- [ ] 6.4 修改 `frontend/components/posts/post-detail-view.tsx` 增加可选 `messageHref`，并由 `frontend/app/posts/[id]/page.tsx` 注入；验证：6.3 转绿
- [ ] 6.5 先改 `frontend/components/auth/account-bar.test.tsx`：未读会话 2 时出现私信徽标与可访问名称、为 0 时无徽标、计数失败时其余元素仍渲染；验证：该测试先 RED
- [ ] 6.6 修改 `frontend/components/auth/account-bar.tsx` 增加「私信」入口与徽标；验证：6.5 转绿，且 `frontend/app/page.test.tsx` 全绿

## 7. 集成验证

- [ ] 7.1 运行 `mvn -f backend/pom.xml -q spotless:check`、`npm --prefix frontend run typecheck`、`run lint`、`run test:unit`、`run format:check`；验证：全部退出码为 0
- [ ] 7.2 运行 `mvn -f backend/pom.xml test` 与 `node .harness/gates/check.mjs`；验证：完整后端测试与门禁退出码为 0
- [ ] 7.3 端到端走查：A 从 B 的帖子作者区发起私信并发送 3 条、B 在账户区看到未读会话徽标、B 进入会话后徽标归零、双向收发与加载更早均正常；验证：人工走查记录与截图

## Workflow follow-up

- 归档顺序：必须先归档 `add-user-profile`，再归档 `add-user-notifications`，最后归档 `add-direct-messages`；否则 `user-notifications-pages` 的 ADDED delta 没有落点。
- 代码改动在 `frontend/` 与 `backend/` 子仓库分别提交并推送 `main`，再回顶层更新指针。
- `openspec validate --all --strict` 与 `openspec archive add-direct-messages`。
