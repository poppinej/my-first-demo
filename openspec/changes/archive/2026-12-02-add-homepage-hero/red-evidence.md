# RED 证据：homepage-hero 测试先行

## 命令

```powershell
npm --prefix frontend run test:unit -- hero
```

## 实现前的结果（RED）

```
 RUN  v5.1.2 D:/sdd-project/my-first-project/frontend

 ❯ components/home/hero.test.tsx (0 test)

 FAIL  components/home/hero.test.tsx [ components/home/hero.test.tsx ]
Error: Failed to resolve import "./hero" from "components/home/hero.test.tsx". Does the file exist?
  Plugin: vite:import-analysis
  File: D:/sdd-project/my-first-project/frontend/components/home/hero.test.tsx:4:0
  2  |  vi.mock("next/navigation", () => ({ useRouter: () => ({ push: pushMock }) }));
  3  |  const __vi_import_0__ = await import("@testing-library/react");
  4  |  const __vi_import_1__ = await import("./hero");
     |                                       ^

 Test Files  1 failed (1)
      Tests  no tests
```

## 失败原因判定

- 失败点在 `vite:import-analysis` 阶段：`components/home/hero.tsx` 尚未实现，测试无法导入被测组件，用例没有机会执行。
- 属于「组件缺失」的行为性失败，不是测试笔误；组件实现后红灯才可能转绿。

## GREEN 结果（实现之后）

- `npm --prefix frontend run test:unit -- hero`：`components/home/hero.test.tsx` 7 个用例全部通过。
- 全量 `npm --prefix frontend run test:unit`：全部测试通过，无回归。
