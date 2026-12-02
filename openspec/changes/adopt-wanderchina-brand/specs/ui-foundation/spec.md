# Spec Delta

## MODIFIED Requirements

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
