# RED 证据 — add-homepage-city-topic-filter

按 tasks.md 的顺序记录每段「先失败、后通过」的证据。命令均在仓库根目录执行，`Push-Location frontend` 用于进入子仓库。

## 1. 选项常量与校验（任务 1.1）

```
$ Push-Location frontend; npx vitest run components/home/filter-options.test.ts
 RUN  v5.1.2 D:/sdd-project/my-first-project/frontend

 ❯ components/home/filter-options.test.ts (0 test)

 FAIL  components/home/filter-options.test.ts [ components/home/filter-options.test.ts ]
Error: Failed to resolve import "./filter-options" from "components/home/filter-options.test.ts". Does the file exist?

 Test Files  1 failed (1)
      Tests  no tests
```

失败原因：`filter-options.ts` 尚未创建，测试无法解析被测模块（预期红灯）。

## 2. 筛选器组件（任务 2.2）

```
$ Push-Location frontend; npx vitest run components/home/city-topic-filter.test.tsx

 RUN  v5.1.2 D:/sdd-project/my-first-project/frontend

 ❯ components/home/city-topic-filter.test.tsx (0 test)

 FAIL  components/home/city-topic-filter.test.tsx [ components/home/city-topic-filter.test.tsx ]
Error: Failed to resolve import "./city-topic-filter" from "components/home/city-topic-filter.test.tsx". Does the file exist?

 Test Files  1 failed (1)
      Tests  no tests
```

失败原因：`city-topic-filter.tsx` 尚未创建（预期红灯）。实现后同一命令 10/10 通过。

## 3. 页面装配与非法值拦截（任务 3.1）

```
$ Push-Location frontend; npx vitest run app/page.test.tsx

 RUN  v5.1.2 D:/sdd-project/my-first-project/frontend

 ❯ app/page.test.tsx (4 tests | 4 failed) 46ms
   × 筛选器进入专属插槽，位于运营卡片与热门帖子之间且不再是骨架
   × 合法 city/topic 原样透传给两个联动区块与筛选器
   × 非法城市值不透传给联动区块，筛选器回落「全部」
   × 合法与非法并存时只透传合法维度

TestingLibraryElementError: Unable to find an accessible element with the role "combobox" and name "城市"
...  <section aria-label="城市与主题筛选"><div data-slot="skeleton" ... /></section>

Error: expect(element).toHaveAttribute("data-city", "")
Received: data-city="atlantis"

Error: expect(element).toHaveAttribute("data-topic", "")
Received: data-topic="not-a-topic"
```

失败原因：`page.tsx` 尚未装配筛选器（插槽仍为骨架），且尚未拦截非法参数（非法值原样透传给区块）。
