---
trigger: always_on
---

# 前端约定（实施时按此写）

真源：`openspec/specs/frontend-shell/spec.md`、`openspec/specs/api-contract/spec.md`、ADR-0005、ADR-0006。
与 spec 冲突时以 spec 为准，并提 change 修正本文件。流程问题以 `AGENTS.md` 为准，本文件不复述流程。样式细则见 `styling-conventions.md`。

## 开工前 3 问

1. 数据在服务端取还是客户端取？`app/**/page.tsx` 默认是 async server component，直接调 `lib/api.ts`；只有需要交互的叶子组件才加 `'use client'`（现状：14 个文件，全是表单/筛选/轮播类）。
2. 这个形状后端有吗？→ 有就必须从 `lib/api-schema.d.ts` 派生类型，**不要手写 `{ code, message, data }` 之类的形状**。
3. 它属于哪一层？页面组合进 `app/`，业务组件进 `components/<域>/`（home / auth / assistant），原子组件进 `components/ui/`。

## 写代码时（红线）

- `[门禁]` 后端类型只从 `Schema<K>` / `Payload<K>` 派生（`lib/api.ts`）；`api-schema.d.ts` 由 `npm --prefix frontend run api:types` 生成并提交，`check-api-types.mjs` 会挡住未重新生成的情况。
- `[门禁]` 类型检查、lint、单测、格式必须全绿：`typecheck` / `lint` / `test:unit` / `format:check`。
- `[自觉]` 后端地址只在 `lib/api.ts` 的 `BACKEND_URL` 出现一次；业务代码不出现 `localhost:8081` 字面量，也不在组件里直接 `fetch` 后端。
- `[自觉]` 浏览器不直连后端：认证一类需要浏览器发起的请求走 `app/api/**` 同源转发（ADR-0005 / ADR-0006）。环境变量缺失时走 mock，不要硬编码地址。
- `[自觉]` `'use client'` 只加在真正需要状态/事件/浏览器 API 的组件上；加在页面上会把整棵子树变成客户端组件。
- `[自觉]` 文案与品牌信息从 `lib/brand.ts` 取，不在组件里散落 `WanderChina` 字面量。
- `[自觉]` 测试与被测文件同目录、同名前缀：`foo.tsx` ↔ `foo.test.tsx`（Vitest + Testing Library）。断言可观察行为（渲染结果、跳转、请求参数），不断言实现细节。

## 提交前

- `npm --prefix frontend run typecheck`、`run lint`、`run test:unit`、`run format:check`
- 改了取数逻辑：确认后端不可达时页面仍是可读错误态（`/health` 有先例），不要白屏
- 前端改动落在 `frontend/` 子仓库提交并推送，再回顶层更新指针
