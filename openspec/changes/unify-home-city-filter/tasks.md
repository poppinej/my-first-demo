# Tasks

## 1. CityTopicFilter 契约改造（组件层）

- [x] 1.1 改造 `frontend/components/home/city-topic-filter.test.tsx`：所有渲染传入城市选项（含杭州的 5 城），新增「`cities={null}` 时城市组不渲染、主题与重置可用」用例；运行 `npm --prefix frontend run test:unit -- city-topic-filter` 确认新用例失败（RED，现实现收到 null 会崩溃或仍渲染城市组）
- [x] 1.2 修改 `frontend/components/home/city-topic-filter.tsx`：`cities` 改为必填 `FilterOption[] | null`，移除 `CITIES` import 与缺省值，`null` 时不渲染城市下拉；运行 `npm --prefix frontend run test:unit -- city-topic-filter` 全绿 + `npm --prefix frontend run typecheck` 通过（GREEN）
  - 注：typecheck 依赖 `app/page.tsx` 同步传入必填 `cities`（任务 2.2），最终在 2.2 一并验证

## 2. 首页城市筛选切真源（页面层）

- [x] 2.1 改造 `frontend/app/page.test.tsx`：mock `@/lib/api` 的 `getCityOptions`（默认返回含杭州的 5 城），新增「`?city=hangzhou` 原样透传给两个联动区块」「`getCityOptions` 抛错时城市组隐藏且 city 不透传」两个用例；运行 `npm --prefix frontend run test:unit -- app/page` 确认新用例失败（RED）
- [x] 2.2 修改 `frontend/app/page.tsx`：`Promise.all` 并行取 `getCurrentUser()` 与 `getCityOptions()`（失败 `.catch(() => null)`）；city 合法性改为真源成员判断（null 时一律不透传）；把城市选项传给 `CityTopicFilter`；运行 `npm --prefix frontend run test:unit -- app/page` 全绿（GREEN，兼 typecheck 通过）

## 3. 清理内置城市常量

- [x] 3.1 删除 `frontend/components/home/filter-options.ts` 的 `CITIES` 常量，同步调整 `frontend/components/home/filter-options.test.ts`（去掉 CITIES 断言，哨兵与 `isKnownValue` 改用 `TOPICS`）；运行 `npm --prefix frontend run test:unit -- filter-options` 绿、`npm --prefix frontend run typecheck` 绿，且全仓检索 `CITIES` 无残留 import（仅剩 `attraction-filters.test.tsx` 的局部测试夹具，与被删常量无关）

## 4. 回归与门禁

- [x] 4.1 前端四件套全绿：`npm --prefix frontend run typecheck`、`run lint`、`run test:unit`（全量 571/571，含新增用例）、`run format:check`（新改文件经 prettier 修复）
  - 注：首轮全量单测出现 `markdown-editor.test.tsx` 3 例 flaky（并行时序，与本改动无关），单独复跑 5/5 绿、全量重跑 571/571 绿
- [x] 4.2 运行 `node .harness/gates/check.mjs` 退出码 0（10/10 门禁通过；首次因 MySQL 服务停止失败，启动服务后全绿）
- [x] 4.3 运行 `openspec validate --all --strict` 通过（33/33）

## Workflow follow-up

- 代码评审（requesting-code-review），修复 Critical/High 后复跑门禁
- `frontend/` 子仓库提交并推送，顶层提交子模块指针
- 评审通过后归档 change（`openspec archive unify-home-city-filter`）
