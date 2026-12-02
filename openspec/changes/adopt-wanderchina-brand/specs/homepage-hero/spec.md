# Spec Delta

## MODIFIED Requirements

### Requirement: 首屏 Hero 内容渲染

首页 HERO 区 SHALL 渲染品牌 wordmark「WanderChina」、主视觉背景图、品牌标语、副标题与搜索输入框；wordmark 位于标语上方，全部文案在服务端渲染的初始 HTML 中即可见，背景图位于内容下层并覆盖整个 HERO 区。

#### Scenario: 完整渲染

- **WHEN** 用户访问首页 `/`
- **THEN** HERO 区自上而下显示品牌 wordmark、品牌标语、副标题与搜索框，背景图铺满 HERO 区且不拉伸变形
- **AND** wordmark 文本为「WanderChina」，且位于标语上方
- **AND** wordmark、标语、副标题与搜索框在背景图之上清晰可读

#### Scenario: 背景图加载失败

- **WHEN** 背景图资源加载失败（404 或网络错误）
- **THEN** HERO 区显示兜底深色背景，wordmark、标语、副标题与搜索框仍完整可读、可交互

#### Scenario: 小屏下 wordmark 完整显示

- **WHEN** 视口宽度小于 768px
- **THEN** wordmark 文本完整显示、不被裁切或折行成不可读片段
