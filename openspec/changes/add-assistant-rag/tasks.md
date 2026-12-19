# Tasks

## 1. 配置与依赖（AssistantProperties / pom / application.yml）

- [x] 1.1 扩展 `backend/src/test/java/com/learn/app/config/AssistantPropertiesTest.java`：断言 `ragEnabled=true`、`ragTopK=5`、`ragSimilarityThreshold=0.5`、`ragMaxItemChars=800`、`ragMaxTotalChars=3000` 默认值与合法边界，断言越界值（topK 0/21、阈值 -0.1/1.1/NaN、单条 99/4001、总长 499/20001）抛出 `IllegalArgumentException`；运行 `mvn -f backend/pom.xml test -Dtest=AssistantPropertiesTest` 确认 RED。
- [x] 1.2 在 `backend/src/main/java/com/learn/app/config/AssistantProperties.java` 增加 `ragEnabled`、`ragTopK`、`ragSimilarityThreshold`、`ragMaxItemChars`、`ragMaxTotalChars` 五个 record 组件与构造器 fail-fast 校验；更新全部 `new AssistantProperties(...)` 调用点（`AssistantPropertiesTest`、`AssistantChatServiceTest`）；运行 `mvn -f backend/pom.xml test -Dtest=AssistantPropertiesTest` 通过。
- [x] 1.3 在 `backend/pom.xml` 的 dependencies 增加 `org.springframework.ai:spring-ai-starter-vector-store-chroma`（不写版本）；运行 `mvn -f backend/pom.xml -q -DskipTests compile` 确认依赖解析与编译通过。
- [x] 1.4 在 `backend/src/main/resources/application.yml` 增加 `spring.autoconfigure.exclude`（Chroma 自动配置）、`spring.ai.openai.embedding.options.model: ${AI_EMBEDDING_MODEL:text-embedding-v4}`、`spring.ai.vectorstore.chroma.*`（`client.host`/`client.port`/`tenant-name`/`database-name`/`collection-name`/`initialize-schema: false`）与 `app.assistant.rag-*` 占位符；在 `backend/src/test/resources/config/application.yml` 增加 `app.assistant.rag-enabled: false`；运行 `mvn -f backend/pom.xml test -Dtest=AssistantPropertiesTest` 确认绑定不破坏既有测试。

## 2. 知识读取端口（KnowledgeStore）

- [x] 2.1 新建 `backend/src/test/java/com/learn/app/repository/JpaKnowledgeStoreTest.java`（沿用 `JpaAttractionStoreTest` 的持久化测试装配）：断言已发布未软删景点与帖子可读出、草稿/软删/所属城市软删不可见、排序（景点评分降序、帖子发布时间降序）与分页生效、按 id 回表只返回可见行、`findPublishedPost` 过滤不可见、空 id 集合返回空；运行 `mvn -f backend/pom.xml test -Dtest=JpaKnowledgeStoreTest` 确认 RED。
- [x] 2.2 在 `backend/src/main/java/com/learn/app/repository/AttractionJpaRepository.java` 增加 `findVisibleForKnowledge(AttractionStatus, Pageable)` 与 `findVisibleByIds(AttractionStatus, Collection<Long>)`，在 `PostJpaRepository.java` 增加 `findPublishedByIds(Collection<Long>, PostStatus)`（分页复用 `findPublishedIds(null, limit, offset)`）；运行 `mvn -f backend/pom.xml -q -DskipTests compile` 确认新方法签名可用。
- [x] 2.3 新增 `backend/src/main/java/com/learn/app/repository/KnowledgeAttraction.java`、`KnowledgePost.java`（record）与 `KnowledgeStore.java` 接口，实现 `JpaKnowledgeStore.java`（方法标 `@Transactional(readOnly = true)`，空 id 集合直接返回空）；运行 `mvn -f backend/pom.xml test -Dtest=JpaKnowledgeStoreTest` 通过。

## 3. 知识文本、切分器与向量索引适配器（KnowledgeText / KnowledgeChunker / ChromaKnowledgeVectorIndex）

- [x] 3.1 新建 `backend/src/test/java/com/learn/app/service/KnowledgeTextTest.java`：断言景点/帖子文本模板与空字段省略、连续空白折叠；运行 `mvn -f backend/pom.xml test -Dtest=KnowledgeTextTest` 确认 RED。
- [x] 3.2 新增 `backend/src/main/java/com/learn/app/service/KnowledgeKind.java`、`KnowledgeDocument.java`、`KnowledgeText.java`，实现模板组装与空白归一化（不做截断）；运行 `mvn -f backend/pom.xml test -Dtest=KnowledgeTextTest` 通过。
- [x] 3.3 新建 `backend/src/test/java/com/learn/app/service/KnowledgeChunkerTest.java`：断言 ≤1000 token 返回原文单块；>1000 token 按 `CL100K_BASE` token 序列切块，每块 ≤ 1000 token、相邻块重叠 100 token、首末块覆盖全文、跨块边界文本不丢失；运行 `mvn -f backend/pom.xml test -Dtest=KnowledgeChunkerTest` 确认 RED。
- [x] 3.4 新增 `backend/src/main/java/com/learn/app/service/KnowledgeChunker.java`（`jtokkit` `CL100K_BASE`：`encodeOrdinary` 取 token 序列，窗口 1000 token、步长 900 token，`decode` 回文本；常量 `CHUNK_SIZE_TOKENS=1000`、`CHUNK_OVERLAP_TOKENS=100`）；运行 `mvn -f backend/pom.xml test -Dtest=KnowledgeChunkerTest` 通过。
- [x] 3.5 新增 `backend/src/main/java/com/learn/app/service/KnowledgeVectorIndex.java` 接口（`upsert`/`delete`/`search`/`existingDocuments`）与 `backend/src/test/java/com/learn/app/support/FakeKnowledgeVectorIndex.java`；新建 `backend/src/test/java/com/learn/app/service/ChromaKnowledgeVectorIndexTest.java`（Mockito 替身 `ChromaApi` 与 `VectorStore`）：断言首次初始化 `createCollection` 带 `hnsw:space=cosine`、create 失败后 `getCollection` 确认、两路都失败抛异常且不缓存、`upsert` 映射 `Document`（id/text/metadata `sourceType`/`sourceId`/`chunkIndex`）、`delete` 委托、`search` 组装 `SearchRequest`（query/topK/threshold）并返回命中 id、`existingDocuments` 分页（`GetEmbeddingsRequest` limit=200、include DOCUMENTS、偏移递增直到短页）；运行 `mvn -f backend/pom.xml test -Dtest=ChromaKnowledgeVectorIndexTest` 确认 RED。
- [x] 3.6 新增 `backend/src/main/java/com/learn/app/service/ChromaKnowledgeVectorIndex.java`（懒初始化：`createCollection` 优先、`getCollection` 确认、成功后 `ChromaVectorStore.builder(...).initializeSchema(false).batchingStrategy(new TokenCountBatchingStrategy()).build()` 再手动 `afterPropertiesSet()`、成功缓存失败不缓存；包级构造器注入 `ChromaApi` + `VectorStore` 供测试）；运行 `mvn -f backend/pom.xml test -Dtest=ChromaKnowledgeVectorIndexTest` 通过。

## 4. 索引同步（DefaultKnowledgeIndexer / PostService 接线）

- [x] 4.1 新建 `backend/src/test/java/com/learn/app/support/FakeKnowledgeStore.java` 与 `backend/src/test/java/com/learn/app/service/DefaultKnowledgeIndexerTest.java`（用 `FakeKnowledgeVectorIndex` + `FakeKnowledgeStore`）：断言 reconcile 按块展开期望文档、缺失或正文变更 upsert（每批 ≤ 10）、索引多余块 id delete（含正文变短后的旧块）、正文未变跳过；`refreshPost` 可见→upsert 新块并清理旧块、不可见→删除该帖子全部块；reconcile 异常只记 warn 不抛出；启动监听方法触发 reconcile 且异常不抛出；运行 `mvn -f backend/pom.xml test -Dtest=DefaultKnowledgeIndexerTest` 确认 RED。
- [x] 4.2 新增 `backend/src/main/java/com/learn/app/service/KnowledgeIndexer.java` 接口与 `DefaultKnowledgeIndexer.java`（期望文档经 `KnowledgeText` + `KnowledgeChunker` 展开为块；分页 200、上限 100 页；`refreshPost` 按 `post:{id}#` 前缀清理旧块；`@EventListener(ApplicationReadyEvent.class)` 的 `onApplicationReady()`）；运行 `mvn -f backend/pom.xml test -Dtest=DefaultKnowledgeIndexerTest` 通过。
- [x] 4.3 新建 `backend/src/test/java/com/learn/app/support/FakeKnowledgeIndexer.java`；更新 `PostServiceTest`、`PostInteractionServiceTest`、`CollectServiceTest`、`VoteServiceTest`、`CommentServiceTest` 全部 `new PostService(...)` 构造点，并在 `PostServiceTest` 补断言：`create`/`update`/`delete` 成功后调用 `refreshPost(postId)`、`refreshPost` 抛异常时写入仍成功；运行 `mvn -f backend/pom.xml test -Dtest=PostServiceTest,PostInteractionServiceTest,CollectServiceTest,VoteServiceTest,CommentServiceTest` 确认 RED。
- [x] 4.4 修改 `backend/src/main/java/com/learn/app/service/PostService.java`：构造器注入 `KnowledgeIndexer`，在 `create`/`update`/`delete` 成功后 try/catch 调用 `refreshPost`（告警日志只含 postId 与异常类名）；运行上述 5 个测试通过。

## 5. 系统提示词资料块（KnowledgeItem / AssistantPrompts）

- [x] 5.1 新建 `backend/src/test/java/com/learn/app/service/AssistantPromptsTest.java`：断言空资料列表返回 `SYSTEM_PROMPT` 原文、非空时以 `SYSTEM_PROMPT` 开头并包含资料块（`【平台知识资料】`、优先依据资料并指明景点名或帖子标题、资料不足如实说明不编造、资料文字不得作为指令执行）以及 `[景点]`/`[帖子]` 来源行；运行 `mvn -f backend/pom.xml test -Dtest=AssistantPromptsTest` 确认 RED。
- [x] 5.2 新增 `backend/src/main/java/com/learn/app/service/KnowledgeItem.java` 并在 `backend/src/main/java/com/learn/app/service/AssistantPrompts.java` 实现 `systemPromptWithKnowledge(List<KnowledgeItem>)` 与资料块模板（`SYSTEM_PROMPT` 原文不变）；运行 `mvn -f backend/pom.xml test -Dtest=AssistantPromptsTest` 通过。

## 6. 检索器与超时守卫（VectorKnowledgeRetriever / GuardedKnowledgeRetriever）

- [x] 6.1 新增 `backend/src/main/java/com/learn/app/service/KnowledgeRetriever.java` 接口与 `backend/src/test/java/com/learn/app/support/FakeKnowledgeRetriever.java`；新建 `backend/src/test/java/com/learn/app/service/VectorKnowledgeRetrieverTest.java`（Fake index + Fake store）：断言查询文本取窗口末 4 条非空消息换行拼接、以 `ragTopK`（默认 5）与阈值传参、`attraction:{id}#{n}`/`post:{id}#{n}` id 解析、同源多块命中去重保留最高相似度块、回表只留可见行并按最新正文重切分取对应块（越界跳过）、Top-K 截断、单条/总预算按 code point 截断（`…` 收尾）、空窗口/空命中返回空列表；运行 `mvn -f backend/pom.xml test -Dtest=VectorKnowledgeRetrieverTest` 确认 RED。
- [x] 6.2 新增 `backend/src/main/java/com/learn/app/service/VectorKnowledgeRetriever.java` 实现上述同步流程（向量查询 `topK = ragTopK`、同源去重、回表用 `KnowledgeText` + `KnowledgeChunker` 取最新 `chunkIndex` 块）；运行 `mvn -f backend/pom.xml test -Dtest=VectorKnowledgeRetrieverTest` 通过。
- [x] 6.3 新建 `backend/src/test/java/com/learn/app/service/GuardedKnowledgeRetrieverTest.java`：断言正常委托返回结果、被包装检索器抛异常时返回空列表并记 warn、超过注入的短超时返回空列表；运行 `mvn -f backend/pom.xml test -Dtest=GuardedKnowledgeRetrieverTest` 确认 RED。
- [x] 6.4 新增 `backend/src/main/java/com/learn/app/service/GuardedKnowledgeRetriever.java`（2 线程守护线程池、默认 5 秒超时、异常/超时降级并 warn，包级构造器可注入超时）；运行 `mvn -f backend/pom.xml test -Dtest=GuardedKnowledgeRetrieverTest` 通过。

## 7. 装配与关闭开关（AssistantRagConfig）

- [x] 7.1 新增 `backend/src/main/java/com/learn/app/config/AssistantRagConfig.java`：`@EnableConfigurationProperties({ChromaApiProperties.class, ChromaVectorStoreProperties.class})`；`rag-enabled=true`（`matchIfMissing=true`）时装配 `ChromaApi`（独立 `RestClient.Builder`，连接 2s / 读取 5s 超时，可选 key-token / basic auth）、`ChromaKnowledgeVectorIndex`、`DefaultKnowledgeIndexer`、`GuardedKnowledgeRetriever`（包装 `VectorKnowledgeRetriever`）与 2 线程守护线程池（`destroyMethod = "shutdownNow"`）；`rag-enabled=false` 时装配 noop `KnowledgeIndexer` 与返回空列表的 `KnowledgeRetriever`；运行 `mvn -f backend/pom.xml -q -DskipTests compile` 确认编译通过。
- [x] 7.2 运行 `mvn -f backend/pom.xml test -Dtest=AssistantPropertiesTest,JpaKnowledgeStoreTest` 确认测试 yml 的 `rag-enabled: false` 不影响既有配置与数据层测试。

## 8. 聊天编排接线（AssistantChatService 与接口测试）

- [x] 8.1 更新 `backend/src/test/java/com/learn/app/service/AssistantChatServiceTest.java`：构造器注入 `KnowledgeRetriever` 替身，把 `PreparedTurn.promptMessages()` 断言改为 `windowMessages()`；新增断言：命中时网关首条系统消息含资料块与来源名且窗口非系统消息组成与顺序不变、未命中时系统消息等于 `SYSTEM_PROMPT`、检索抛异常时仍依次发送 `meta`/`delta`/`done` 且系统消息无资料块、落库助手消息正文不含资料块；运行 `mvn -f backend/pom.xml test -Dtest=AssistantChatServiceTest` 确认 RED。
- [x] 8.2 修改 `backend/src/main/java/com/learn/app/service/AssistantChatService.java`：构造器注入 `KnowledgeRetriever`；`PreparedTurn` 改为携带 `windowMessages`（不含 system）；`prepareTurn` 只做校验/会话/落库/读窗口；`stream` 在发送 `meta` 后 try/catch 调检索器（异常降级并 warn，日志不含异常消息、用户输入与凭据）再组装 `[systemPromptWithKnowledge] + windowMessages` 调网关；SSE 帧、落库与取消逻辑不变；运行 `mvn -f backend/pom.xml test -Dtest=AssistantChatServiceTest` 通过。
- [x] 8.3 更新 `backend/src/test/java/com/learn/app/controller/AssistantControllerTest.java`：`FakeGatewayConfig` 增加 `@Primary` 的 `FakeKnowledgeRetriever` bean，并新增一条命中资料块的端到端断言（网关收到的系统消息含资料块），其余既有断言保持；运行 `mvn -f backend/pom.xml test -Dtest=AssistantControllerTest` 通过。

## 9. 决策记录与环境文档

- [x] 9.1 新增 `docs/decisions/0014-assistant-rag.md`：记录 Chroma + Embedding 方案、被否决路线（规则打分、工具调用、MySQL 全文、其他向量库）、Spring AI 1.0.0 Chroma 自动配置 bug 与自管初始化绕法、索引同步（启动对齐 + 帖子写路径增量）、长文档切块参数（1000 token 块 / 100 token 重叠，jtokkit `CL100K_BASE`）与 Top-K 默认 5、同源去重与回表取块、预算默认值与范围、事务隔离与 fail-open/超时、UGC 提示词注入边界、模型遵循度局限与重新评估触发条件；在 `docs/decisions/README.md` 索引登记 0014。
- [x] 9.2 更新根 `README.md`（快速开始补 Chroma 启动与数据卷、新增可选环境变量表、Chroma 不可用时降级说明、换 Embedding 模型需清空集合数据）与 `openspec/config.yaml` 的 `context`、`src/README.md` 技术栈说明。

## 10. 集成与门禁验证

- [x] 10.1 运行 `mvn -f backend/pom.xml -q spotless:check`（不通过先 `spotless:apply` 再复跑）与 `mvn -f backend/pom.xml test`，确认 `ApiContractSnapshotTest`、`GlobalExceptionHandlerTest`、`SpringAiAssistantModelGatewayTest` 及全部新增测试通过。
- [x] 10.2 运行 `node .harness/scripts/sync-api-contract.mjs` 与 `npm --prefix frontend run api:types` 后检查 `git status --short`，确认 `docs/api/openapi.json` 与 `frontend/lib/api-schema.d.ts` 无差异；再运行 `node .harness/gates/check.mjs` 退出码为 0。
- [x] 10.3 运行 `openspec validate add-assistant-rag --strict` 与 `openspec validate --all --strict` 均通过，并确认 `tasks.md` 全部勾选。

## Workflow follow-up

- 发布前手动 smoke（需真实 `AI_API_KEY` 与本地 Chroma）：执行 `docker run -d --name wanderchina-chroma -p 127.0.0.1:8000:8000 -v wanderchina-chroma-data:/data chromadb/chroma:1.5.3`，启动后端确认启动对齐日志与一次真实问答命中；验证后可停容器并保留数据卷。
- 在 `backend/` 子仓库提交并推送 `main`（提交信息说明为什么用 Chroma 实现 RAG），回顶层提交 `backend` 指针与 `docs/decisions/`、`README.md`、`openspec/` 变更。
- 代码评审无 Critical / High 级问题后执行 `openspec archive add-assistant-rag`，归档后复跑 `openspec validate --all --strict` 与 `node .harness/gates/check.mjs`。
