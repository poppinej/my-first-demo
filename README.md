# WanderChina

面向外国游客的中国旅行入口：城市、景点、游记与本地建议，一站式浏览。

本仓库同时是一个按 **Harness + OpenSpec + Superpowers** 三层理念构建的 AI Coding 项目骨架。

- **Harness（外层支架）**：把 AI 协作需要的东西工程化——入口契约、门禁、模板、可审计记录，让代理的行为可约束、可验证、可复现。
- **OpenSpec（意图层）**：规格驱动开发。先对齐「要做什么」，每次变更都有 proposal / specs / design / tasks，完成后归档为系统能力的真源。
- **Superpowers（过程层）**：可组合的技能库。探索、写计划、TDD、子代理实施、代码评审、验证收尾都有对应技能驱动。

## 快速开始

```powershell
# 0. 首次克隆：frontend/ 与 backend/ 是 git submodule，需要初始化
git submodule update --init --recursive

# 1. 检查环境：后端要求 JDK 17，Maven 通过 JAVA_HOME 选择 JDK
java -version      # 期望 17.x
mvn -v             # 输出中的 Java version 期望为 17
node -v            # 需要 >= 22.20（OpenSpec CLI 依赖）
openspec --version

# 2. 安装前端依赖（首次或依赖变更后）
npm --prefix frontend ci

# 2.1 可选：覆盖前端访问的后端地址（不设则用默认值 http://localhost:8081）
Copy-Item frontend/.env.example frontend/.env.local

# 2.2 可选：启动 Chroma 向量库（AI 助手知识检索增强；不启动则 RAG 自动降级，聊天与帖子功能不受影响）
docker run -d --name wanderchina-chroma -p 127.0.0.1:8000:8000 -v wanderchina-chroma-data:/data chromadb/chroma:1.5.3
# 未安装 Docker 时也可：chroma run --host 127.0.0.1 --port 8000 --path ./.chroma-data

# 3. 启动后端（默认 8081；被占用时用 SERVER_PORT 覆盖）
mvn -f backend/pom.xml spring-boot:run

# 4. 另开终端启动前端（默认 5173；首页由服务端直接请求后端，不再走 /api 代理）
npm --prefix frontend run dev

# 5. 浏览器打开 http://localhost:5173 ，首页应显示服务状态 UP

# 6. 提交前跑门禁
node .harness/gates/check.mjs        # 全量
node .harness/gates/check.mjs --fast # 跳过 test / e2e
```

> JDK 未切到 17 时门禁会以 `Detected JDK version ... is not in the allowed range [17,)` 直接失败，这是有意设计，不是环境故障。

## 端到端测试

Playwright 用例在 `tests/e2e/`，分 mock 套件与真实后端套件两套，命名约定与排查方式见 [`tests/e2e/README.md`](./tests/e2e/README.md)。

```powershell
# mock 套件：不需要后端，自动拉起 3000 端口（AUTH_MOCK=1）
npm run test:e2e

# 真实后端套件：先以 dev profile 启动后端（种子账号 + 至少 32 字节的 AUTH_JWT_SECRET）
$env:JAVA_HOME = 'D:\coder\jdk\graalvm17'
$env:SPRING_PROFILES_ACTIVE = 'dev'
$env:AUTH_JWT_SECRET = '<至少 32 字节的本地随机串>'
mvn -f backend/pom.xml spring-boot:run

# 另开终端；不要设置 AUTH_MOCK，登录/登出会打到 8081
npm run test:e2e:real
```

邮箱验证的真实用例从 dev 内存发件箱取码：直连 `GET http://localhost:8081/api/dev/mailbox`（仅 `dev` profile 注册，容量 50，后端重启清空），运行 `npm run test:e2e:real -- tests/e2e/verification.real.spec.ts`；细节见 [`tests/e2e/README.md`](./tests/e2e/README.md#邮箱验证发件箱)。

## 目录结构

| 路径 | 作用 |
| --- | --- |
| [AGENTS.md](./AGENTS.md) | AI 协作契约，所有工具的入口 |
| `openspec/` | 规格真源与变更记录 |
| `openspec/specs/` | 系统当前能力（由变更归档累积而来） |
| `openspec/changes/` | 进行中的变更；`archive/` 为历史 |
| `.qoder/skills/` | 技能库：OpenSpec 6 个 + Superpowers 15 个 |
| `.qoder/rules/` | 常驻规则，每次会话注入 |
| `.harness/` | 门禁配置、执行器、文档模板 |
| `docs/` | 愿景、设计、计划、架构决策 |
| `.gitmodules` | 子仓库声明：`frontend/`、`backend/` |
| `backend/` | **submodule**：[my-first-demo-back](https://github.com/poppinej/my-first-demo-back)，Spring Boot + Maven（包根 `com.learn.app`） |
| `frontend/` | **submodule**：[my-first-demo-front](https://github.com/poppinej/my-first-demo-front)，Next.js（App Router）+ React + TypeScript（开发端口 5173） |
| `src/` | 目录说明，不存放代码 |

> 顶层仓库只保留治理文件（规格、文档、门禁、技能），`frontend/` 与 `backend/` 是 git submodule。改代码请先在子仓库内提交并推送，再回顶层更新指针；顶层提交只包含规格、文档、门禁与指针变化。

## 工作流一图流

```
探索 ──► 提案 ──► 计划 ──► 实施(TDD) ──► 验证归档
(设计)   (openspec)  (plans)   (代码)       (门禁+review)
   ▲                                                  │
   └────────────── 发现设计不成立则回退 ◄──────────────┘
```

## 技术栈

| 层 | 技术 | 关键约定 |
| --- | --- | --- |
| 后端 | JDK 17 + Spring Boot 3.4.4 + Maven | 坐标 `com.learn:backend:0.0.1-SNAPSHOT`，包根 `com.learn.app`，HTTP 入口在 `controller` 包，默认端口 `8081` |
| 前端 | Next.js（App Router）+ React 19 + TypeScript（strict）+ Tailwind CSS | 开发端口 `5173`，首页由服务端组件直接请求 `BACKEND_URL`（默认 `http://localhost:8081`），业务代码不写后端地址 |
| 契约 | 统一响应体 `{code, message, data}` | `0` 成功、`4xxxx` 客户端、`5xxxx` 服务端 |

常用环境变量：`SERVER_PORT`（后端端口）、`APP_NAME` / `APP_VERSION`（应用标识）、`CORS_ALLOWED_ORIGINS`（允许的前端来源，逗号分隔）、`BACKEND_URL`（前端服务端访问后端的地址，默认 `http://localhost:8081`）。

### AI 助手知识检索增强（RAG，可选）

AI 助手默认启用基于 Chroma 向量库 + Embedding 语义检索的平台知识增强（决策见 [ADR-0014](./docs/decisions/0014-assistant-rag.md)），只索引已发布景点与已发布帖子，来源仅靠提示词文本提及。Chroma 与 Embedding 复用 `AI_BASE_URL` / `AI_API_KEY`，不新增必填环境变量：

| 环境变量 | 默认值 | 说明 |
| --- | --- | --- |
| `CHROMA_HOST` / `CHROMA_PORT` | `http://localhost` / `8000` | Chroma 地址与端口（示例容器仅绑定 `127.0.0.1`） |
| `CHROMA_TENANT` / `CHROMA_DATABASE` / `CHROMA_COLLECTION` | `default_tenant` / `default_database` / `wanderchina_knowledge` | 租户、库与集合名（集合由应用首次使用时自动创建，`hnsw:space=cosine`） |
| `AI_EMBEDDING_MODEL` | `text-embedding-v4` | Embedding 模型（1024 维、单批最多 10 条） |
| `ASSISTANT_RAG_ENABLED` | `true` | 设为 `false` 整体关闭：不检索、不索引、不连 Chroma，回到无 RAG 行为 |
| `ASSISTANT_RAG_TOP_K` | `5` | 每次向量查询取 Top-K 条（1–20），同源多块去重后注入条数可能更少 |
| `ASSISTANT_RAG_SIMILARITY_THRESHOLD` | `0.5` | 相似度阈值（0.0–1.0，有限数） |
| `ASSISTANT_RAG_MAX_ITEM_CHARS` / `ASSISTANT_RAG_MAX_TOTAL_CHARS` | `800` / `3000` | 单条与资料块总长度上限（100–4000 / 500–20000，按字符） |

说明：

- **不可用时自动降级**：Chroma 或 Embedding 不可达、检索超时（5 秒）或异常时，本次聊天按未命中知识继续（SSE 帧、落库与最近会话接口行为不变）并记告警日志；帖子写入与启动均不受阻断，索引由下次启动时全量对齐补齐。
- **换 Embedding 模型需清空集合数据**：不同模型向量维度可能不同，应删除 Chroma 数据卷（如 `docker volume rm wanderchina-chroma-data`）或清空集合后重启后端，由应用按新维度重建索引并全量对齐。

### 后端包结构

- `controller/`：所有 HTTP 入口（`@RestController`），含可整段删除的健康检查示例
- `common/`：统一响应体、错误码、业务异常与全局异常处理
- `config/`：Spring 配置（如 CORS），不放接口

新增接口时把控制器放进 `controller/`，不要散落在 `config/` 或业务目录里。

### 换包名

包根 `com.learn.app` 需要同步三处，改完用 `mvn -f backend/pom.xml -q -DskipTests compile` 暴露遗漏：

1. 源码目录 `backend/src/main/java/com/learn/app/` 与 `backend/src/test/java/com/learn/app/`
2. 每个文件的 `package` 声明与跨包 `import`
3. `backend/pom.xml` 的 Maven 坐标（`groupId` / `artifactId`）

### 技术栈变更后需同步的四处

1. `openspec/config.yaml` → `context`（技术栈与约定）
2. `.harness/config.json` → `gates`（format / lint / typecheck / test 命令）
3. 根 `README.md` → 快速开始与端口说明
4. `src/README.md` → 同步清单（与本段保持一致）

## 来源与许可

- 规格工作流与技能：[Fission-AI/OpenSpec](https://github.com/Fission-AI/OpenSpec)（MIT）
- 技能内容：[obra/superpowers](https://github.com/obra/superpowers)（MIT）

Superpowers 技能以 vendored 方式复制到 `.qoder/skills/`，以便离线使用与版本锁定；升级方式见 `.qoder/skills/README.md`。
