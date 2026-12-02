# Design

## Context

现状见 proposal.md 与相关规格：`app/layout.tsx` 的 metadata 仍是脚手架文案；`app/globals.css` 使用 shadcn 灰阶 token（`oklch(* 0 0)`）；HERO 由 `components/home/hero.tsx` 渲染，内容模型是 `HeroContent`（slogan/subtitle/imageUrl/imageAlt/searchPlaceholder），已有 11 个单测覆盖；`public/` 只有摄影图，无图标资产。

约束：shadcn 语义 token 是全局的，所有组件（button/select/card/input）都消费同一批 CSS 变量；测试栈为 Vitest + Testing Library，jsdom 不执行 Tailwind 编译。

## Goals / Non-Goals

**Goals:**

- 品牌名、标题、描述、图标、分享元数据有唯一来源，后续换文案只改一处
- 品牌色板通过语义 token 注入，组件类名零改动
- 对比度可以作为单元测试断言，而不是靠肉眼

**Non-Goals:**

- 不引入新运行时依赖（不装 culori/colorjs，不新增字体包）
- 不改 Java 包根、Maven 坐标、Git 仓库名
- 不做暗色模式切换 UI（仅同步变量值）

## Decisions

### D1 品牌常量集中在一个模块

新增 `frontend/lib/brand.ts`：`BRAND_NAME = 'WanderChina'`、`BRAND_TAGLINE`、`BRAND_DESCRIPTION`、`BRAND_TITLE`。`layout.tsx` 与 `hero.tsx` 引用同一常量。

否决：在 metadata 与 hero 各自硬编码——两处漂移后无法保证「品牌名唯一来源」规格。

### D2 标题用模板而非拼接

`metadata.title` 采用 `{ default: BRAND_TITLE, template: '%s | WanderChina' }`，首页标题即「WanderChina | Explore China the Local Way」；`description` 用英文定位文案（面向外国游客）。

否决：只写品牌名——标签页无信息量，也不满足「含页面主题」的表达；中文标题——目标用户是外国游客，hero 已全英文。

### D3 图标用 `app/icon.svg` 文件约定

朱砂底圆角方块 + 白色衬线「W」的纯 SVG，Next App Router 自动注入 `<link rel="icon">`，无需二进制 ico。

否决：`public/favicon.ico`（二进制资产难审阅、多尺寸维护成本高）；`app/icon.tsx` + ImageResponse（构建期开销大于收益）。

### D4 OG 图用 `app/opengraph-image.tsx` 动态生成

`ImageResponse` 输出 1200×630：宣纸底、朱砂 wordmark、英文定位句，字体用系统默认无衬线，全程不加载外部字体。

否决：静态 PNG（需设计资产，改文案要重做图）；含中文的 OG 图（ImageResponse 需额外 fetch 中文字体，构建脆弱且体积大）。

### D5 色板只替换语义 token 值

只改 `globals.css` 的 `:root` / `.dark` 变量值，类名与组件零改动：

| token | 值 | 用途 |
| --- | --- | --- |
| `--primary` | `oklch(0.52 0.16 32)` | 朱砂红，主按钮/链接 |
| `--primary-foreground` | `oklch(0.985 0.005 85)` | 主色上的文字 |
| `--background` | `oklch(0.985 0.008 85)` | 宣纸暖白 |
| `--foreground` | `oklch(0.25 0.02 50)` | 墨色正文 |
| `--accent` | `oklch(0.93 0.04 75)` | 浅琥珀 hover/选中 |
| `--ring` | 同 `--primary` | 焦点环 |
| `--muted` / `--border` | 低饱和暖灰 | 辅助面与描边 |

`.dark` 同步一组等价值（背景 `oklch(0.22 0.01 50)`、primary 提亮到 `oklch(0.66 0.14 32)` 保证深底上可读）。

否决：直接写 Tailwind 颜色类（`bg-[#C4552D]`）——绕过主题变量，未来换色要全局搜索；引入第三方主题包——为一个色板增加依赖不划算。

### D6 wordmark 用段落而不是抢占 h1

HERO 内容列顶部加一行 `<p>`（字距加宽、字号小、全大写或首字母大写）承载「WanderChina」，`h1` 继续是 slogan。

否决：wordmark 改 `h1`、slogan 降级——改变页面标题语义与 SEO 结构，且会让既有 hero 测试的标题断言失去意义。

### D7 对比度用测试内联换算验证

在测试里内联 oklch→sRGB→相对亮度→WCAG 对比度的换算函数（约 30 行），解析 `globals.css` 的 `--primary` / `--primary-foreground` 断言 ≥ 4.5:1。

否决：引入 `culori` 或 `colorjs.io` 作为 devDependency——为单一断言增加依赖，违反「删得干净」的项目取向；靠人工目检——对比度不是视觉可判的稳定量。

### D8 文档命名更新只做最小集

`README.md` 标题与首段、`docs/product/vision.md` 标题 + 一句话定位 + 目标用户表（用已确认的游客定位）、`openspec/config.yaml` context 的项目名、`frontend/package.json` name 改 `wanderchina-frontend`（package-lock 两处同步）、`backend/pom.xml` description 改「WanderChina 后端服务」。

否决：借机重写完整产品愿景——超出本 change 主题；改 Java 包根/groupId——机械改动会淹没品牌审查，留独立 change。

### D9 测试断言的落点

- `brand-identity`：metadata 抽为 `lib/site-metadata.ts` 后直接断言 title/description/openGraph（`next/font` 在 vitest 下不可执行，不能 import `layout.tsx`）；断言 `app/icon.svg` 与 `app/opengraph-image.tsx` 文件存在且 SVG 可解析
- `homepage-hero`：在既有 `hero.test.tsx` 增加 wordmark 用例（文本、位置在 slogan 之前）
- `ui-foundation`：解析 `globals.css` 断言 token 非灰阶 + 对比度

## Risks / Trade-offs

- 全局换色波及所有组件外观 → 只改 token 值 + 验收时逐区块截图目检（桌面/移动双视口）
- 朱砂主色对比度可能落在 4.4x 边缘 → 实施时先跑对比度测试，未达标微调 L（±0.02）再定稿
- ImageResponse 在构建/边缘环境的行为差异 → 保持纯英文 + 系统字体；若构建失败，退化为静态 PNG（改 design 记录）
- 既有 hero 测试会因新增 wordmark 变化 → 属预期，先 RED 后 GREEN，不弱化断言
- 元数据改动对已分享链接的缓存不可控 → 无代码风险，仅需知晓 OG 缓存刷新延迟

## Migration Plan

无数据与接口迁移，部署即生效。回滚方式：revert 前端子仓库提交并回退顶层指针，色板与元数据均为纯声明式改动，无状态残留。

## Open Questions

无。
