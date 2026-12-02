# RED 证据

## 1. 单测 RED（2026-12-02）

新增用例后运行：

```
npm --prefix frontend run test:unit -- home-shell
```

输出（节选）：

```
components/home/home-shell.test.tsx (5 tests | 1 failed) 45ms
FAIL components/home/home-shell.test.tsx > HomeShell > 根节点为悬浮 AI 入口预留底部留白，避免遮挡最后区块
AssertionError: expected 'mx-auto w-full max-w-6xl space-y-6 px…' to contain 'pb-24'
Expected: "pb-24"
Tests 1 failed | 4 passed (5)
```

## 2. 浏览器实测（修复前，CDP 五档视口）

滚动到底部，取 `a[aria-label="AI 助手"]` 与「热门景点」最后一个卡片 `getBoundingClientRect` 求交：

| 视口 | 重叠面积 |
|---|---|
| 1400×900 | 0 |
| 1024×800 | 1290 px² |
| 768×900 | 1290 px² |
| 700×900 | 760 px² |
| 390×844 | 764 px² |

同时确认五档 `scrollWidth === clientWidth`（无横向溢出）、控制台错误 0。
