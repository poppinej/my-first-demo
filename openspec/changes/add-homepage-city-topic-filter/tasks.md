# Tasks

## 1. 选项常量与校验（先测后写）

- [x] 1.1 新建 `frontend/components/home/filter-options.test.ts`：断言 CITIES / TOPICS 各 4 项、`value` 全为 kebab-case、`label` 非空、`ALL_VALUE` 不在两个清单内、`isKnownValue` 对合法值/非法值/`undefined` 的返回值；运行 `Push-Location frontend; npx vitest run components/home/filter-options.test.ts`，确认因模块缺失而红灯。
- [x] 1.2 新建 `frontend/components/home/filter-options.ts`（`FilterOption`、`CITIES`、`TOPICS`、`ALL_VALUE`、`isKnownValue`），复跑 1.1 命令确认全绿。
- [x] 1.3 对上述两个文件运行 prettier 写格式化与 `npm --prefix frontend run typecheck`，确认无格式差异、无类型错误。

## 2. 筛选器组件（先测后写）

- [x] 2.1 在 `frontend/vitest.setup.ts` 注入 Radix Select 在 jsdom 所需的最小桩（`Element.prototype.hasPointerCapture`、`releasePointerCapture`、`scrollIntoView`），运行 `Push-Location frontend; npx vitest run` 确认现有套件无回归。
- [x] 2.2 新建 `frontend/components/home/city-topic-filter.test.tsx`：覆盖两组选项全量渲染与「全部」态、选城市/选主题写入 URL、双维度并存、保留 `from` 参数、切回「全部」删除该维度、重置删除两参数、无筛选时重置禁用并带 aria-label；用 `vi.hoisted` + `vi.mock('next/navigation')` 断言 `router.push` 收到的完整 URL；运行该文件确认红灯（组件尚不存在）。
- [x] 2.3 新建 `frontend/components/home/city-topic-filter.tsx`（客户端组件、两组受控 Select、重置按钮、`flex flex-col gap-3 md:flex-row` 响应式容器、Trigger 全宽），复跑 2.2 命令确认全绿。
- [x] 2.4 对新增组件与测试运行 prettier、`npm --prefix frontend run lint`、`npm --prefix frontend run typecheck`，确认三项均通过。

## 3. 页面装配与非法值拦截（先测后写）

- [x] 3.1 新建 `frontend/app/page.test.tsx`：把与筛选无关的区块 mock 为轻量桩，`await HomePage({ searchParams })` 后断言筛选器进入插槽（该位置不再渲染骨架、位于运营卡片与热门帖子之间）、合法 `city` / `topic` 原样透传给两个内容区块、`?city=atlantis` 透传为未筛选、合法与非法并存时只透传合法维度；运行该文件确认红灯。
- [x] 3.2 修改 `frontend/app/page.tsx`：用 `isKnownValue` 校验 `city` / `topic` 后再传参，并装配 `cityTopicFilter={<CityTopicFilter selectedCity={city} selectedTopic={topic} />}`；复跑 3.1 命令确认全绿，且 `frontend/components/home/home-shell.test.tsx` 等既有测试无回归。
- [x] 3.3 对 `app/page.tsx` 与 `app/page.test.tsx` 运行 prettier、lint、typecheck，确认三项均通过。

## 4. 全量回归与浏览器目检

- [x] 4.1 前端全量校验：`Push-Location frontend; npx vitest run`、`npm run lint`、`npm run typecheck`、`npm run build` 全部通过。
- [x] 4.2 启动后端（8081）与前端（5173），用浏览器目检并截图到 `.tmp-verify/`：桌面选中北京/美食后 URL 与两个区块内容变化而运营卡片不变、重置恢复未筛选、`?city=atlantis` 回落「全部」且请求不含 city、移动视口下两组筛选纵向全宽、键盘可打开下拉并选择。
- [x] 4.3 运行 `node .harness/gates/check.mjs`，退出码为 0（后端全量测试、spotless、前端 lint/typecheck/test 全部通过）。
- [x] 4.4 在 `frontend/` 子仓库提交本次改动（提交信息说明为什么改）并推送 `main`，确认 `git -C frontend log -1` 与远端一致。
- [x] 4.5 在顶层提交子模块指针与本次 change 文档（含 `tasks.md` 勾选），推送后确认工作区干净。
- [x] 4.6 运行 `openspec validate --all --strict`，确认 0 失败 0 警告。

## Workflow follow-up

- 评审通过后执行 `openspec archive add-homepage-city-topic-filter`，将增量规格合并进 `openspec/specs/homepage-city-topic-filter/spec.md`。
- 归档后复跑 `openspec validate --all --strict` 并提交归档改动。
