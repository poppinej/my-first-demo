# Design

## Context

动机见 `proposal.md` 的 Why；探索阶段的完整讨论见 `docs/design/swap-frontend-to-nextjs.md`。影响本设计的现状与约束：

- 变更前 `frontend/`（submodule `my-first-demo-front`）只有健康检查首页、Axios 封装、Vue Router、一个只含常量的 Pinia store，以及 Vite dev 代理；行为真源是 `openspec/specs/frontend-shell/spec.md`。
- 门禁通过 `npm --prefix frontend run <script>` 执行，脚本名为 `lint / typecheck / test:unit / format:check`；`.harness/config.json` 不应因本次变更而改动。
- 子仓库提交顺序固定：子仓库提交并推送 → 顶层更新指针；旧实现留在子仓库 git 历史中可回退。
- 本机 Node >= 22.20，满足 Next.js 运行要求。
- 后端零改动；其 CORS 白名单保留，用于浏览器手工直连调试。

## Goals / Non-Goals

**Goals:**

- 用 Next.js App Router 的惯用写法重建最小前端骨架：async Server Component 获取数据、服务端渲染错误态、Server Action 重试。
- 统一响应体解包与错误归一化的可观察语义与 Vue 版本保持一致。
- 门禁脚本名与执行方式不变，DoD 可被现有门禁客观验证。

**Non-Goals:**

- 不提供第三方 UI 组件库或全局状态库的替代封装。
- 不引入 BFF、鉴权、数据缓存层、部署配置。
- 不迁移任何业务页面（当前不存在）。

## Decisions

### D1. 技术栈：Next.js App Router + React + TS strict + Tailwind CSS

移除 Vue 全家桶（`vue`、`vue-router`、`pinia`、`element-plus`、`axios`、`vite`、`vue-tsc`、`@vue/test-utils`、`unplugin-*`）；新增 `next`、`react`、`react-dom`、`tailwindcss`、`vitest`、`@testing-library/react`、`@testing-library/jest-dom`、`jsdom`。

- 否决 Ant Design / shadcn/ui：当前只有一个状态卡片和一个按钮，组件库会变成模板的长期升级负担。
- 否决纯 CSS Modules：可行但扩展性弱于 Tailwind，而 Tailwind 是 Next 脚手架的默认搭配。

### D2. 数据获取在服务端完成

`app/page.tsx` 为 async Server Component，调用 `lib/api.ts` 的 `getHealth()`；`fetch` 使用 `cache: 'no-store'` 与 `AbortSignal.timeout`，保证状态实时且不会无限等待。

- 否决保留 axios：服务端场景不需要拦截器与浏览器适配，原生 `fetch` 是 RSC 标准做法。
- 否决浏览器直连后端：需要额外 CORS 约束，且丢失服务端渲染收益。

### D3. 后端地址只出现在一处

`BACKEND_URL` 环境变量，默认 `http://localhost:8081`，默认值定义在 `lib/api.ts` 顶部；其余代码通过该模块访问。`.env.example` 提供示例值，`.env.local` 不入库。

### D4. 重试使用客户端按钮 + Server Action

`components/retry-button.tsx` 为 `'use client'`，通过 `useTransition` 展示 pending 态并调用 `app/actions.ts` 中的 Server Action；Action 内 `revalidatePath('/')` 触发服务端重新渲染。

- 否决 `router.refresh()`：行为隐式，后续在 Action 层统一埋点或加日志时需要再改结构。

### D5. 错误态由服务端渲染，另有 error.tsx 兜底

`getHealth()` 失败时页面 `try/catch` 后渲染错误卡片与重试按钮；`app/error.tsx` 只处理渲染期未预期异常，不承担业务错误展示。

### D6. 端口保持 5173

`dev` 为 `next dev -p 5173`，`start` 为 `next start -p 5173`。

- 否决改用默认 3000：会连带修改 README、规格与使用习惯，收益仅为跟随默认值。

### D7. 测试策略：纯函数 + 客户端组件，服务端组件靠联调

- `lib/api.test.ts`：mock 全局 `fetch`，覆盖成功解包、业务错误码、网络错误、HTTP 错误与非 JSON 响应。
- `components/retry-button.test.tsx`：Testing Library 覆盖渲染、点击触发 Action、pending 态。
- Server Component 整体由 `tsc --noEmit` 与双进程手动联调保障；不引入 Playwright。
- 否决为 async RSC 搭建专门的测试渲染管线：成本高于收益，且行为已由场景级联调覆盖。

### D8. 门禁脚本名不变，执行方式不改

| 脚本                      | 命令                                                     |
| ------------------------- | -------------------------------------------------------- |
| `lint`                    | `eslint .`（以锁定版本的 Next 官方推荐为准）             |
| `typecheck`               | `tsc --noEmit`                                           |
| `test:unit`               | `vitest run`                                             |
| `format:check`            | `prettier --check .`                                     |
| `dev` / `build` / `start` | `next dev -p 5173` / `next build` / `next start -p 5173` |

### D9. 子仓库原地整体替换

在 `my-first-demo-front` 的 `main` 上删除 Vue 实现、建立 Next 结构并提交；仓库地址、分支与 `.gitmodules` 不变，顶层只更新指针。

- 否决新建仓库：会丢失历史与地址，且需要改 `.gitmodules` 与文档多处。

### D10. Next.js / Tailwind 版本在实施第一步锁定

取当时最新稳定版并写入 `package-lock.json`；`next lint` 是否可用、Tailwind 的配置形式以该版本 `create-next-app` 生成结果为准。门禁只依赖脚本名，不依赖具体版本行为。

## Risks / Trade-offs

- [async Server Component 难以低成本单测] → 拆出 `lib/api.ts` 纯函数测试，RSC 由联调与类型检查覆盖。
- [Next.js 版本差异导致 lint / Tailwind 配置写法变化] → 实施第一步锁定版本，按该版本官方脚手架生成，不手写旧式配置。
- [服务端 fetch 绕过 CORS，浏览器直连调试行为与文档不一致] → README 明确服务端直连语义；后端 CORS 配置保持不动。
- [Windows 下 `node_modules` 句柄导致目录删除失败] → 原地替换文件，依赖目录在提交前清理；必要时停止 dev server 再操作。
- [规格与实现脱节] → delta spec 先于实现提交，归档时由 OpenSpec 合并；门禁含 `openspec validate --all --strict`。
- [文档漏同步（config.yaml / AGENTS.md / README / src/README.md）] → 任务清单逐项列出，DoD 核对。

## Migration Plan

1. 子仓库内搭建 Next 骨架，先写测试（RED）再实现（GREEN）。
2. 本地双进程联调：后端 8081 + 前端 5173，验证状态、错误态与重试。
3. 跑 `node .harness/gates/check.mjs` 与 `openspec validate --all --strict`。
4. 子仓库提交并推送 `main` → 顶层 `git add frontend` 更新指针 → 顶层提交治理文件。
5. 归档 change。

**回滚**：子仓库 `git revert` 替换提交并推送，顶层指针回退到替换前的 commit；规格随 change 反向修正，不直接手改 `openspec/specs/`。

## 验证记录（RED 证据存放处）

### RED 步骤 1 — lib/api.test.ts（任务 2.1）

```
$ npm --prefix frontend run test:unit
 ❯ lib/api.test.ts (0 test)
FAIL lib/api.test.ts
Error: Failed to resolve import "./api" from "lib/api.test.ts". Does the file exist?
 Test Files  2 failed (2) / Tests  no tests / EXIT=1
```

### RED 步骤 2 — retry-button.test.tsx（任务 2.2）

```
FAIL components/retry-button.test.tsx
Error: Failed to resolve import "./retry-button" from "components/retry-button.test.tsx". Does the file exist?
EXIT=1
```

### 构建与联调验证（任务 3.3-3.4、4.1-4.3）

- `npm --prefix frontend run typecheck` 通过（strict，无输出）。
- `npm --prefix frontend run build` 通过：Next.js 16.4.6（Turbopack）编译成功，路由 `/` 为动态渲染（ƒ），`/_not-found` 静态。
- `npm --prefix frontend run dev` 就绪于 <http://localhost:5173>。
- 后端就绪：`GET /api/health` → `{"code":0,"message":"ok","data":{"status":"UP","app":"learn-app","version":"0.0.1-SNAPSHOT"}}`。
- 4.1 服务端渲染：`GET http://localhost:5173` 返回 200，初始 HTML 即含 `>UP<`、`learn-app`、`0.0.1-SNAPSHOT`，不含「后端不可达」。
- 4.2 错误态与恢复：停止后端后请求首页仍返回 200，初始 HTML 含「后端不可达」与「重新检查」；重启后端后在浏览器中点击「重新检查」，页面更新为「服务状态：UP」「应用：learn-app」「版本：0.0.1-SNAPSHOT」，错误卡片消失（Server Action + `revalidatePath('/')` 生效）。
- 4.3 地址字面量：`http://localhost:8081` 仅出现在 `frontend/lib/api.ts` 默认值、`frontend/.env.example` 与 `frontend/README.md` 说明中；`app/` 与 `components/` 不含该字面量。本机 `rg` 不在 PATH，改用编辑器内置搜索（语义等价）执行。

### 提交与推送状态（2026-11-28）

- 子仓库 `frontend` 本地提交：`e1b2fc5`（refactor: frontend switch from Vite+Vue 3 to Next.js SSR），内容为 35 个文件的栈替换。
- 顶层本地提交：`a2afa49`（docs(spec): adopt Next.js frontend and drop the todo-list change）；`git submodule status` 中 `frontend` 指向 `e1b2fc5`，两个仓库工作区均干净。
- **推送未完成**：`git -C frontend push origin main` 在本机网络下失败，错误为 `OpenSSL SSL_read: Connection was reset, errno 10054` 与 `Failed to connect to github.com port 443: Timed out`。任务 7.1 的「推送到 main」因此保持未勾选；网络恢复后按顺序重试：`git -C frontend push origin main`，再 `git push origin main`。

## Open Questions

- Next.js 精确版本在实施第一步锁定（取当时最新稳定版），不影响规格与任务拆分。
- 是否额外提供 `npm run preview` 等价脚本，可在实施时按需补充，不影响能力边界。

### 实施记录（2026-11-28 锁定版本）

`next` 16.4.6、`react` / `react-dom` 19.3.1、`@types/react` 19.3.3、`@types/react-dom` 19.3.0、`@types/node` 26.6.11、`typescript` 6.0.3、`tailwindcss` 4.3.5（配 `@tailwindcss/postcss` 4.3.5）、`eslint` 9.39.5、`eslint-config-next` 16.4.6、`prettier` 3.10.1、`vitest` 5.1.2、`@vitejs/plugin-react` 6.3.0、`@testing-library/react` 16.3.3、`@testing-library/jest-dom` 8.0.0、`jsdom` 31.0.1。

版本取舍说明：最初锁定 `typescript` 7.0.2 与 `eslint` 10.16.0，与 `typescript-eslint`（peer `<6.1.0`）及 `eslint-config-next`（peer `^9`）冲突，故降级为 `typescript` 6.0.3、`eslint` 9.39.5；`@vitejs/plugin-react` 用于 Vitest 的 JSX 转换（Vite 8 的 `esbuild.jsx` 选项已不再暴露）。
