# 修复 homepage-hero 的规格覆盖缺口

## Why

对 `homepage-hero` 主规格逐条 WHEN/THEN 做覆盖审计（20 个判定项，加权覆盖 78%），发现 1 处实现与规格直接冲突、7 处只有部分或无证据：

- 布局断点冲突：实现用 `sm:flex-row`（>=640px 横向），规格要求视口 <768px 全部单列全宽，640–767px 区间搜索框与按钮并排且按钮非全宽。
- 「点击按钮或按 Enter 提交」只有结构前提，无测试覆盖。
- 空白提交后「输入框保持焦点、不显示报错弹层」既无保障也无断言。
- 「背景图加载失败仍可交互」只验证了可读性。
- 「超过 100 个字符只保留前 100 个字符」只断言了 `maxLength` 属性，受控 `onChange` 无裁剪兜底。
- `sizes="100vw"` 与 HERO 实际被 shell `max-w-6xl` 限宽的渲染尺寸不符。

推迟的代价：断点冲突是 640–767px 用户可见的视觉缺陷；其余缺口在后续改样式、换图、接搜索结果页时没有回归护栏。

## What Changes

- 搜索表单断点由 `sm:flex-row` 改为 `md:flex-row`，与规格的 768px 边界对齐。
- 受控输入增加 100 字符裁剪兜底；空白提交时显式回焦输入框。
- `sizes` 改为按视口映射：桌面 1152px、移动 100vw。
- 补齐测试：点击按钮提交、Enter 的结构前提、焦点保持、无报错弹层、失败态可交互与兜底背景、100 字符边界提交、响应式断点。
- 同步 `docs/specs/homepage-hero.md`：补品牌 wordmark 元素、Enter 与焦点行为、`/search` 尚未落地的边界声明。

## Out of Scope

- 不实现 `/search` 搜索结果页（由 search 单元交付；本变更只在规格中显式声明跳转目标当前为 404）。
- 不做 LCP 数值达标承诺，只在浏览器验证中观察并记录。
- 不改动 HERO 视觉风格（渐变底色、圆角、遮罩层保持不变）。
- 不新增测试依赖（不引入 `@testing-library/user-event`）。

## Impact

- 受影响规格：`homepage-hero`
- 受影响代码：`frontend/components/home/hero.tsx`、`frontend/components/home/hero.test.tsx`
- 受影响文档：`docs/specs/homepage-hero.md`
- 子仓库：`frontend/`，分支 `fix/homepage-hero-spec-gaps`
