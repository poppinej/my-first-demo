# RED 证据：homepage-platform-nav 测试先行

## 命令

```powershell
npm --prefix frontend run test:unit -- platform-nav
```

## 实现前的结果（RED）

```
 RUN  v5.1.2 D:/sdd-project/my-first-project/frontend

 ❯ components/home/platform-nav.test.tsx (0 test)

 FAIL  components/home/platform-nav.test.tsx [ components/home/platform-nav.test.tsx ]
Error: Failed to resolve import "./platform-nav" from "components/home/platform-nav.test.tsx". Does the file exist?
  Plugin: vite:import-analysis
  File: D:/sdd-project/my-first-project/frontend/components/home/platform-nav.test.tsx:4:24
  3  |  import PlatformNav from "./platform-nav";
     |                           ^

 Test Files  1 failed (1)
      Tests  no tests
```

## 失败原因判定

- 失败发生在 `vite:import-analysis` 阶段：被测组件 `components/home/platform-nav.tsx` 尚未实现，用例未执行。
- 属「组件缺失」的行为性失败，不是测试笔误；实现后红灯才可能转绿。

## GREEN 结果（实现之后）

- `npm --prefix frontend run test:unit -- platform-nav`：`components/home/platform-nav.test.tsx` 6 个用例全部通过。
- 全量 `npm --prefix frontend run test:unit`：全部测试通过，无回归。
