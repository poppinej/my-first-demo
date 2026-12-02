# RED 证据

命令：`npm --prefix frontend run test:unit -- components/home/hero.test.tsx`

结果：`Tests 4 failed | 12 passed (16)`

## 失败项（实现缺口）

1. `表单在 768px 以下保持单列，桌面端才转横向`
   - `AssertionError: expected 'flex w-full flex-col gap-2 sm:flex-row md:max-w-md' to contain 'md:flex-row'`
   - 结论：640–767px 走 `sm:flex-row`，与规格的 768px 单列边界冲突。

2. `空白关键词提交后输入框保持焦点且不出现报错提示`
   - `Error: expect(element).toHaveFocus()`，实际焦点在 `<body>`。
   - 结论：空值分支没有回焦保障。

3. `超过 100 字符的输入只保留前 100 字符`
   - 输入 101 字符后输入框值为 101 字符。
   - 结论：只靠 `maxLength` 属性，受控状态无裁剪兜底。

4. `背景图按 shell 实际宽度声明 sizes`
   - `sizes="100vw"`，期望 `(min-width: 768px) 1152px, 100vw`。
   - 结论：与 `home-shell` 的 `max-w-6xl` 渲染宽度不一致。

## 直接通过（characterization 补测，非 RED）

- 点击提交按钮触发跳转
- 输入框与按钮满足 Enter 隐式提交的结构前提
- 100 字符关键词完整参与跳转
- 背景图加载失败后仍可提交且保留兜底背景
