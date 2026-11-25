# Tasks

## 1. 构建基线

- [x] 1.1 临时设置 `JAVA_HOME` 指向 `D:\coder\jdk\17\graalvm-jdk-17.0.9_windows-x64_bin\graalvm-jdk-17.0.9+11.1`，运行 `mvn -v` 验证输出中的 Java version 为 17
- [x] 1.2 创建 `backend/pom.xml`（`spring-boot-starter-parent` 3.x + `java.version=17` + web/validation/test + `spotless-maven-plugin`），运行 `mvn -f backend/pom.xml -q -DskipTests compile` 验证构建可解析
- [x] 1.3 在 `.gitignore` 增加 `target/`、`*.class`、`*.jar`、`*.war`、`.flattened-pom.xml`，用 `git check-ignore -v backend/target/classes` 验证被忽略

## 2. 统一响应与错误契约（api-convention）

- [x] 2.1 创建 `backend/src/test/java/com/learn/app/common/GlobalExceptionHandlerTest.java`，覆盖成功结构、业务异常、未捕获异常、未知路径、参数校验五个场景；同时只写签名占位的 `common/ApiResponse.java`、`common/ErrorCode.java`、`common/BusinessException.java`，运行 `mvn -f backend/pom.xml test -Dtest=GlobalExceptionHandlerTest` 验证为断言失败（RED），把关键失败行记入 `design.md` 验证记录
- [x] 2.2 实现 `common/ApiResponse.java` 与 `common/ErrorCode.java`（`0` 成功、`4xxxx` 客户端、`5xxxx` 服务端），运行同一测试类验证成功结构相关断言转绿
- [x] 2.3 实现 `common/BusinessException.java` 与 `common/GlobalExceptionHandler.java`，运行同一测试类验证业务异常与参数校验断言转绿
- [x] 2.4 实现 `controller/ApiErrorController.java` 接管 `/error` 输出统一响应体，验证未知路径场景断言转绿且响应不含堆栈
- [x] 2.5 追加一个临时抛异常的测试控制器（仅测试作用域），验证 500 响应体不含异常类名与 SQL 片段

## 3. 服务启动与健康检查（service-skeleton）

- [x] 3.1 创建 `backend/src/test/java/com/learn/app/controller/HealthControllerTest.java`，断言 200、`data.status` 为 `UP`、含应用名与版本，运行 `mvn -f backend/pom.xml test -Dtest=HealthControllerTest` 验证 RED 并记录失败行
- [x] 3.2 创建 `backend/src/main/resources/application.yml`（端口 `8081`、应用名与版本支持环境变量覆盖），确认 2.1 已建立的启动类能扫描到控制器，运行 `mvn -f backend/pom.xml test -Dtest=HealthControllerTest` 验证转绿
- [x] 3.3 在 `HealthControllerTest` 增加一个用例验证应用名可被覆盖（通过 `@TestPropertySource` 或等价方式），运行测试确认通过
- [x] 3.4 实现 `config/WebConfig.java` 的 CORS（默认仅允许 `http://localhost:5173`）。启动打包产物（默认端口 `8081`）实测：`Origin: http://localhost:5173` 返回 200 且 `Access-Control-Allow-Origin` 为白名单值；非白名单 `Origin` 返回 403，记录写入 `design.md`
- [x] 3.5 手工验证端口覆盖：设置 `SERVER_PORT=18081` 启动，确认输出 `Tomcat started on port 18081` 且 `/api/health` 返回 200；停止后 `8081` 与 `18081` 均不可达（已验证），默认配置已恢复

## 4. 前端工程与联通（frontend-shell）

- [x] 4.1 创建 `frontend/package.json`、`frontend/vite.config.ts`（含 `/api` → `http://localhost:8081` 代理）、`frontend/tsconfig.json`、`frontend/index.html`，运行 `npm --prefix frontend install` 与 `npm --prefix frontend run build` 验证构建通过
- [x] 4.2 创建 `frontend/src/views/HomeView.spec.ts`，覆盖成功态与不可达态（mock HTTP 层），运行 `npm --prefix frontend run test:unit` 验证 RED 并记录失败行
- [x] 4.3 实现 `frontend/src/api/http.ts`（Axios 实例、响应体解包、错误归一化）与 `frontend/src/api/health.ts`，运行 `npm --prefix frontend run typecheck` 验证类型通过（完整红灯在 4.4 组件实现后转绿）
- [x] 4.4 实现 `frontend/src/App.vue`、`frontend/src/views/HomeView.vue`（状态展示 + 不可达提示 + 重试按钮）与 `frontend/src/main.ts`（挂载 Router/Pinia/Element Plus），运行测试验证全部转绿
- [x] 4.5 用 `Select-String -Path frontend/src -Pattern "localhost:8081"` 验证业务源码中无硬编码后端地址（仅 `vite.config.ts` 命中）
- [x] 4.6 配置 `frontend` 的 `lint`、`typecheck`、`test:unit`、`format:check` 脚本与 `eslint.config.js`，运行 `npm --prefix frontend run lint` 与 `npm --prefix frontend run typecheck` 验证退出码 0

## 5. 门禁接入（quality-gates）

- [x] 5.1 在 `.harness/config.json` 写入 `format`、`lint`、`typecheck`、`test` 四条命令（`mvn -f backend/pom.xml ...` 与 `npm --prefix frontend ...`），运行 `node .harness/gates/check.mjs --only format` 验证退出码 0
- [x] 5.2 运行 `node .harness/gates/check.mjs --only test` 验证前后端测试都被执行且退出码 0
- [x] 5.3 临时把 `JAVA_HOME` 指向 `D:\coder\jdk\java1.8` 后运行 `node .harness/gates/check.mjs --only typecheck`，验证退出码非 0 且输出含 `Detected JDK version 1.8.0-212 ... is not in the allowed range [17,)`（为此在 pom 添加 maven-enforcer 规则与 `maven.compiler.release`），随后恢复 `JAVA_HOME`
- [x] 5.4 运行 `node .harness/gates/check.mjs --fast` 验证输出中不含 test 与 e2e 阶段

## 6. 文档与配置同步

- [x] 6.1 更新 `openspec/config.yaml` 的 `context`，写入 JDK 17 / Spring Boot 3.x / Maven / Vite + Vue 3 + TS 的实际约定，运行 `openspec validate --all --strict` 验证通过
- [x] 6.2 更新 `README.md`：快速开始（`mvn -v` 见 17 → `npm ci` → 两条启动命令 → 门禁）、包根 `com.learn.app` 与「换包名需同步的源码目录 / `package` 声明 / pom 坐标三处」，并统一「技术栈确定后需同步的位置」为四处
- [x] 6.3 更新 `src/README.md` 的同步清单与根 `README.md` 完全一致，逐条比对确认无差异

## 7. 集成校验

- [x] 7.1 在仓库根运行 `node .harness/gates/check.mjs`，验证退出码 0 且汇总中出现 format / lint / typecheck / test 四个阶段
- [x] 7.2 运行 `openspec validate --all --strict`，验证通过
- [x] 7.3 双进程手工联调：后端 8081 + 前端 5173，验证首页显示 `UP`；停止后端后刷新，验证显示不可达提示且不白屏；重启后端点重试验证恢复
- [x] 7.4 打开 `design.md` 的验证记录，确认四个 RED 步骤的失败输出已粘贴且与最终绿灯对应，并自查 `tasks.md` 无遗留未勾选项
- [x] 7.5 把 HTTP 入口统一到 `controller` 包：`ApiErrorController`、`HealthController` 与 `HealthStatus` 迁入，测试同步为 `controller/HealthControllerTest`，删除 `demo` 包；同步 design D10 / D13、`README.md`、`src/README.md`、`openspec/config.yaml` 的包结构描述，运行 `node .harness/gates/check.mjs` 验证 8/8 通过

## Workflow follow-up

- 执行代码评审（Critical / High 问题清零）后，再归档本 change。
- 归档后运行 `openspec validate --all --strict`，确认 `openspec/specs/` 出现四个新能力。
