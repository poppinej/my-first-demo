# 任务清单

## 1. RED：先让缺口暴露

- [x] 1.1 在 `frontend/components/home/hero.test.tsx` 增补断点用例：表单类名含 `flex-col` 与 `md:flex-row`，且不含 `sm:flex-row`。验证：`npm --prefix frontend run test:unit -- components/home/hero.test.tsx` 应失败。
- [x] 1.2 增补点击提交用例：`fireEvent.click` 提交按钮后 `push` 被调用。验证：同上；若直接通过记为 characterization 补测。
- [x] 1.3 增补焦点用例：空白提交后 `expect(input).toHaveFocus()` 且 `queryByRole('alert')` 为 null。验证：应失败。
- [x] 1.4 增补受控裁剪用例：输入 101 字符后输入框值为 100 字符。验证：应失败。
- [x] 1.5 增补 `sizes` 用例：断言 `(min-width: 768px) 1152px, 100vw`。验证：应失败。
- [x] 1.6 保留 RED 证据：把 1.1/1.3/1.4/1.5 的失败输出写入 `openspec/changes/fix-homepage-hero-gaps/red-evidence.md`。

## 2. GREEN：最小实现

- [x] 2.1 `frontend/components/home/hero.tsx`：表单 `sm:flex-row` → `md:flex-row`。
- [x] 2.2 同文件：`useRef<HTMLInputElement>` + 空白分支 `focus()` 后返回。
- [x] 2.3 同文件：`onChange` 中 `slice(0, MAX_KEYWORD_LENGTH)`；`sizes` 改为 `(min-width: 768px) 1152px, 100vw`。
- [x] 2.4 验证：`npm --prefix frontend run test:unit -- components/home/hero.test.tsx` 全绿。

## 3. 补失败态与边界证据

- [x] 3.1 `hero.test.tsx`：图片 `error` 后仍能提交并跳转，且根节点仍含 `bg-gradient-to-br`。
- [x] 3.2 `hero.test.tsx`：100 字符关键词提交得到 `/search?q=<100 字符>`。
- [x] 3.3 验证：`npm --prefix frontend run test:unit`（全量）无回归。

## 4. 规格同步

- [x] 4.1 `docs/specs/homepage-hero.md`：包含功能补品牌 wordmark；3.3 接口补 Enter 与空白回焦；Out of Scope 补 `/search` 尚未落地的边界；验收清单补点击/Enter、焦点、失败态可交互、100 字符边界、sizes。
- [x] 4.2 验证：`openspec validate --all --strict` 通过。

## 5. 验证与交付

- [x] 5.1 `npm --prefix frontend run lint` 与 `npm --prefix frontend run typecheck` 通过。
- [x] 5.2 `node .harness/gates/check.mjs` 退出码 0。
- [x] 5.3 浏览器实机验证：桌面 1400、移动 390、断点 700px、DevTools 拦截 `hero-bg.jpg` 模拟 404，并观察 LCP 元素。
- [x] 5.4 在 `frontend/` 提交到分支 `fix/homepage-hero-spec-gaps`；顶层提交 change 文档与子模块指针。

## 验证记录

- RED：16 个用例中 4 个失败（断点、焦点、裁剪、sizes），见 `red-evidence.md`。
- GREEN：`hero.test.tsx` 16/16、全量 113/113、后端 37/37 通过。
- 静态检查：prettier `--check`、`eslint .`、`tsc --noEmit` 均无输出即通过。
- 门禁：`node .harness/gates/check.mjs` 8/8 通过（需 `JAVA_HOME=D:\coder\jdk\graalvm17`，默认 JDK 8 会让 spotless 插件加载失败）。
- 浏览器（CDP 真实视口，非 CSS 模拟）：
  - 1400×900：`flexDirection=row`，表单 448px，输入框 390px 与按钮同排（`sameRow=true`）。
  - 700×900：`flexDirection=column`，输入框与按钮各 636px 全宽、上下堆叠（240/300 的 top 差）。
  - 390×844：`flexDirection=column`，两者各 326px 全宽，`scrollWidth=clientWidth=390` 无横向溢出。
  - Enter 提交：URL 变为 `/search?q=Chengdu`（目标页 404 为已知边界）。
  - 空白提交：URL 不变、`activeElement` 仍为搜索框、`role="alert"` 数量 0。
  - console error：0 条。
- LCP：headless 下 `performance.getEntriesByType('largest-contentful-paint')` 为空，无法读取数值；已确认 SSR HTML 含 `rel="preload" as="image"`，且其 `imageSizes` 为新值、`fetchPriority="high"`，作为 LCP 优先级的结构证据。
