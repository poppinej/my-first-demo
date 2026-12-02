# Tasks

## 1. 品牌常量与页面元数据（brand-identity）

- [x] 1.1 新建 `frontend/lib/brand.test.ts`：断言品牌常量存在、`BRAND_NAME === 'WanderChina'`、标题与描述非空；运行 `npx vitest run lib/brand.test.ts` 得到模块缺失的 RED，并把输出记入 `openspec/changes/adopt-wanderchina-brand/red-evidence.md`
- [x] 1.2 新建 `frontend/lib/brand.ts`，导出 `BRAND_NAME`、`BRAND_TAGLINE`、`BRAND_DESCRIPTION`、`BRAND_TITLE`；1.1 测试转 GREEN
- [x] 1.3 新建 `frontend/app/layout.metadata.test.ts`：断言 `metadata.title` 含 WanderChina 模板、`description` 与 `openGraph` 字段存在且不含「Learn App / 脚手架」；先跑出 RED
- [x] 1.4 更新 `frontend/app/layout.tsx` 的 metadata（title default/template、description、openGraph title/description），引用 1.2 常量；1.3 测试转 GREEN
- [x] 1.5 新建 `frontend/app/icon.svg`（朱砂底圆角方块 + 白色 W），并在 1.3 测试中补断言：文件存在、可解析为 SVG 且包含品牌色值
- [x] 1.6 新建 `frontend/app/opengraph-image.tsx`（`ImageResponse` 1200×630，宣纸底 + 朱砂 WanderChina + 英文定位，不加载外部字体）；在 1.3 测试中断言 `size` 与 `alt` 导出值含品牌名，并以 `npm --prefix frontend run build` 通过作为该文件的最终验证
- [x] 1.7 运行 `npx vitest run`（frontend 目录）确认新增元数据测试全绿且无回归

## 2. 品牌色板注入（ui-foundation）

- [x] 2.1 新建 `frontend/app/brand-colors.test.ts`：解析 `app/globals.css` 的 `:root` 与 `.dark` 变量，内联 oklch→sRGB→WCAG 对比度函数，断言 `--primary` 非灰阶（饱和度 > 0）且 primary/primary-foreground 对比度 ≥ 4.5:1；先跑出 RED
- [x] 2.2 按 design D5 替换 `frontend/app/globals.css` 的 `:root` 品牌 token（primary、background、foreground、accent、ring、muted、border）；`npx vitest run app/brand-colors.test.ts` 中 root 相关用例转 GREEN（dark 用例留待 2.3）
- [x] 2.3 同步替换 `.dark` 品牌 token（深底背景 + 提亮 primary），2.1 测试保持 GREEN
- [x] 2.4 运行 `npx vitest run` 确认全部既有组件测试无回归（换 token 不改类名）

## 3. 首屏品牌 wordmark（homepage-hero）

- [x] 3.1 在 `frontend/components/home/hero.test.tsx` 增加用例：渲染后存在文本「WanderChina」且其位置在标语之前、`h1` 仍为标语；先跑出 RED 并记入 `red-evidence.md`
- [x] 3.2 更新 `frontend/components/home/hero.tsx`：内容列顶部渲染 wordmark（引用 `BRAND_NAME`，小号字、加宽字距），`h1` 保持 slogan；3.1 测试转 GREEN
- [x] 3.3 在 3.1 测试中补小屏场景断言（wordmark 单行不折行），并在 `hero.tsx` 加 `whitespace-nowrap` 等样式使测试转 GREEN

## 4. 文档与包名文案统一

- [x] 4.1 更新 `README.md`：标题与首段改为 WanderChina 定位，保留工作流与命令正文；`Select-String -Path README.md -Pattern 'Learn App|my-first-project'` 确认无残留（允许出现仓库路径）
- [x] 4.2 更新 `docs/product/vision.md`：标题、一句话定位、目标用户表（首次来访/短期过境/有具体问题的外国游客）；文件内无空模板占位符
- [x] 4.3 更新 `openspec/config.yaml` 的 context 项目名与表述为 WanderChina；`openspec validate --all --strict` 仍通过
- [x] 4.4 更新 `frontend/package.json` 的 name 为 `wanderchina-frontend` 并同步 `package-lock.json` 两处 name；`npm --prefix frontend ci --dry-run` 或 `npm --prefix frontend run typecheck` 通过
- [x] 4.5 更新 `backend/pom.xml` 的 description 为「WanderChina 后端服务」；`mvn -f backend/pom.xml -q -DskipTests compile` 通过

## 5. 集成验证与提交

- [x] 5.1 运行前端全量 `typecheck`、`lint`、`test:unit`、`build`，全部通过
- [x] 5.2 运行 `node .harness/gates/check.mjs`（设 `JAVA_HOME=D:\coder\jdk\graalvm17`），退出码 0
- [x] 5.3 浏览器实测（桌面与移动视口）：标签页标题含 WanderChina、favicon 显示 W 徽标、首屏 wordmark 可见、主按钮为朱砂色、DevTools 中 `og:title/og:description/og:image` 存在且图片可访问，截图留档
- [x] 5.4 运行 `openspec validate --all --strict` 全量通过
- [x] 5.5 在 `frontend/` 子仓库提交并推送（brand 常量、metadata、icon、OG、色板、wordmark、测试、package.json）
- [x] 5.6 在 `backend/` 子仓库提交并推送（仅 pom description）
- [x] 5.7 在顶层仓库提交子模块指针与本 change 目录文档，并推送

## Workflow follow-up

- 代码评审通过且无 Critical / High 问题后，归档本 change 并同步 `brand-identity`、`homepage-hero`、`ui-foundation` 主规格
- 归档完成后提交顶层归档改动并推送
- 另行评估 Java 包根 `com.learn.app` 与 Maven groupId 的重命名 change（本 change 明确不做）
