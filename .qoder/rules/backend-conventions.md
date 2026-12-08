---
trigger: always_on
---

# 后端约定（实施时按此写）

真源：`openspec/specs/api-convention/spec.md`、`openspec/specs/database-convention/spec.md`、ADR-0004、ADR-0009。
与 spec 冲突时以 spec 为准，并提 change 修正本文件。流程问题以 `AGENTS.md` 为准，本文件不复述流程。

## 开工前 3 问

1. 这段代码是 HTTP 入口（`controller/`）、业务逻辑（`service/`）还是数据访问（`repository/`）？三层职责不混。
   `auth.*` 是历史豁免区，**不再往里加文件**（ADR-0009，状态暂定）；包结构要改，先改 ADR 再改代码。
2. 新增或改动接口？→ 先跑 `ApiContractSnapshotTest` 看快照怎么变，再动 controller。
3. 需要新表？→ 先在 `entity/` 建继承 `BaseEntity` 的实体并写迁移，不要先写实体再补表。

## 写代码时（红线）

- `[门禁]` Controller 只做「绑定 + `@Valid` + 委派」，成功返回 `ApiResponse.ok(data)`；业务失败抛 `BusinessException(ErrorCode.X)`，不要自己拼 `code != 0` 的正常响应。
  守护：`ApiContractSnapshotTest`、`GlobalExceptionHandlerTest`。
- `[门禁]` 时间一律注入 `Clock`；`src/main` 里 `Instant.now()` 当前是 0 处，保持 0。
- `[门禁]` 64 位标识对外是字符串（`OpsCardDTO` 的 `id` 就是 `String`），不要改成 `long` / `Long`。
- `[自觉]` 新增或修改 `ErrorCode` 时，`code` 前三位必须等于对应 HTTP 状态，不同状态不得共用段位；既有码的映射由 `GlobalExceptionHandlerTest` 覆盖，新码没有。
- `[自觉]` DTO 用 `record`，放 `dto/`（既有 `controller/*DTO` 不迁移）；实体绝不直接出网关，参照 `AuthUser` → `AuthUserResponse`。
- `[自觉]` 服务层不接 `HttpServletRequest`、不返回 `ResponseEntity`；HTTP 细节留在 controller。
- `[自觉]` 依赖通过构造器注入，字段上不用 `@Autowired`。

## 提交前

- `mvn -f backend/pom.xml -q spotless:check`
- `mvn -f backend/pom.xml test`（含 `ApiContractSnapshotTest`）
- 接口形状变了：重新生成 `docs/api/openapi.json` 与前端 `lib/api-schema.d.ts`，否则 api-contract 门禁会红
