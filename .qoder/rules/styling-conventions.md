---
trigger: always_on
---

# 样式与视觉约定（实施时按此写）

真源：`openspec/specs/ui-foundation/spec.md`、`openspec/specs/brand-identity/spec.md`、`frontend/app/globals.css`、`frontend/lib/brand.ts`。
与 spec 冲突时以 spec 为准。布局与数据逻辑见 `frontend-conventions.md`，本文件只管"长什么样"。

## 开工前 3 问

1. 这个颜色 / 圆角 / 间距有令牌吗？→ 有就用令牌（`bg-primary`、`text-muted-foreground`、`rounded-lg` 等），不要新造一个近似的颜色。
2. 需要新原子组件吗？→ 先看能否组合 `components/ui/*`（button、input、card、select、skeleton、scroll-area、textarea）。
3. 手机先看还是桌面先看？→ mobile-first：默认单列/小字号，从 `md:` 起加宽（现状：`grid-cols-1 md:grid-cols-2`、`text-3xl md:text-5xl`）。

## 写代码时（红线）

- `[门禁]` 主色与其前景对比度不低于 4.5:1（`app/brand-colors.test.ts` 断言 `--primary` / `--primary-foreground`，明暗两套都测）。
- `[自觉]` 不写 hex / rgb / oklch 字面量，也不写 `text-[#8B3A2F]` 这类任意值；颜色只来自 `globals.css` 的 `@theme inline` 令牌。
- `[自觉]` 条件类名用 `cn()`（`@/lib/utils`）；用模板字符串拼接会漏掉 Tailwind 冲突消解（`px-2` + `px-4` 后者不生效）。
- `[自觉]` 交互元素必须有可见的 `focus-visible` 环与可访问名称（可见文本或 `aria-label`）；纯图标按钮不能只有一个 `<svg>`。
- `[自觉]` 图片走 `next/image`；内容图必须有描述性 `alt`，纯装饰图 `aria-hidden`。背景图要准备加载失败时的兜底（参照 `hero.tsx` 的渐变兜底）。
- `[自觉]` 品牌文案从 `lib/brand.ts` 取（`BRAND_NAME` / `BRAND_TAGLINE` / `BRAND_DESCRIPTION`），不要在 JSX 里重复写。
- `[自觉]` 空态、错误态、加载态都要有可见呈现（`skeleton` 占位或明确文案），不留白块。

## 提交前

- 桌面 1400 与移动 390 两个视口各看一次；改动影响首屏时截图存档
- `npm --prefix frontend run lint` 与 `run format:check`
