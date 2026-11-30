# RED 证据：ui-foundation 冒烟测试

## 命令

```powershell
npm --prefix frontend run test:unit -- ui-foundation
```

## 实现前的结果

```
 RUN  v5.1.2 D:/sdd-project/my-first-project/frontend

 FAIL  components/ui/ui-foundation.test.tsx [ components/ui/ui-foundation.test.tsx ]
Error: Failed to resolve import "@/components/ui/skeleton" from "components/ui/ui-foundation.test.tsx".
Does the file exist?
  Plugin: vite:import-analysis
  File: D:/sdd-project/my-first-project/frontend/components/ui/ui-foundation.test.tsx:15:25
  6  |  import { ScrollArea } from "@/components/ui/scroll-area";
  7  |  import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
  8  |  import { Skeleton } from "@/components/ui/skeleton";
     |                            ^
  9  |  import { cn } from "@/lib/utils";

 Test Files  1 failed (1)
      Tests   no tests
```

## 失败原因判定

- 失败点是 `@/components/ui/*` 的 6 个模块尚未生成（shadcn/ui 基座未引入），属于「功能缺失」，不是测试笔误。
- 整个测试文件在 `vite:import-analysis` 阶段即中断（`Tests no tests`），断言没有机会执行，说明该测试确实能拦住「组件缺失」这一行为。
- `@/` 别名已接通：2.3 阶段 `@/components/ui/*` 与 `@/lib/utils` 均解析成功。

## GREEN 结果（组件引入后）

命令：`npm --prefix frontend run test:unit -- ui-foundation`

结果：`components/ui/ui-foundation.test.tsx` 9 个用例全部通过（Test Files 1 passed，Tests 9 passed）。
