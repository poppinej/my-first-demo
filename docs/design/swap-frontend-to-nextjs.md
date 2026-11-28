# 设计：前端框架由 Vue 3 + Vite 切换为 Next.js

- 对应变更：`swap-frontend-to-nextjs`（OpenSpec change）
- 状态：已与用户确认方向（整体替换，体验 Next.js 本身）
- 日期：2026-11-28

## 意图与背景

用户希望把脚手架的 `frontend/` 从 Vite + Vue 3 整体替换为 Next.js，动机是借这次脚手架搭建测试 Next.js。因此本设计不选「Next.js 当 SPA 外壳」的迁移方式，而是采用 App Router + Server Component 的惯用写法，让骨架真实体现该框架的工作方式。

现状（变更前的 `frontend/`，仓库 `my-first-demo-front`，内容很少）：

- 健康检查首页（`HomeView.vue`）：展示后端状态、错误提示、重新检查按钮
- Axios 封装（`api/http.ts`）：统一响应体 `{code, message, data}` 解包 + 错误归一化
- `router/`、`stores/app.ts`（仅一个 title 常量）、Vite dev 代理 `/api → 8081`、端口 5173
- 测试：Vitest + `@vue/test-utils`；门禁脚本名 `lint / typecheck / test:unit / format:check`

## 目标与非目标

**Goals**

- 用 Next.js App Router 重建与现状等价的最小骨架：一个服务端渲染的健康检查页 + 统一响应解包 + 可读错误态 + 重试。
- 保持治理层不变形：门禁脚本名不变、`.harness/config.json` 不改、submodule 结构不减。
- 前端业务代码仍不出现后端地址字面量（收敛到环境变量一处）。
- 用 TDD 交付，保留 RED 证据。

**Non-Goals**

- 不改后端任何代码与契约。
- 不做新业务功能、auth、数据库、部署流水线、容器化。
- 不引入第三方 UI 组件库的二次封装层。
- 不做 e2e（门禁 `e2e` 阶段继续保持为空）。

## 约束

- `openspec/specs/frontend-shell/spec.md` 是行为真源，代理相关条款需要随本变更重写，不允许代码先于规格。
- `AGENTS.md` 五阶段工作流、DoD、子仓库提交顺序（子仓库先提交推送 → 顶层再改指针）不可绕开。
- 门禁命令通过 `npm --prefix frontend run <script>` 执行，脚本名必须沿用，否则要改 `.harness/config.json`。
- 本机 Node >= 22.20，满足 Next.js 要求。
- Windows 下 submodule 目录有句柄占用先例，改动应尽量在原目录内进行，避免整体移动目录。

## 方案比较

| 方案                  | 做法                                                                            | 取舍                                                                             | 结论                                             |
| --------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------ |
| A. 最小迁移（SPA 壳） | 全客户端组件 + `next.config.ts` rewrites 代理 `/api`，端口 5173                 | 规格几乎不动、风险最低；但 SSR/RSC 完全没用上，等于 Vite+React 换皮              | 否决：与「测试 Next.js」的动机不符               |
| B. 服务端渲染（采用） | 首页为 async Server Component，服务端 fetch 后端；重试用 Server Action 重新渲染 | 发挥框架核心能力，写法干净；`frontend-shell` 代理条款需重写                      | **采纳**                                         |
| C. BFF 转发层         | 增加 `app/api/health/route.ts` 转发，浏览器仍请求 `/api/health`                 | 保留浏览器侧 `/api` 契约、生产同域友好；但多一层样板，当前只有一个页面，收益不足 | 否决：规模不匹配，后续有部署需求再开 change 引入 |

## 关键决策

### D1. 技术栈：Next.js（App Router）+ React + TypeScript strict + Tailwind CSS

- 移除：`vue`、`vue-router`、`pinia`、`element-plus`、`axios`、`vite`、`@vitejs/plugin-vue`、`vue-tsc`、`@vue/test-utils`、`unplugin-*`。
- 新增：`next`、`react`、`react-dom`（Next 配套版本，实施时取当时最新稳定版并锁定）、`typescript`、`eslint`（`eslint-config-next`）、`prettier`、`vitest`、`@testing-library/react`、`@testing-library/jest-dom`、`jsdom`、`tailwindcss` 及 Next 官方要求的配套包。
- 备选与否决理由：
  - Ant Design：页面只有一个状态卡片和一个按钮，组件库会成为模板长期升级负担；否决。
  - shadcn/ui：需要 Tailwind + 组件生成脚本与一批本地生成代码，对最小骨架偏重；否决。
  - 纯 CSS Modules（零依赖）：可行，但 Tailwind 是 `create-next-app` 默认搭配、扩展成本更低；不采用。

### D2. 数据获取：Server Component 内 `fetch`，地址来自 `BACKEND_URL`

- `app/page.tsx` 为 async Server Component，调用 `lib/api.ts` 的 `getHealth()`。
- `BACKEND_URL` 环境变量，默认 `http://localhost:8081`；地址只出现在 `lib/api.ts` 一处，业务组件不出现字面量。
- `fetch` 使用 `cache: 'no-store'`，保证每次请求反映后端实时状态；设置超时（`AbortSignal.timeout`）。
- 统一响应体解包与错误归一化保留现有语义：`code !== 0` 抛业务错误、网络错误 → 「无法连接到后端服务」、HTTP 错误 → 「请求失败（HTTP xxx）」。
- 备选与否决理由：
  - 保留 axios：服务端场景不需要拦截器与浏览器适配，原生 `fetch` 是 RSC 的标准做法；否决。
  - 客户端组件自行请求、浏览器直连后端：需要 CORS 且丢掉 SSR 收益；否决。

### D3. 重试：客户端按钮 + Server Action

- `components/retry-button.tsx` 为 `'use client'` 组件，点击触发 `app/actions.ts` 中的 Server Action。
- Action 内 `revalidatePath('/')` 触发服务端重新执行页面渲染；加载态由 `useTransition` 提供。
- 备选：`router.refresh()`（同样可行，但行为隐式、不易在 Action 层统一加日志/埋点）；否决。

### D4. 页面结构：服务端渲染错误态，不依赖浏览器捕获

- 后端不可达时 `getHealth()` 抛错，页面在服务端 `try/catch` 后渲染错误卡片（红色提示 + 重试按钮），页面其余结构正常，不出现白屏。
- 保留 `app/error.tsx` 作为兜底（渲染期未预期异常的客户端边界），不承担业务错误展示。
- `app/layout.tsx` 提供 HTML 外壳、`metadata`（标题/描述）与全局样式入口。

### D5. 端口保持 5173

- `dev` 脚本为 `next dev -p 5173`。
- 备选：改用 Next 默认 3000——会让 README、规格、RunPreview 习惯、用户书签四处联动，收益仅为跟随默认值；否决。

### D6. 子仓库原地整体替换

- 在 `my-first-demo-front` 的 `main` 上整体替换前端实现（删除 Vue 文件、新增 Next 结构），保留仓库地址与 git 历史。
- `.gitmodules` 不变；顶层只更新指针。
- 回滚：子仓库 revert 到替换前的 commit，顶层指针回退。

### D7. 测试策略：拆纯函数与客户端组件，服务端组件靠联调验证

- `lib/api.test.ts`：mock 全局 `fetch`，覆盖成功解包、业务错误码、网络错误、HTTP 错误（RED 容易，先写）。
- `components/retry-button.test.tsx`：Testing Library 覆盖渲染、点击调用 Action、pending 态。
- Server Component 整体由手动联调 + `tsc --noEmit` 保障（async RSC 在 Vitest + jsdom 中渲染成本高，不引入 Playwright）。
- 测试运行器沿用 Vitest（配置 `environment: 'jsdom'`），脚本名 `test:unit` 不变。

### D8. 门禁与脚本名不变

| 脚本                      | 命令                                                      | 说明                     |
| ------------------------- | --------------------------------------------------------- | ------------------------ |
| `lint`                    | `next lint` 替代为 `eslint .`（Next 15+ 推荐直接 eslint） | 以实施时版本推荐写法为准 |
| `typecheck`               | `tsc --noEmit`                                            | 保留脚本名               |
| `test:unit`               | `vitest run`                                              | 保留脚本名               |
| `format:check`            | `prettier --check .`                                      | 保留脚本名               |
| `dev` / `build` / `start` | `next dev -p 5173` / `next build` / `next start -p 5173`  | 新增/替换                |

`.harness/config.json` 无需修改。

### D9. 规格变更（frontend-shell 重写）

保留的能力语义：

- 前端可独立启动（只装前端依赖），开发端口 5173。
- 首页展示后端状态；后端不可达时有可读错误提示，可重试恢复。
- 业务代码不含后端地址字面量（改为：地址只在环境变量读取处出现）。

语义变化：

- 删除「开发代理转发 `/api`」条款，替换为「服务端直连后端，地址由 `BACKEND_URL` 提供，默认 `http://localhost:8081`」。
- 错误态由服务端渲染；重试通过页面按钮触发重新请求。

### D10. 文档与治理同步

1. `openspec/config.yaml` → `context` 中 frontend 技术栈描述。
2. `AGENTS.md` → 子仓库表与目录地图中的 frontend 技术栈。
3. `README.md` → 快速开始、技术栈表、端口说明、同步清单。
4. `src/README.md` → 同步清单与根 README 一致。
5. 新增 `docs/decisions/0003-swap-frontend-to-nextjs.md`（ADR：决策、备选、后果）。
6. 本设计文档与变更归档。

## 风险与回滚

- [async Server Component 无法在现有测试栈里低成本单测] → 拆 `lib/api.ts` 纯函数测试 + 手动双进程联调，变更文档记录联调证据。
- [Next.js 版本升级节奏快，`next lint` 已被废弃/改写] → 实施第一步锁定版本，lint 脚本采用该版本 README 的官方推荐；门禁只依赖脚本名。
- [Tailwind 版本差异（v3 vs v4 配置方式）] → 以实施时 `create-next-app` 生成方式为准，不手写旧式配置。
- [服务端 fetch 不走 CORS，浏览器直连调试仍需要后端白名单] → 后端 CORS 配置不动，规格不再要求代理；README 说明服务端直连语义。
- [Windows 下 node_modules 句柄导致无法整体删目录] → 原地替换文件内容（先删 src 下 Vue 文件），依赖目录在提交前清理。
- [替换后忘记同步文档/规格] → DoD 清单 + 门禁 `openspec validate`；本设计 D10 作为核对表。
- 回滚方式：子仓库 `git revert` 替换提交并回退顶层指针；规格通过 OpenSpec change 反向修正，不直接改 `openspec/specs/`。

## 兼容性影响

- 前端开发者的启动命令仍是 `npm --prefix frontend run dev`，端口仍是 5173。
- 浏览器不再请求 `/api/*`；依赖「打开 DevTools 能看到 /api/health」的文档与习惯需要更新。
- 后端零改动；其 CORS 白名单保留，用于浏览器直连调试场景。
- 门禁从「Vue 工具链」切换为「Next 工具链」，首次运行前需 `npm --prefix frontend ci`。

## 实施顺序（概要）

1. 子仓库内建立 Next 骨架（layout / page / lib/api / components / actions / 测试配置）。
2. 先写 `lib/api.test.ts` 与 `retry-button.test.tsx`，确认 RED，再实现转 GREEN。
3. 运行 `node .harness/gates/check.mjs` 全绿。
4. 双进程联调：后端 8081 + 前端 5173，验证状态、错误态与重试。
5. 更新 D10 所列文档、新增 ADR。
6. 子仓库提交推送 → 顶层更新指针 → 归档 change。

详细任务拆分见提案阶段的 `tasks.md`。
