# Tasks

## 1. 数据层（后端）

- [ ] 1.1 新增 `backend/src/main/resources/db/migration/V6__add_user_profile.sql`：`users` 加 `avatar_url`（`VARCHAR(500) NULL`）、`bio`（`VARCHAR(160) NULL`），新建 `user_interests`（公共列 + `user_id` 索引 + `topic` 六枚举 `CHECK` + `UNIQUE(user_id, topic)`，唯一键不含 `deleted_at`）；验证：`mvn -f backend/pom.xml -q test -Dtest=JpaPostStoreTest` 启动上下文时 Flyway 应用 V6 且 `ddl-auto=validate` 不报错
- [ ] 1.2 修改 `backend/src/main/java/com/learn/app/entity/UserEntity.java`：`nickname` 去掉 `nullable = false`（与 `V1__create_users.sql` 对齐），新增 `avatarUrl` / `bio` 两个可空列；验证：`mvn -f backend/pom.xml -q test -Dtest=AuthControllerMeTest` 仍绿
- [ ] 1.3 新增 `backend/src/main/java/com/learn/app/entity/UserInterestEntity.java`（`extends BaseEntity`、`topic` 用 `VARCHAR + CHECK`）与 `backend/src/main/java/com/learn/app/repository/UserInterestJpaRepository.java`；验证：`mvn -f backend/pom.xml -q compile` 通过
- [ ] 1.4 先写 `backend/src/test/java/com/learn/app/repository/JpaUserInterestStoreTest.java`：插入三条、重复 `topic` 触发约束异常、按 `user_id` 物理删行、按用户读回；验证：测试先 RED（缺 `UserInterestStore`）
- [ ] 1.5 新增 `backend/src/main/java/com/learn/app/repository/UserInterestStore.java` 与 `JpaUserInterestStore.java`（删除用物理 `DELETE`，不用软删除）；验证：1.4 转绿

## 2. 资料接口（后端）

- [ ] 2.1 先写 `backend/src/test/java/com/learn/app/controller/MeProfileControllerTest.java` 的读取与鉴权用例：`GET /api/me/profile` 返回 7 键、无凭证 401、锁定 423、不可用 403；验证：`mvn -f backend/pom.xml -q test -Dtest=MeProfileControllerTest` 先 RED
- [ ] 2.2 新增 `backend/src/main/java/com/learn/app/dto/UserProfileResponse.java`（`id` 为 `String`）、`service/UserProfileService.java`（读取）、`controller/MeProfileController.java`（只做绑定与委派），鉴权用 `ViewerResolver.subject`；验证：2.1 转绿
- [ ] 2.3 先补 `MeProfileControllerTest` 的字段校验用例：昵称 1 与 33 码点、头像 `http://` 与非 URI、简介 161 码点、兴趣 6 个、兴趣非法枚举、兴趣重复项 → 全部 400；并断言 `data.fields` 顺序为 `nickname → avatarUrl → bio → interests`；验证：这些用例先 RED
- [ ] 2.4 新增 `backend/src/main/java/com/learn/app/dto/UserProfileUpdateRequest.java` 与自定义校验（码点计数用 `codePointCount`，兴趣重复即 400），字段错误用有序列表组装，不依赖 `HashMap` 迭代顺序；验证：2.3 转绿
- [ ] 2.5 在 `UserProfileService` 实现 `PUT` 事务：更新 `users` 三列 → 按 `user_id` 物理删除 `user_interests` → 批量插入新标签 → 读回 7 键；验证：`MeProfileControllerTest` 新增用例「保存后 GET 得到新值」「越权改他人资料无入口（只认凭证）」转绿
- [ ] 2.6 在 `MeProfileControllerTest` 补 `PATCH /api/me/profile` → 405 / `40500`、`text/plain` 请求体 → 415 / `41500`；验证：`mvn -f backend/pom.xml -q test -Dtest=MeProfileControllerTest` 全绿
- [ ] 2.7 运行 `node .harness/scripts/sync-api-contract.mjs` 重写 `docs/api/openapi.json`，并让 `ApiContractSnapshotTest` 转绿；验证：`mvn -f backend/pom.xml -q test -Dtest=ApiContractSnapshotTest`

## 3. 展示名与外显（后端）

- [ ] 3.1 先写 `backend/src/test/java/com/learn/app/common/DisplayNameTest.java`：有昵称取昵称、昵称为空白取派生名、`id` 不足 6 位原样取、恰好 6 位取全串；验证：测试先 RED
- [ ] 3.2 新增 `backend/src/main/java/com/learn/app/common/DisplayName.java` 单一工具，`displayName(id, nickname)` 返回昵称或 `用户` + 末 6 位；验证：3.1 转绿
- [ ] 3.3 先改 `backend/src/test/java/com/learn/app/controller/AuthControllerMeTest.java`：`nickname` 为真实值、未设置时为 `null` 且不是空串、键集合仍为五项；验证：该测试先 RED
- [ ] 3.4 修改 `backend/src/main/java/com/learn/app/auth/store/AuthUser.java`（`nickname` 注释与语义）与 `repository/JpaUserStore.java` 的映射（读真实 `nickname`，`avatarUrl` / `bio` 一并留出），使 `/api/auth/me` 返回真实昵称；验证：3.3 转绿
- [ ] 3.5 先改 `backend/src/test/java/com/learn/app/controller/CommentControllerTest.java`：作者有昵称用昵称、无昵称用派生名、`authorAvatar` 有值与 `null` 两例；验证：该测试先 RED
- [ ] 3.6 修改 `backend/src/main/java/com/learn/app/dto/CommentResponse.java` 加 `authorAvatar`，`service/CommentService.java` 改用 `DisplayName` 并按评论作者集合批量查资料；验证：3.5 转绿
- [ ] 3.7 先改 `backend/src/test/java/com/learn/app/controller/PostControllerTest.java`：列表项 11 键、详情 12 键、`authorName` 昵称优先、`authorAvatar` 可空；验证：该测试先 RED
- [ ] 3.8 修改 `dto/PostListItemResponse.java`、`dto/PostDetailResponse.java` 加两键，`service/PostService.java` 用 `IN` 批量查作者资料并复用 `DisplayName`；验证：3.7 转绿，且列表返回 20 条不同作者的用例全部拿到正确 `authorName`（覆盖批量查询路径，不逐条查询）
- [ ] 3.9 重新生成契约快照并确认 `ApiContractSnapshotTest` 绿；验证：`node .harness/scripts/sync-api-contract.mjs` 后 `mvn -f backend/pom.xml -q test -Dtest=ApiContractSnapshotTest`

## 4. 前端取数与类型（前端）

- [ ] 4.1 先写 `frontend/lib/session.test.ts` 的补充用例：`SessionUser` 含 `nickname`；新增 `frontend/lib/profile.test.ts` 断言三分支——401/403/423 → `unauthorized`、502/网络失败/超时 → `unavailable`、200 → `ready` 且带 7 键资料；验证：`npm --prefix frontend run test:unit -- lib` 先 RED
- [ ] 4.2 新增 `frontend/lib/profile.ts`（读取资料与三分支判定）并修改 `frontend/lib/session.ts`（`SessionUser` 加 `nickname`、`readUser` 读取该字段）；验证：4.1 转绿
- [ ] 4.3 运行 `npm --prefix frontend run api:types` 重新生成 `frontend/lib/api-schema.d.ts`，确认资料类型从 `Schema<'UserProfileResponse'>` 可派生；验证：`node .harness/scripts/check-api-types.mjs` 通过

## 5. `/me` 页面（前端）

- [ ] 5.1 先写 `frontend/components/user/avatar.test.tsx`：有 `src` 渲染图片且 `alt` 正确、无 `src` 渲染首字符、`onError` 后切首字符；验证：`npm --prefix frontend run test:unit -- components/user/avatar` 先 RED
- [ ] 5.2 新增 `frontend/components/user/avatar.tsx`（原生 `<img>` + `eslint-disable-next-line @next/next/no-img-element` 并写明 ADR-0010 理由，`sm` 32 / `md` 96，纯装饰不取数）；验证：5.1 转绿
- [ ] 5.3 先写 `frontend/components/user/interest-picker.test.tsx`：6 个胶囊、点击切换 `aria-pressed`、已选 5 个时未选项 `disabled`、取消一个后恢复可选；验证：该测试先 RED
- [ ] 5.4 新增 `frontend/components/user/interest-picker.tsx`（`Button` toggle，不新增 `ui/checkbox`）；验证：5.3 转绿
- [ ] 5.5 先写 `frontend/components/user/profile-form.test.tsx`：四字段回填与空值 placeholder 用派生名、昵称计数 `n / 32`、本地校验先于提交、提交中按钮禁用、成功提示常驻不跳转、401/403/423 跳登录、字段错误按 `field` 定位到控件并 `aria-invalid`；验证：该测试先 RED
- [ ] 5.6 新增 `frontend/components/user/profile-form.tsx`（组合 `Input` / `Textarea` / `InterestPicker` / `Avatar`，条件类名走 `cn()`）；验证：5.5 转绿
- [ ] 5.7 先写 `frontend/app/me/page.test.tsx`：无凭证不发后端请求并 `redirect('/login?next=%2Fme')`、401/403/423 同样重定向、502 渲染「个人资料暂时打不开」与重试入口、200 渲染表单初值；验证：`npm --prefix frontend run test:unit -- app/me` 先 RED
- [ ] 5.8 新增 `frontend/app/me/page.tsx`（async server component，复用 `AccountBar` 且 `nextPath="/me"`）与 `frontend/app/me/actions.ts`（`revalidatePath('/me')` 的重试动作）；验证：5.7 转绿
- [ ] 5.9 新增 `frontend/app/me/loading.tsx`（标题、说明与 4 组字段骨架，容器 `aria-busy="true"` 附 `sr-only`）；验证：开发者工具中导航到 `/me` 时先见骨架，无布局跳动
- [ ] 5.10 在 1400 与 390 两个视口走查 `/me` 正常态、字段错误态、错误卡片态并截图存档，确认无横向溢出；验证：截图文件与 `npm --prefix frontend run lint`、`run format:check`

## 6. 外显改造（前端）

- [ ] 6.1 先改 `frontend/components/posts/post-card.test.tsx`：出现作者名、无头像时首字符占位且不发图片请求、作者信息不与标题/标签混排；验证：`npm --prefix frontend run test:unit -- components/posts/post-card` 先 RED
- [ ] 6.2 修改 `frontend/components/posts/post-card.tsx` 增加作者行并复用 `Avatar`；验证：6.1 转绿
- [ ] 6.3 先改 `frontend/components/posts/post-detail-view.test.tsx`：正文上方出现作者名与头像、头像加载失败切占位、作者名不是链接；验证：该测试先 RED
- [ ] 6.4 修改 `frontend/components/posts/post-detail-view.tsx` 增加作者区；验证：6.3 转绿
- [ ] 6.5 先改 `frontend/components/posts/comment-item.test.tsx`：评论条目出现头像、无头像走占位、作者名显示昵称；验证：该测试先 RED
- [ ] 6.6 修改 `frontend/components/posts/comment-item.tsx` 复用 `Avatar`；验证：6.5 转绿
- [ ] 6.7 先改 `frontend/components/auth/account-bar.test.tsx`：有昵称显示昵称、无昵称回退邮箱本地部分、出现指向 `/me` 的「个人资料」入口、可见文本不含完整邮箱；验证：该测试先 RED
- [ ] 6.8 修改 `frontend/components/auth/account-bar.tsx`（昵称优先 + 新增入口，`nextPath` 保持原值）；验证：6.7 转绿，且 `app/page.test.tsx` 与 `app/posts` 相关用例全绿

## 7. 集成验证

- [ ] 7.1 运行 `npm --prefix frontend run typecheck`、`run lint`、`run test:unit`、`run format:check` 与 `mvn -f backend/pom.xml -q spotless:check`；验证：四类前端检查与后端格式检查退出码为 0
- [ ] 7.2 运行 `mvn -f backend/pom.xml test` 与 `node .harness/gates/check.mjs`；验证：完整后端测试与门禁退出码为 0
- [ ] 7.3 在 `docs/design/add-user-profile.md` 标注两处已被本 change 覆盖的旧裁决（外显归属由 `expose-author-profile` 改为并入本 change、账户区昵称不刷新属已知限制），避免实施者按旧文执行；验证：文档中出现对应注记

## Workflow follow-up

- 归档前在 `design.md` 记录豁免：`components/user/avatar.tsx` 使用原生 `<img>`，理由与 `post-card.tsx` 的 ADR-0010 同源。
- 代码改动在 `frontend/` 与 `backend/` 子仓库分别提交并推送 `main`，再回顶层更新指针。
- `openspec validate --all --strict` 与 `openspec archive add-user-profile`。
