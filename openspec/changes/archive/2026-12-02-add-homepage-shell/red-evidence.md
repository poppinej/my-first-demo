# RED 证据：homepage-shell 测试先行

## 1. HomeShell 组件测试

### 命令

```powershell
npm --prefix frontend run test:unit -- home-shell
```

### 实现前的结果（RED）

```
 RUN  v5.1.2 D:/sdd-project/my-first-project/frontend

 ❯ components/home/home-shell.test.tsx (0 test)

 FAIL  components/home/home-shell.test.tsx [ components/home/home-shell.test.tsx ]
Error: Failed to resolve import "./home-shell" from "components/home/home-shell.test.tsx". Does the file exist?
  Plugin: vite:import-analysis
  File: D:/sdd-project/my-first-project/frontend/components/home/home-shell.test.tsx:4:22
  1  |  import { render, screen } from "@testing-library/react";
  2  |  import { describe, expect, it } from "vitest";
  3  |  import HomeShell from "./home-shell";
     |                         ^

 Test Files  1 failed (1)
      Tests  no tests
```

### 失败原因判定

- 失败点在 `vite:import-analysis` 阶段：`components/home/home-shell.tsx` 尚未实现，测试文件无法导入被测组件，用例没有机会执行。
- 属于「组件缺失」的行为性失败，不是测试笔误，能够拦住「未实现却声称完成」的情形。

## 2. `/health` 诊断页测试

### 命令

```powershell
npm --prefix frontend run test:unit -- health
```

### 实现前的结果（RED）

```
 RUN  v5.1.2 D:/sdd-project/my-first-project/frontend

 ❯ app/health/page.test.tsx (0 test)

 FAIL  app/health/page.test.tsx [ app/health/page.test.tsx ]
Error: Failed to resolve import "./page" from "app/health/page.test.tsx". Does the file exist?
  Plugin: vite:import-analysis
  File: D:/sdd-project/my-first-project/frontend/app/health/page.test.tsx:5:0
  5  |  const __vi_import_2__ = await import("./page");
     |                                       ^

 Test Files  1 failed (1)
      Tests  no tests
```

### 失败原因判定

- 失败原因是 `app/health/page.tsx` 路由页尚未创建（健康检查仍绑定在 `/` 首页），测试无法导入被测页面。
- 该失败发生在导入解析阶段，属于「功能缺失」；页面创建后用例才有机会执行，红灯有效。

## 3. GREEN 结果（实现之后）

- `npm --prefix frontend run test:unit -- home-shell`：`components/home/home-shell.test.tsx` 4 个用例全部通过。
- `npm --prefix frontend run test:unit -- health`：`app/health/page.test.tsx` 2 个用例全部通过。
- 全量 `npm --prefix frontend run test:unit`：全部测试通过，无回归。
