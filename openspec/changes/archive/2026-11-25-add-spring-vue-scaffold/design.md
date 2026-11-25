# Design

## Context

见 `proposal.md` 的 Why。当前需要额外说明的约束：

- 仓库已有 OpenSpec + Harness + Skills 三层，但 `src/` 为空，`openspec/specs/` 为空，`.harness/config.json` 的 `format / lint / typecheck / test / e2e` 全是空数组。
- 门禁执行器 `.harness/gates/check.mjs` 把 `cwd` 固定为仓库根，且每个门禁项只接受命令字符串，不支持 `cwd` 或 `env`。
- 本机 `JAVA_HOME` 指向 `D:\coder\jdk\java1.8`，Maven 3.6.3 因此绑定 Java 8；JDK 17 已安装在 `D:\coder\jdk\17\graalvm-jdk-17.0.9_windows-x64_bin\graalvm-jdk-17.0.9+11.1`。
- `.gitignore` 只有 Node 与编辑器条目，没有 Java 构建产物。
- `README.md` 与 `src/README.md` 关于「技术栈确定后需同步的位置」说法不一致。

## Goals / Non-Goals

**Goals:**

- 克隆后只装依赖、不装数据库即可让前后端各自启动并互通。
- 每个横切能力（统一响应、异常、CORS、示例接口）是独立目录，删除目录 + 删除配置即可完全退出。
- 门禁一条命令同时覆盖后端与前端，失败可定位。
- 让后续业务能力可以「只加 feature 目录」的方式扩展，不需要改骨架。

**Non-Goals:**

- 不追求生产级部署形态（反向代理、容器、配置中心）。
- 不提供业务通用抽象（分页、审计、多租户、RBAC）。
- 不为未来可能的技术替换预留抽象层（例如自研 ORM/HTTP 封装）。

## Decisions

### D1. 前后端分离、单仓库、两个并列目录

`backend/` 与 `frontend/` 同级，各自独立构建、独立启动。

- 备选：Spring Boot 单体渲染模板（Thymeleaf）——被否决，用户要求的形态是前后端分离，模板引擎会把前端能力限制在服务端渲染。
- 备选：两个独立仓库——被否决，脚手架要「一次克隆全拿到」，双仓会让版本对齐与新人上手成本翻倍。

### D2. JDK 17 + Spring Boot 3.x

- 备选：JDK 8 + Spring Boot 2.7.18——被否决，2.7 的 OSS 维护已结束，且 2.7 到 3.x 的 `javax`→`jakarta` 迁移会让所有使用者的第一次升级变成大工程。
- 备选：JDK 21——被否决，本机现成可用的最高版本是 17，脚手架不应要求使用者先升级环境。

### D3. Maven 单模块 + BOM 统一版本

`backend/pom.xml` 中通过 `dependencyManagement` 引入 `spring-boot-dependencies`，所有依赖不写版本号；插件版本由 BOM 或属性集中管理。

Maven 坐标固定为 `com.learn:backend:0.0.1-SNAPSHOT`，Java 包根为 `com.learn.app`；包名不跟随 artifactId 命名。

- 备选：Maven 多模块（`api` / `service` / `web`）——被否决，脚手架阶段拆分只增加上手成本，且拆错的代价（模块间依赖回流）远高于后拆的代价。
- 备选：Gradle——被否决，用户明确要求 Maven。

### D4. 统一响应体为 `{code, message, data}`，错误码用枚举

- 备选：RFC 9457 `ProblemDetail`——被否决，前端需要按 `content-type` 与字段结构分两种解析路径，且国内团队与 Element Plus 表单错误展示普遍按 `code` 分支；若要切换，`ApiResponse` 是唯一改动点。
- 错误码分段：`0` 成功、`4xxxx` 客户端、`5xxxx` 服务端。`traceId` 字段暂不加，避免引入请求上下文机制。

### D5. 未知路径的 404 用自定义错误控制器统一，不关闭静态资源映射

Spring Boot 3 默认把未匹配请求交给 `/error` 处理，返回 HTML 或非统一结构。方案是提供一个实现了错误控制器的组件，把 `/error` 输出替换为统一响应体。

- 备选：`spring.mvc.throw-exception-if-no-handler-found=true` + `spring.web.resources.add-mappings=false`——被否决，关闭静态资源映射会影响后续任何静态文件服务，副作用太大。

### D6. CORS 仅在开发期放开前端端口

允许来源写进配置项（默认只含 `http://localhost:5173`），不写 `*`，不放开凭证。

- 备选：完全不配 CORS、只依赖 Vite 代理——被否决，使用者在浏览器里直接调试接口时会立刻遇到跨域；代理与 CORS 是两层保险。

### D7. 前端采用 Vite + TS strict + Router + Pinia + Axios + Element Plus（按需引入）

- 备选：Element Plus 全量引入——被否决为主方案（增大首屏体积），但作为**降级方案**保留：若按需引入插件与当前 Vite 版本不兼容，允许改全量引入并在 `design.md` 追加记录，不阻塞上线。
- 备选：不用 Pinia——被否决，脚手架若不提供状态容器，使用者第一件事就是自己装一个，反而增加分叉。
- Axios 封装只做三件事：基础路径、响应体解包、错误归一化；不做重试、不做队列、不做并发控制。

### D8. 门禁不修改执行器，用参数进入子目录

门禁命令固定为 `mvn -f backend/pom.xml ...` 与 `npm --prefix frontend run ...`；JDK 17 作为**环境前提**写进 README 与任务验收，不写进 `config.json`。

- 备选：扩展 `check.mjs` 支持 `{command, cwd, env}`——被否决，为一次脚手架引入执行器改造，会让门禁本身成为待测对象；且 `env` 里一旦出现本机绝对路径，就等于提交了只在一台机器有效的配置。
- 备选：包装脚本内 `set JAVA_HOME=<绝对路径>`——被否决，同上，机器相关值不入库。

### D9. 测试策略：后端两个测试类 + 前端一个组件测试

- 后端：`HealthControllerTest`（端到端走 MockMvc，覆盖成功与 404）、`GlobalExceptionHandlerTest`（覆盖受控异常、未捕获异常、参数校验）。
- 前端：`HomeView.spec.ts`（覆盖成功态与不可达态，HTTP 层用 mock）。
- 备选：只写 e2e——被否决，e2e 需要两个真实进程，会让门禁从秒级变成分钟级，且不稳定。
- 备选：健康检查用 actuator——被否决，会额外暴露管理端点，而本能力只需要一个固定路径的探针；如果将来要指标与就绪探针，再单独开 change 引入。

### D10. 示例业务代码整体可删

`controller/HealthController` + `controller/HealthStatus`（健康检查）与 `views/HomeView.vue` 是唯一与业务沾边的代码，删除它们不影响 `common/`、`config/`、`controller/ApiErrorController` 与代理配置。包根固定为 `com.learn.app`，不再使用保留示例域名，因此无需在接手时改名。

### D11. 后端默认端口取 8081

本机 `127.0.0.1:8080` 已被 Steam 的 `steamwebhelper.exe` 监听，默认端口用 `8080` 会让脚手架在本机开箱即用失败（`Port 8080 was already in use`）。因此后端默认端口统一为 `8081`：`application.yml`、Vite 代理、spec、README 同源。

- 仍保留 `SERVER_PORT` 覆盖能力，换端口不需要改代码。
- 否决方案：保持 `8080` 并依赖使用者手工避让——会让「克隆后两条命令就能跑」的前提不成立；也不采用 18080 这类非常用端口，避免使用者每次都要记特殊值。

### D12. 门禁必须真实编译，并显式校验 JDK

实施中发现一个假通过：`target/classes` 已是 JDK 17 产物时，`mvn compile` 因增量编译跳过 javac，即使用 `JAVA_HOME` 指向 JDK 8 也会返回 0，直接违背 quality-gates 中「JDK 版本不满足时必须失败」。因此：

- `typecheck` 阶段的后端命令改为 `mvn -f backend/pom.xml -q -DskipTests clean compile`，强制全量编译。
- `backend/pom.xml` 增加 `maven-enforcer-plugin`（`requireJavaVersion [17,)`）与 `maven.compiler.release=17`，让失败直接输出 `Detected JDK version 1.8.0-212 ... is not in the allowed range [17,)`。
- 否决方案：只在 README 写「请用 17」——无法被门禁客观验证；也无法在不修改 `check.mjs` 的前提下从环境变量层保证。

### D13. HTTP 入口统一放在 controller 包

所有对外的 HTTP 入口（`@RestController` / `@Controller`）都放在 `com.learn.app.controller`：配置类留在 `config`，统一响应与异常处理留在 `common`。健康检查的载荷 `HealthStatus` 与控制器同包，随示例一起删除。

- 备选：按业务垂直切片分包（如 `demo/` 内同时放控制器与载荷）——被否决：脚手架只有一条示例切片，垂直分包会让「控制器该放哪」没有统一答案；后续规模变大若确需垂直切分，届时改包的成本低于现在给接手者一个错误默认。
- 备选：只把框架级的 `ApiErrorController` 移出 `config`——被否决：同一个项目里出现「控制器分散在两个包」的状态，约定形同虚设。

## Risks / Trade-offs

- [JDK 切换被遗忘，门禁报编译错误但看不出原因] → README 快速开始第一步写 `mvn -v` 校验；门禁失败输出本身包含版本不满足的编译错误，任务里安排一次「故意用 JDK 8 跑」的反向验证。
- [前端首次安装依赖慢，门禁首次跑像卡住] → `package-lock.json` 提交入库；README 说明首次需 `npm ci`；不把 `npm ci` 放进门禁（否则每次门禁都联网）。
- [Element Plus 按需引入插件与 Vite 版本不兼容] → 降级为全量引入，记录在本文档 Decisions；不影响 spec 中的任何行为。
- [Maven 3.6.3 与新插件（spotless / compiler）兼容性] → 若插件要求更高 Maven，升级到 3.9.x 并写入 README 前提。
- [统一错误控制器与后续引入的接口文档/安全框架冲突] → 统一错误输出只有一个入口（错误控制器 + 全局异常处理），后续框架接入时以「是否绕过统一响应」为评审点。
- [接手者若仍要换包名，容易漏改 pom 坐标或测试目录路径] → README 的改名步骤只列三处（源码目录、`package` 声明、pom 坐标），改完立刻用 `mvn -f backend/pom.xml -q -DskipTests compile` 暴露遗漏。
- [门禁变严导致使用者第一次提交就红灯] → 这是预期效果；README 明确「先 `npm ci`、再确认为 JDK 17、最后跑门禁」。
- [本机 8080 被其它程序占用，脚手架默认端口无法启动] → 已实测：本机 `127.0.0.1:8080` 由 Steam 的 `steamwebhelper.exe` 监听，默认启动会报 `Port 8080 was already in use`。因此默认端口改为 `8081`（D11），spec / 代理 / README 同源；若目标机器 `8081` 也被占用，用 `SERVER_PORT` 覆盖。

## Migration Plan

- **上线步骤**：无灰度、无数据迁移。合并后在干净环境按 README 三步验证：`mvn -v` 见 17 → `npm ci` → `node .harness/gates/check.mjs`。
- **回滚方式**：本次全部为新增目录与 5 个文件的小幅修改（`.harness/config.json`、`.gitignore`、`README.md`、`src/README.md`、`openspec/config.yaml`）。回滚即 `git revert` 该 change 的提交，删除 `backend/` 与 `frontend/` 即可回到「只有流程骨架」的状态。
- **兼容性影响**：门禁从「只校验规格」变为「同时校验代码」。任何未安装前端依赖或未切换 JDK 的环境会从绿灯变红灯；这是有意的行为变更，需要在团队内同步。

## 验证记录（RED 证据存放处）

按 TDD 顺序执行，先失败后通过，失败输出摘要记录在本节，供 `verification-before-completion` 与代码评审核对：

| 步骤 | 命令 | 预期 RED 现象 |
| --- | --- | --- |
| 1 | `mvn -f backend/pom.xml test -Dtest=HealthControllerTest` | 编译失败或 404，因为控制器与统一响应尚未实现 |
| 2 | `mvn -f backend/pom.xml test -Dtest=GlobalExceptionHandlerTest` | 断言失败：错误体结构不匹配 |
| 3 | `npm --prefix frontend run test:unit` | `HomeView.spec.ts` 失败：组件与请求封装尚不存在 |
| 4 | `node .harness/gates/check.mjs`（JDK 8 下） | 门禁在 typecheck 阶段非 0 退出 |

实施时把每步的关键失败行粘贴到本节下方，不写入 `tasks.md`。

> 步骤 4 的实际执行与计划不同：门禁配置是在代码就绪后才接入的，首次运行直接绿灯，没有产生「代码未就绪」的 RED。为避免造假，本节记录的是**反向验证**（用 JDK 8 让门禁失败），它同时暴露并修复了一个真实缺陷（见 D12）。

### RED 步骤 1 — GlobalExceptionHandlerTest（任务 2.1）

```
Tests run: 5, Failures: 2, Errors: 3, Skipped: 0
- successUsesUnifiedStructure          ServletException: ApiResponse.ok 尚未实现
- businessExceptionMapsToStatusAndCode ServletException: BusinessException: 名称不合法
- unexpectedExceptionReturnsInternalError IllegalStateException: boom（未被统一处理）
- unknownPathReturnsUnifiedBody        AssertionError: Content type not set
- validationFailureListsField          AssertionError: No value at JSON path "$.code"
```

### RED 步骤 2 — HealthControllerTest（任务 3.1）

```
Tests run: 1, Failures: 1, Errors: 0
- healthReturnsUp  AssertionError: Status expected:<200> but was:<404>
```

### 实测记录 — CORS 与端口覆盖（任务 3.4 / 3.5）

端口决策见 D11：本机 `127.0.0.1:8080` 被 `steamwebhelper.exe`（PID 2324）监听，后端默认改为 `8081`。

```
# 3.4 CORS（默认配置，监听 8081）
GET http://localhost:8081/api/health  Origin: http://localhost:5173
→ 200  Access-Control-Allow-Origin: http://localhost:5173
→ {"code":0,"message":"ok","data":{"status":"UP","app":"learn-app","version":"0.0.1-SNAPSHOT"}}
GET 同一地址  Origin: http://evil.example
→ 403（白名单外来源被拒绝）

# 3.5 端口覆盖（环境变量，不用命令行参数）
$env:SERVER_PORT=18081 → Tomcat started on port 18081，GET /api/health 返回 200
停止后 Test-NetConnection 127.0.0.1:8081 / 18081 均为 False（已释放）

# 改端口前的环境事实
默认 8080 启动 → Web server failed to start. Port 8080 was already in use.
```

结论：CORS 白名单、默认端口 8081、`SERVER_PORT` 覆盖均按设计工作。

### RED 步骤 3 — HomeView.spec.ts（任务 4.2）

```
$ npm --prefix frontend run test:unit
Error: Failed to resolve import "./HomeView.vue" from "src/views/HomeView.spec.ts". Does the file exist?
 Test Files  1 failed (1)
      Tests  no tests
EXIT=1
```

此时组件与 `api/health` 均未实现，测试在解析阶段就失败，符合预期。

### 反向验证 — 门禁必须能失败（任务 5.3，对应 RED 步骤 4）

```
$env:JAVA_HOME=D:\coder\jdk\java1.8; node .harness/gates/check.mjs --only typecheck
[ERROR] Rule 0: org.apache.maven.enforcer.rules.version.RequireJavaVersion failed with message:
[ERROR] Detected JDK version 1.8.0-212 (JAVA_HOME=D:\coder\jdk\java1.8\jre) is not in the allowed range [17,).
[gate] ✖ typecheck 失败（exit 1）→ 通过 0/1
EXIT=1
恢复 JAVA_HOME=17 后同命令通过 2/2
```

首次尝试（未加 `clean`）时同一命令在 JDK 8 下竟然通过，因为增量编译跳过了 javac；修复见 D12。

### 双进程联调（任务 7.3）

```
后端 8081（java -jar）+ 前端 5173（vite dev）
- 首页：Learn App 脚手架 / 服务状态 UP / learn-app / 0.0.1-SNAPSHOT / 重新检查按钮
- 代理：GET http://localhost:5173/api/health → 200 {"code":0,...,"status":"UP"}
- 停止后端后刷新：显示「后端不可达：请求失败（HTTP 502）」，标题仍在，无白屏，无 JS 异常
- 重启后端后刷新并点「重新检查」：恢复 UP，错误提示消失
- 收尾：8081 / 5173 均不可达
```

### 全量门禁与规格校验（任务 7.1 / 7.2）

```
node .harness/gates/check.mjs
[gate] 执行阶段：openspec → format → lint → typecheck → test
[gate] 通过 8/8；后端 Tests run: 9, Failures: 0；前端 Test Files 1 passed
EXIT=0

openspec validate --all --strict --no-interactive
✓ change/add-spring-vue-scaffold — Totals: 1 passed, 0 failed
```

### 包结构归位 — controller 包（任务 7.5）

```
迁移前：main 下 common / config(含 ApiErrorController) / demo(HealthController, HealthStatus)
迁移后：main 下 common / config(仅 WebConfig) / controller(ApiErrorController, HealthController, HealthStatus)
          test 下 common / controller(HealthControllerTest) / support

mvn -f backend/pom.xml clean test → Tests run: 9, Failures: 0, BUILD SUCCESS
node .harness/gates/check.mjs → 通过 8/8，EXIT=0
```

空目录 `main/.../demo` 与 `test/.../demo` 已一并删除；包路径变更同步到 `tasks.md` 2.4 / 3.1 与 `README.md`、`src/README.md`、`openspec/config.yaml`。

## Open Questions

- Spring Boot 的精确小版本在实施第一步锁定（取当时最新稳定版），不影响本设计。
- 是否额外提供 `mvnw` / `npm run` 简写脚本，可在实施时按需补充，不影响能力边界。
