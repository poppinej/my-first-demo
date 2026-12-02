# RED 证据：homepage-ai-entry 测试先行

## 命令

```powershell
npm --prefix frontend run test:unit -- ai-entry assistant
```

## 实现前的结果（RED）

```
 RUN  v5.1.2 D:/sdd-project/my-first-project/frontend

 ❯ components/home/ai-entry.test.tsx (0 test)
 ❯ app/assistant/page.test.tsx (0 test)

 FAIL  components/home/ai-entry.test.tsx
Error: Failed to resolve import "./ai-entry" from "components/home/ai-entry.test.tsx". Does the file exist?

 FAIL  app/assistant/page.test.tsx
Error: Failed to resolve import "./page" from "app/assistant/page.test.tsx". Does the file exist?

 Test Files  2 failed (2)
      Tests  no tests
```

## 失败原因判定

- 两次失败都发生在 `vite:import-analysis` 阶段：被测的 `components/home/ai-entry.tsx` 与 `app/assistant/page.tsx` 尚未实现，用例未执行。
- 属「模块缺失」的行为性失败，不是测试笔误；实现后必须全部转绿。

## 覆盖的规格场景

- 悬浮入口可见与跳转（链接可访问名称、`href="/assistant"`、固定定位与层级）
- 对话页骨架渲染（标题、消息区 `role="log"`、输入框、发送按钮）
- 本地占位对话（发送追加两条消息、清空输入、滚动最新、零网络请求）
- 空白消息不发送（消息区保持为空、不滚动、无网络请求）
- 输入长度限制（`maxLength=500` 且 500 字符可发送）

## 追加用例的 RED（任务 1.3：返回首页 + 多行输入）

```powershell
npm --prefix frontend run test:unit -- assistant
```

```
 ❯ app/assistant/page.test.tsx (8 tests | 3 failed)
   × 页头提供返回首页链接
   × 输入区为多行控件并随内容自动增高，达到上限后停止增高
   × Enter 发送，Shift+Enter 只换行不发送
   ✓ 输入法组合状态下 Enter 不发送（尚无键盘处理器，假绿）
```

- 三项失败均为「行为未实现」：无返回首页链接、输入控件仍是单行 `input`、无 `Enter` 处理。
- IME 用例当前为假绿（没有键盘处理器自然不会发送），实现后仍需转绿。

