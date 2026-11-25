# Proposal

## Why

仓库目前只有流程骨架（OpenSpec + Skills + Harness），没有任何代码，技术栈也尚未锁定。每开一个新项目都要重复「建工程、定目录、接门禁、写一套统一响应体」的劳动，而且每次约定都不一样。

现在做，是因为门禁当前只校验规格：`lint / typecheck / test / e2e` 四个阶段全是空数组，代码写错也能绿灯。必须先有一个真实的、可构建可测试的最小骨架，门禁才有对象可校验，后续每个业务能力才能在可验证的环境里开发。

推迟的代价是明确的：没有骨架时，第一个业务 change 会顺带把技术栈、目录结构、异常处理、前端工程一次性硬塞进去，边界模糊、无法评审；而包名、JDK 版本、目录约定一旦扩散到多个模块再改，成本会成倍上升。

## What Changes

- 新增 `backend/`：Spring Boot 3.x、JDK 17、Maven 单模块工程，提供 `GET /api/health`
- 新增统一响应与错误契约：响应体结构、错误码、全局异常处理、参数校验错误映射
- 新增 `frontend/`：Vite + Vue 3 + TypeScript（strict）+ Vue Router + Pinia + Axios + Element Plus，含 `/api` 开发代理与一个展示后端状态的首页
- 修改 `.harness/config.json`：`format / lint / typecheck / test` 从空数组改为覆盖前后端的真实命令
- 修改 `.gitignore`：补 Java 构建产物（`target/`、`*.class`、`*.jar` 等）
- 修改 `README.md`：快速开始（JDK 17 前提 + 两条启动命令 + 门禁命令），并统一「技术栈确定后需同步的位置」清单
- 修改 `src/README.md`：与根 README 的同步清单保持一致
- 修改 `openspec/config.yaml` 的 `context`：写入已确定的技术栈

**BREAKING**：无（仓库目前没有代码，不存在兼容负担）

## Capabilities

### New Capabilities

- `service-skeleton`：后端服务可独立启动，端口与应用名可配置，并提供健康检查端点
- `api-convention`：所有 `/api/**` 响应的统一结构与错误契约，覆盖成功、受控异常、未捕获异常、未知路径、参数校验失败
- `frontend-shell`：前端工程可独立启动，开发代理把 `/api` 转发到后端，首页展示后端状态并能处理不可达
- `quality-gates`：门禁在仓库根一次执行即覆盖后端与前端四个阶段，任一失败即退出非 0

### Modified Capabilities

无。项目 `openspec/specs/` 目前为空，本次是能力的首次建立。

## Out of Scope

以下内容明确不在本次范围内，需要时各自独立开 change：

- 数据库、ORM、迁移脚本、`docker-compose`
- Spring Security、JWT、用户与权限体系
- 接口文档（springdoc / swagger-ui）
- CI 流水线（`.github/workflows`）
- Maven 多模块拆分
- 自研任何「通用能力抽象」（分页、RBAC、DAO 封装）
- 前端端到端测试（e2e 阶段保持为空）
- 生产部署方案（Nginx 合流、容器化）

## Impact

- 新增代码：`backend/**`、`frontend/**`
- 修改文件：`.harness/config.json`、`.gitignore`、`README.md`、`src/README.md`、`openspec/config.yaml`
- 运行时前提：`JAVA_HOME` 指向 JDK 17（本机已装 GraalVM 17.0.9）；Maven 3.6.3 可用，建议升级到 3.9.x
- 端口占用：后端 `8081`，前端开发服务器 `5173`
- 新增依赖：
  - 后端：`spring-boot-starter-web`、`spring-boot-starter-validation`、`spring-boot-starter-test`、`spotless-maven-plugin`
  - 前端：`vue`、`vue-router`、`pinia`、`axios`、`element-plus`、`vite`、`typescript`、`vitest`、`@vue/test-utils`、`eslint`、`prettier`、`unplugin-auto-import`、`unplugin-vue-components`
- 不受影响：`docs/`、`.qoder/`、`.agents/`、`openspec/specs/` 的既有内容
