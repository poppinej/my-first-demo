# 任务清单：修复首页骨架与悬浮 AI 入口重叠

## 1. 测试先行

- [x] 1.1 在 `frontend/components/home/home-shell.test.tsx` 新增「根节点为悬浮 AI 入口预留底部留白」用例
- [x] 1.2 运行 `npm --prefix frontend run test:unit -- home-shell`，确认 1 failed / 4 passed，记录到 `red-evidence.md`

## 2. 实现

- [x] 2.1 `HomeShell` 根节点 `py-6` 改为 `pt-6 pb-24`（96px），其余类名不变
- [x] 2.2 重跑 home-shell 用例，确认 5/5 通过

## 3. 文档同步

- [x] 3.1 更新 `docs/specs/homepage-shell.md`：AI 入口由首页根级渲染、骨架预留底部安全区；响应式断点补注 `md(768px)` 起两列、`>=1024px` 必然多列
- [x] 3.2 更新 `docs/specs/homepage-ui-foundation.md`：`style=radix-nova`、`cn` 包依赖、第 7 个组件 `textarea`、品牌主题已由 brand 单元交付、build 验证记录
- [x] 3.3 更新 `docs/specs/homepage-platform-nav.md`：`icon` 可选、「图标缺失」兜底语义、常量文件 `platforms.tsx`、lucide 无品牌图标的替代方案
- [x] 3.4 更新 `docs/specs/homepage-ai-assistant-entry.md`：`Textarea` 组件、返回首页入口、Enter/Shift+Enter/IME、`h-dvh` 适配、Link 跳转
- [x] 3.5 更新 `docs/specs/homepage-city-topic-filter.md`：中文选项标签、`ALL_VALUE` 哨兵值、`isKnownValue`
- [x] 3.6 更新 `docs/specs/homepage-top-attractions.md`：评分无障碍文案改为中文实际值

## 4. 补测（characterization）

- [x] 4.1 `home-shell.test.tsx`：hero 与 ops-cards 同时为空时渲染 2 个骨架且顺序不变
- [x] 4.2 `platform-nav.test.tsx`：默认三个平台 URL 精确匹配
- [x] 4.3 `city-topic-filter.test.tsx`：根节点为纵向堆叠 + `md:flex-row`
- [x] 4.4 `app/assistant/page.test.tsx`：列表区 `flex-1 overflow-y-auto`、输入区贴底

## 5. 验证

- [x] 5.1 前端全量 `test:unit`、`lint`、`typecheck`、`build` 通过
- [x] 5.2 浏览器 CDP 五档视口复测：遮挡面积 0、无横向溢出、控制台错误 0，截图留存
- [x] 5.3 `openspec validate --all --strict` 通过
- [x] 5.4 `node .harness/gates/check.mjs` 退出码 0（`JAVA_HOME` 指向 JDK 17）

## 验证记录

- RED：home-shell 5 用例 1 failed / 4 passed（`AssertionError: expected '…' to contain 'pb-24'`），见 `red-evidence.md`
- GREEN：home-shell 6/6；前端全量 21 文件 119 用例全部通过
- 补测结果：platform-nav 7、city-topic-filter 11、assistant 9、ui-foundation 10 用例均通过（characterization，锁定既有行为）
- `format:check` / `lint` / `typecheck` / `build` 全部通过（build 输出 `Compiled successfully`）
- 浏览器 CDP 复测（1400×900、1024×800、768×900、700×900、390×844）：悬浮入口与最后卡片重叠面积均为 0，`scrollWidth === clientWidth`，控制台错误 0，截图见 `.tmp-verify/home-audit-*.png`
- 门禁：`node .harness/gates/check.mjs` 8/8 通过（后端 37 用例 + 前端 119 用例）
- `openspec validate --all --strict`：16 passed / 0 failed
