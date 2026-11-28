# Tasks

## 1. 脚手架替换与依赖锁定

- [x] 1.1 在 `frontend/` 执行 `npm view next version` / `npm view react version` / `npm view tailwindcss version`，把结果记录到 `openspec/changes/swap-frontend-to-nextjs/design.md` 的 Open Questions（实施记录），作为锁定版本
- [x] 1.2 删除 `frontend/src/`、`frontend/vite.config.ts`、`frontend/index.html`、`frontend/auto-imports.d.ts`、`frontend/components.d.ts`，验证 `frontend/` 下不再存在 `.vue` 文件
- [x] 1.3 重写 `frontend/package.json`：移除 Vue 体系依赖，加入 `next / react / react-dom / tailwindcss / vitest / @testing-library/react / @testing-library/jest-dom / jsdom / eslint / eslint-config-next / prettier / typescript`，脚本改为 `dev / build / start / lint / typecheck / test:unit / format:check`；执行 `npm --prefix frontend install`，验证生成 `package-lock.json` 且无报错
- [x] 1.4 建立 `frontend/tsconfig.json`（strict）、`frontend/next.config.ts`、`frontend/postcss.config.mjs`、`frontend/eslint.config.mjs`、`frontend/.prettierrc.json`、`frontend/vitest.config.ts`，并放置占位 `app/layout.tsx`、`app/page.tsx`、`app/globals.css`，验证 `npm --prefix frontend run typecheck` 通过
- [x] 1.5 更新 `frontend/.gitignore`（加入 `.next/`、`.env.local`、`next-env.d.ts` 的处理说明），验证 `git -C frontend status --short` 中不出现构建产物

## 2. 测试先行（RED）

- [x] 2.1 新建 `frontend/lib/api.test.ts`：mock 全局 `fetch`，覆盖成功解包、业务错误码、网络错误、HTTP 错误、非 JSON 响应；验证 `npm --prefix frontend run test:unit` 失败且失败原因指向 `lib/api.ts` 不存在
- [x] 2.2 新建 `frontend/components/retry-button.test.tsx`：覆盖渲染、点击触发传入的 action、pending 态；验证 `npm --prefix frontend run test:unit` 失败且失败原因指向组件不存在
- [x] 2.3 把两次 RED 的关键输出摘要粘贴到 `openspec/changes/swap-frontend-to-nextjs/design.md` 的风险或新增「验证记录」小节

## 3. 实现（GREEN）

- [x] 3.1 实现 `frontend/lib/api.ts`：`BACKEND_URL` 默认值只在此处出现，`getHealth()` 用 `fetch` + `no-store` + `AbortSignal.timeout`，保留统一响应解包与错误归一化；验证 `npm --prefix frontend run test:unit` 中 `lib/api.test.ts` 全部通过
- [x] 3.2 实现 `frontend/app/actions.ts`（Server Action 调用 `revalidatePath('/')`）与 `frontend/components/retry-button.tsx`（`'use client'` + `useTransition`）；验证 `retry-button.test.tsx` 通过
- [x] 3.3 实现 `frontend/app/page.tsx`（服务端获取健康状态、成功卡片、错误卡片）与 `frontend/app/layout.tsx`（metadata、全局样式）、`frontend/app/error.tsx`（兜底边界）；验证 `npm --prefix frontend run typecheck` 与 `npm --prefix frontend run build` 均通过
- [x] 3.4 新建 `frontend/.env.example`（`BACKEND_URL=http://localhost:8081`）并在 `frontend/README.md` 或根 README 的对应位置引用；验证 `npm --prefix frontend run dev` 能启动且端口为 5173

## 4. 联调验证

- [x] 4.1 启动后端（8081）与前端（5173），访问首页验证展示 `UP`、应用名与版本；记录到 `design.md` 验证记录
- [x] 4.2 停止后端后请求首页，验证返回 HTML 中直接包含「后端不可达」文案（可用 `curl` 检查初始 HTML）；重启后点击「重新检查」验证恢复 `UP`
- [x] 4.3 执行 `rg "http://localhost:8081" frontend --glob '!node_modules' --glob '!.next'`，验证字面量只出现在 `lib/api.ts` 默认值、`.env.example` 与测试中，页面与组件代码不出现

## 5. 门禁

- [x] 5.1 运行 `node .harness/gates/check.mjs`，验证退出码为 0（含前端 lint / typecheck / test:unit / format:check 与后端全部检查）
- [x] 5.2 运行 `openspec validate --all --strict`，验证本 change 校验通过

## 6. 治理文档同步

- [x] 6.1 更新 `openspec/config.yaml` 的 `context` 中 frontend 技术栈与端口/环境变量描述，验证 `openspec validate --all --strict` 仍通过
- [x] 6.2 更新 `AGENTS.md` 的子仓库表与目录地图中 frontend 技术栈，验证全文不再出现「Vite + Vue」作为当前技术栈的描述
- [x] 6.3 更新 `README.md` 的快速开始、技术栈表与端口说明（服务端直连、`BACKEND_URL`、5173），验证按文档命令可复现
- [x] 6.4 更新 `src/README.md` 的同步清单，使其与根 README 一致
- [x] 6.5 新增 `docs/decisions/0003-swap-frontend-to-nextjs.md`（决策、被否决方案、后果、回滚），验证其内容与 `docs/design/swap-frontend-to-nextjs.md` 无矛盾

## 7. 提交

- [ ] 7.1 在 `frontend/` 子仓库提交并推送到 `main`，验证 `git -C frontend log --oneline -1` 为新提交且 `git -C frontend status` 干净
- [ ] 7.2 在顶层 `git add frontend` 并提交治理文件，验证 `git submodule status` 指向 7.1 的 commit

## Workflow follow-up

- 评审通过后归档 change，由 OpenSpec 将 `specs/frontend-shell/` 合并进 `openspec/specs/frontend-shell/spec.md`。
- 归档后重新运行 `openspec validate --all --strict` 与 `node .harness/gates/check.mjs` 确认结果稳定。
