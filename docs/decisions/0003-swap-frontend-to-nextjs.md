# ADR-0003：前端从 Vite + Vue 3 切换为 Next.js

- 状态：已采纳
- 日期：2026-11-28
- 决策者：项目维护者 + AI 编码代理

## 背景

`frontend/` 子仓库最初是 Vite + Vue 3 + TypeScript 单页应用：开发服务器在 5173，通过 Vite 的 `/api` 代理把请求转发到后端 8081，页面在浏览器里用 Axios 取数。

本次的动机不是「Vue 不够用」，而是**借脚手架体验 Next.js 本身**：项目同时承担教学与模板复用两个角色，前端技术栈需要与目标框架一致。当前脚手架只有首页健康检查与统一响应解包，改动面最小；越晚切换，需要迁移的页面、状态与路由越多。

## 决策

把 `frontend/` 的 Vue 栈**整体替换**为 Next.js（App Router）+ React + TypeScript（strict）+ Tailwind CSS，并按服务端渲染（RSC）方式组织：

- 首页是 async Server Component：在服务端直接 `fetch` 后端 `/api/health`，HTML 中直接包含状态；不再有 `/api` 开发代理
- 后端地址只在一处读取：`lib/api.ts` 的 `BACKEND_URL`（`process.env.BACKEND_URL ?? 'http://localhost:8081'`），业务代码不出现地址字面量
- 保留统一响应体 `{code, message, data}` 的解包与错误归一化（网络错误、HTTP 错误、非 JSON 响应）
- 后端不可达时页面自身渲染可读错误卡片；「重新检查」是客户端按钮触发 Server Action（`revalidatePath('/')`），由服务端重新取数
- `app/error.tsx` 作为渲染期未预期异常的兜底边界
- 脚本名保持不变（`dev / build / lint / typecheck / test:unit / format:check`），开发与生产端口仍为 5173，`.harness/config.json` 无需修改
- 单元测试：Vitest + Testing Library，测试文件与被测代码同目录（`*.test.ts` / `*.test.tsx`）
- 版本锁定：`next` 16.4.6、`react` / `react-dom` 19.3.1、`typescript` 6.0.3、`eslint` 9.39.5、`tailwindcss` 4.3.5、`vitest` 5.1.2

## 备选方案与取舍

| 方案 | 优点 | 代价 | 为什么未采纳 |
| --- | --- | --- | --- |
| A. 最小迁移：把 Next 当 SPA 外壳（`'use client'` + 客户端取数） | 改动最少，页面结构可照搬 Vue 组件 | 没有用上 RSC / Server Action，等于只换了打包器；「体验框架」的目标落空 | 与决策动机冲突 |
| B. 服务端渲染（本决策） | 首页 HTML 自带数据，刷新即可恢复；错误态与重试逻辑清晰；Server Action 省掉独立 API 层 | 后端地址只存在于服务端，浏览器无法直接调用后端；首屏依赖后端可用性 | — |
| C. BFF 转发层（Next Route Handler 代理后端） | 浏览器仍可直连同源 `/api/*`，前端可保留客户端取数 | 多一层转发与一份接口清单，脚手架规模翻倍；当前只有一个健康检查接口 | 收益不足以抵消复杂度 |

被否决的两个方案都不是「技术上行不通」，而是**与「用脚手架体验 Next.js」这一动机不匹配**（A），或**在只有一个接口时属于过度设计**（C）。

## 后果

**正面**

- 首页 HTML 直接包含后端状态，无需等待客户端 JS 即可读到结果
- 后端地址单点收敛在 `lib/api.ts`，页面与组件不再出现地址字面量
- 删除 Vue Router / Pinia / Axios / Element Plus 四个依赖，依赖面收窄
- 脚本名与端口不变，门禁与文档的命令无需重写

**负面 / 需要承担的代价**

- 后端地址只在服务端可见：以后若需要浏览器直连后端，必须显式引入 Route Handler 或改为客户端取数
- 首屏渲染与后端可用性耦合：后端不可达时首页只能展示错误态（这是本次有意设计的行为）
- `typescript` 与 `eslint` 未能用上最新大版本：`typescript-eslint` 的 peer 约束要求 `<6.1.0`，`eslint-config-next` 要求 `eslint ^9`，因此锁定 6.0.3 / 9.39.5
- `next build` 会自动改写 `tsconfig.json`（`jsx: react-jsx`、`include` 增加 `.next` 类型目录），需接受该托管行为

**触发重新评估的条件**

- 需要浏览器直连后端或对接多个后端（引入 Route Handler / BFF）
- 页面数量增长到需要共享状态与复杂路由（引入状态方案与路由约定）
- `typescript-eslint` 解除 peer 约束后可升级 TypeScript 7 / ESLint 10

## 关联

- 探索与设计：`docs/design/swap-frontend-to-nextjs.md`
- 变更记录：`openspec/changes/swap-frontend-to-nextjs/`（proposal / design / tasks / specs）
- 规格：`openspec/specs/frontend-shell/spec.md`（归档后合并）
- 同步文档：`README.md`、`src/README.md`、`AGENTS.md`、`openspec/config.yaml` → `context`
- 回退方式：在 `frontend/` 子仓库检出切换前的提交（Vue 版本最后一次提交），顶层 `git add frontend` 更新指针；无数据迁移，回退无副作用
