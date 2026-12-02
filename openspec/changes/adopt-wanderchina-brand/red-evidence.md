# RED 证据

## 1. 品牌常量缺失（任务 1.1）

命令：`npx vitest run lib/brand.test.ts`（frontend 目录）

```
FAIL  lib/brand.test.ts
Error: Failed to resolve import "./brand" from "lib/brand.test.ts". Does the file exist?
 Test Files  1 failed (1)
      Tests  no tests
```

失败原因：`lib/brand.ts` 尚不存在，测试无法加载被测模块——属于预期 RED。

转 GREEN：新建 `lib/brand.ts` 导出四个品牌常量后，同一命令 2/2 通过。

## 2. 站点元数据缺失（任务 1.3）

命令：`npx vitest run app/layout.metadata.test.ts`（frontend 目录）

```
FAIL  app/layout.metadata.test.ts
Error: Failed to resolve import "@/lib/site-metadata" from "app/layout.metadata.test.ts". Does the file exist?
 Test Files  1 failed (1)
      Tests  no tests
```

说明：初版测试直接 import `layout.tsx` 的 metadata，因 `next/font` 在 vitest 下不可执行（`TypeError: Geist is not a function`）而无法成立；metadata 因此抽为 `lib/site-metadata.ts`，测试改指向该模块，仍属模块缺失的预期 RED。

转 GREEN：新建 `lib/site-metadata.ts` 并由 `layout.tsx` 引用后，同一命令 3/3 通过。

## 3. 色板仍为灰阶（任务 2.1）

命令：`npx vitest run app/brand-colors.test.ts`（frontend 目录）

```
FAIL  app/brand-colors.test.ts > 品牌色板 > 主色不是灰阶
AssertionError: expected 0 to be greater than 0.05
FAIL  app/brand-colors.test.ts > 品牌色板 > 背景为暖色而非纯白
FAIL  app/brand-colors.test.ts > 品牌色板 > dark 模式主色非灰阶且对比度达标
 Test Files  1 failed (1)
      Tests  3 failed | 1 passed (4)
```

说明：唯一通过的是「主色对比度」用例（灰阶主色对比度本就足够），它同时验证了测试内的 oklch→线性 sRGB→WCAG 换算函数可用；其余 3 条因饱和度恒为 0 失败，属换色前的预期 RED。

转 GREEN：替换 `:root` 品牌 token 后 root 相关用例通过，替换 `.dark` 后全部 4/4 通过。

## 4. 首屏缺少品牌 wordmark（任务 3.1）

命令：`npx vitest run components/home/hero.test.tsx`（frontend 目录）

```
FAIL  components/home/hero.test.tsx > Hero > 首屏渲染品牌 wordmark 且位于标语之前
TestingLibraryElementError: Unable to find an element with the text: WanderChina
 Test Files  1 failed (1)
      Tests  1 failed | 7 passed (8)
```

说明：HERO 当前只渲染 slogan、副标题与搜索框，没有任何可见品牌名；新增用例因找不到「WanderChina」而失败，属预期 RED。

转 GREEN：在内容列顶部渲染 brand 常量的 wordmark 后 8/8 通过；补小屏不折行断言后 9/9 通过。
