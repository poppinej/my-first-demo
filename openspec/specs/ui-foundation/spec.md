# ui-foundation Specification

## Purpose

提供前端统一 UI 组件基座：基础 UI 组件（按钮、输入框、卡片、骨架占位、下拉选择、滚动区域）与类名合并工具的存在性、统一导入契约与可渲染性，供首页各区块单元消费。

## Requirements

### Requirement: 基础 UI 组件可导入渲染

前端 SHALL 提供 6 个基础 UI 组件（button、input、card、skeleton、select、scroll-area），业务代码 SHALL 能通过路径别名 `@/components/ui/<组件名>` 导入，且默认用法渲染时无运行时错误。

#### Scenario: 组件导入与渲染

- **WHEN** 冒烟测试按 `@/components/ui/*` 契约导入全部 6 个组件并各渲染一个最小用例
- **THEN** TypeScript strict 下类型解析正确，全部用例渲染成功且无运行时错误

#### Scenario: 组件缺失时测试失败

- **WHEN** 任一组件尚未生成（或被删除）
- **THEN** 冒烟测试运行失败，报告模块不存在

### Requirement: 类名合并工具行为

前端 SHALL 提供类名合并工具 `cn`：接受若干类名入参（含条件假值），输出合并后的类名串，且对 Tailwind 冲突类按后者优先消解。

#### Scenario: 合并与冲突消解

- **WHEN** 调用 `cn('px-2', 'px-4', 'text-sm')`
- **THEN** 输出串包含 `text-sm`，且 `px-2` 与 `px-4` 冲突时仅保留 `px-4`

#### Scenario: 条件假值忽略

- **WHEN** 调用 `cn('a', false && 'b', undefined, 'c')`
- **THEN** 输出串仅含 `a` 与 `c`

### Requirement: 设计变量注入不破坏现有样式

前端全局样式 SHALL 注入 WanderChina 品牌设计变量（CSS 变量块，至少覆盖 primary、primary-foreground、background、foreground、accent、ring）；主色按钮上的前景文字对比度 MUST 不低于 4.5:1，且注入后现有页面渲染 SHALL 不发生样式回归。

#### Scenario: 现有页面无样式回归

- **WHEN** 设计变量注入 `globals.css` 后加载现有页面
- **THEN** 页面结构与基础样式渲染正常，无样式缺失或错乱

#### Scenario: 品牌主色对比度达标

- **WHEN** 计算 primary 与其前景色 primary-foreground 的对比度
- **THEN** 对比度不低于 4.5:1

#### Scenario: 品牌色在交互元素上生效

- **WHEN** 用户打开首页并查看主操作按钮与键盘焦点环
- **THEN** 二者使用品牌主色，与未注入品牌色板前的灰阶外观可区分

### Requirement: 引入后全量门禁通过

UI 基座引入后，前端全量检查（typecheck、lint、test、build）SHALL 全部通过，门禁整体退出码 SHALL 为 0。

#### Scenario: 门禁全绿

- **WHEN** 执行 `npm --prefix frontend run typecheck`、`run lint`、`run test:unit`、`run build` 与 `node .harness/gates/check.mjs`
- **THEN** 全部命令通过，门禁退出码为 0
