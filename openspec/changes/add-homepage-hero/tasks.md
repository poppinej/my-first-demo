# Tasks

## 1. RED：测试先行

- [x] 1.1 编写 `frontend/components/home/hero.test.tsx`：mock `next/navigation` 的 `useRouter`；用例覆盖文案/`aria-label` 渲染、提交后 `push('/search?q=' + 编码值)`（含 `&` 与中文）、空白关键词不调用 `push`、`maxLength=100`、`fireEvent.error(img)` 后图片层移除且文案仍可读、响应式类名与 `priority` 属性断言；运行 `npm --prefix frontend run test:unit -- hero` 确认失败（组件不存在）
- [x] 1.2 将失败输出摘录保存至 `openspec/changes/add-homepage-hero/red-evidence.md` 作为 RED 证据

## 2. GREEN：实现

- [x] 2.1 生成 `frontend/public/hero-bg.jpg`（1920×1080 占位背景，生成工具不可用时用 `System.Drawing` 本地生成），确认文件存在且 `app/page.tsx` 构建后图片来源可解析
- [x] 2.2 实现 `frontend/components/home/hero.tsx`（`HeroProps` / `HeroContent` / `DEFAULT_HERO_CONTENT`，渐变兜底 + `next/image` `fill`/`priority`/`object-cover` + 遮罩 + 受控搜索表单），复跑任务 1.1 测试确认全绿
- [x] 2.3 修改 `frontend/app/page.tsx` 为 `<HomeShell hero={<Hero />} />`，复跑 `npm --prefix frontend run test:unit` 与 `run typecheck` 确认无回归

## 3. 全量验证与人工检查点

- [x] 3.1 运行 `npm --prefix frontend run typecheck`、`run lint`、`run test:unit`、`run build`，确认全部通过
- [x] 3.2 运行 `node .harness/gates/check.mjs` 确认退出码为 0
- [x] 3.3 人工目检（B1 hero 检查点）：双视口确认 HERO 背景/标语/副标题/搜索框排布（移动单列、桌面居中限宽）；提交搜索跳转 `/search?q=`（特殊字符编码正确，`/search` 404 属预期）；确认其余五插槽仍为骨架、`/health` 无回归

## 4. 提交与指针

- [x] 4.1 在 `frontend/` 子仓库提交并推送 `main`：提交信息说明「首页首屏缺少品牌表达与检索入口，新增 hero 单元并挂入 shell 插槽」，文件范围限定 `components/home/hero.tsx`、`components/home/hero.test.tsx`、`public/hero-bg.jpg`、`app/page.tsx`
- [x] 4.2 顶层仓库 `git add frontend openspec/changes/add-homepage-hero` 提交子模块指针与本 change 文档，运行 `openspec validate --all --strict` 确认通过

## Workflow follow-up

- 归档前运行 `openspec validate --all --strict`，确认 tasks 全勾并执行 `openspec archive add-homepage-hero`；归档时新增 `homepage-hero` 主规格。
- B1 剩余单元（platform-nav、ai-entry）在本 change 归档后逐个提案与实施（用户要求一个一个进行）。
- `/search` 结果页由后续独立单元交付；本 change 只锁定 `/search?q=` 跳转契约。
