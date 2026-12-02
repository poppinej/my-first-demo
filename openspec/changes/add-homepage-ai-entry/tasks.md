# Tasks

## 1. RED：测试先行

- [x] 1.1 编写 `frontend/components/home/ai-entry.test.tsx`（入口为可读名称「AI 助手」的链接、`href="/assistant"`、根节点含 `fixed`/`right-*`/`bottom-*`/`z-50`、含 1 个 `svg`）与 `frontend/app/assistant/page.test.tsx`（标题/消息区/输入框/发送按钮渲染、发送 `hi` 追加用户消息与占位应答并清空输入、`scrollIntoView` 被调用、纯空白不发送、`maxLength === 500`、消息区 `role="log"`）；运行 `npm --prefix frontend run test:unit -- ai-entry assistant` 确认失败（组件与页面均不存在）
- [x] 1.2 将失败输出摘录保存至 `openspec/changes/add-homepage-ai-entry/red-evidence.md` 作为 RED 证据
- [x] 1.3 追加测试用例：页头「返回首页」链接（`href="/"`）、输入控件为 `textarea`、`Enter` 发送、`Shift+Enter` 只换行不发送、`isComposing` 的 `Enter` 不发送、stub `scrollHeight` 后输入使 `style.height` 更新；运行 `npm --prefix frontend run test:unit -- assistant` 确认新用例失败

## 2. GREEN：实现

- [x] 2.1 新建 `frontend/components/home/ai-entry.tsx`：`Button asChild` 包 `Link href="/assistant"`，`aria-label="AI 助手"`，`Bot` 图标，根节点 `fixed right-4 bottom-4 z-50 rounded-full shadow-lg`（桌面 `md:right-6 md:bottom-6`）；复跑任务 1.1 的 `ai-entry` 用例确认全绿
- [x] 2.2 新建 `frontend/app/assistant/page.tsx`：客户端组件，`h-dvh` 三段式（header / 消息区 `flex-1 overflow-y-auto` `role="log"` / 底部表单），`ChatMessage` 与 `PLACEHOLDER_REPLY`，发送先 `trim` 再追加两条消息并清空输入，输入 `maxLength=500`，`endRef.scrollIntoView` 守卫调用；复跑 `assistant` 用例确认全绿
- [x] 2.3 修改 `frontend/app/page.tsx` 在 `HomeShell` 之外并列渲染 `<AiEntry />`；复跑 `npm --prefix frontend run test:unit` 与 `npm --prefix frontend run typecheck` 确认无回归
- [x] 2.4 新建 `frontend/components/ui/textarea.tsx` 并改造 `frontend/app/assistant/page.tsx`：页头「返回首页」链接、`Input`→`Textarea`、`scrollHeight` 驱动自适应（上限 144px，`resize-none overflow-y-auto`）、`Enter` 发送 / `Shift+Enter` 换行 / `isComposing` 不发送；复跑 `assistant` 与全量 `npm --prefix frontend run test:unit` 确认全绿

## 3. 全量验证与人工检查点

- [x] 3.1 运行 `npm --prefix frontend run typecheck`、`run lint`、`run test:unit`、`run build`，确认全部通过
- [x] 3.2 运行 `node .harness/gates/check.mjs` 确认退出码为 0
- [x] 3.3 人工目检（B1 ai-entry 检查点）：首页右下悬浮入口在任意滚动位置可见、点击进入 `/assistant`；页头「返回首页」可回到 `/`；对话页发送 `hi` 出现用户消息与占位应答且无网络请求；空白不发送；输入上限 500；长文本输入时输入框增高、超限内部滚动；`Enter` 发送、`Shift+Enter` 换行；移动宽度下输入区贴底可见；`/health` 与既有单元（HERO、平台导航、四插槽骨架）无回归

## 4. 提交与指针

- [x] 4.1 在 `frontend/` 子仓库提交并推送 `main`：提交信息说明「首页缺少 AI 助手入口，补悬浮入口与本地占位对话页」，文件范围限定 `components/home/ai-entry.tsx`、`components/home/ai-entry.test.tsx`、`components/ui/textarea.tsx`、`app/assistant/page.tsx`、`app/assistant/page.test.tsx`、`app/page.tsx`
- [ ] 4.2 顶层仓库 `git add frontend openspec/changes/add-homepage-ai-entry` 提交子模块指针与本 change 文档，运行 `openspec validate --all --strict` 确认通过

## Workflow follow-up

- 归档本 change（同步 `homepage-ai-entry` 主规格）。
- B1 首页九单元全部完成后，进入 B2：`hot-posts` / `top-attractions` 共用后端 controller，建议合并做一次 API 契约评审。
