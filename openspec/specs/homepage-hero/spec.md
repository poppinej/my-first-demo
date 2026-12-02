# homepage-hero Specification

## Purpose

首页 HERO 区能力：品牌主视觉背景、标语与副标题、搜索框提交跳转，并提供空值防护、URL 编码、长度限制与图片失败兜底，移动端单列、桌面端居中限宽。

## Requirements

### Requirement: 首屏 Hero 内容渲染

首页 HERO 区 SHALL 渲染品牌 wordmark「WanderChina」、主视觉背景图、品牌标语、副标题与搜索输入框；wordmark 位于标语上方，全部文案在服务端渲染的初始 HTML 中即可见，背景图位于内容下层并覆盖整个 HERO 区。

#### Scenario: 完整渲染

- **WHEN** 用户访问首页 `/`
- **THEN** HERO 区自上而下显示品牌 wordmark、品牌标语、副标题与搜索框，背景图铺满 HERO 区且不拉伸变形
- **AND** wordmark 文本为「WanderChina」，且位于标语上方
- **AND** wordmark、标语、副标题与搜索框在背景图之上清晰可读

#### Scenario: 背景图加载失败

- **WHEN** 背景图资源加载失败（404 或网络错误）
- **THEN** HERO 区显示兜底深色背景，wordmark、标语、副标题与搜索框仍完整可读
- **AND** 搜索框仍可提交并跳转至 `/search?q=<关键词>`

#### Scenario: 小屏下 wordmark 完整显示

- **WHEN** 视口宽度小于 768px
- **THEN** wordmark 文本完整显示、不被裁切或折行成不可读片段

### Requirement: 搜索提交跳转

用户在搜索框提交关键词时，系统 SHALL 跳转至 `/search?q=<关键词>`，关键词 MUST 做完整 URL 编码；提交内容为空白时不跳转，输入长度 MUST 限制在 100 字符以内。

#### Scenario: 正常提交

- **WHEN** 用户输入 `Chengdu` 并提交（点击按钮或按 Enter）
- **THEN** 路由跳转至 `/search?q=Chengdu`
- **AND** 关键词首尾空白在跳转前被去除

#### Scenario: 特殊字符编码

- **WHEN** 用户输入 `Chengdu & Xi'an` 并提交
- **THEN** 跳转 URL 的 `q` 参数为完整 URL 编码后的值，query 结构不被破坏

#### Scenario: 空白关键词

- **WHEN** 搜索框为空或仅含空白字符时提交
- **THEN** 不发生路由跳转，输入框内容保持原样
- **AND** 输入框保持焦点，且不出现报错提示或弹层

#### Scenario: 超长输入

- **WHEN** 用户尝试输入超过 100 个字符
- **THEN** 输入框只保留前 100 个字符，已保留内容正常参与提交跳转

### Requirement: Hero 响应式与可访问性

HERO 区 SHALL 采用 mobile-first 响应式：移动端全部内容单列纵排且不被裁切；桌面端内容居中、搜索框限宽；搜索框 MUST 有可读的无障碍名称。

#### Scenario: 移动端单列

- **WHEN** 视口宽度小于 768px（含 640–767px 区间）
- **THEN** 标语、副标题与搜索框垂直堆叠、单列全宽排布，无横向溢出与裁切
- **AND** 搜索框与提交按钮均为全宽，不并排

#### Scenario: 桌面端居中限宽

- **WHEN** 视口宽度不小于 768px
- **THEN** HERO 内容水平居中，搜索框限宽显示
- **AND** 背景图按 `object-cover` 覆盖 HERO 区，不拉伸变形
