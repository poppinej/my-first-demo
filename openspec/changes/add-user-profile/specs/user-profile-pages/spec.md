# Spec Delta

## Purpose

定义 `/me` 个人资料页面的登录门禁、资料回填与编辑、保存与错误状态、头像兜底、兴趣上限以及双视口与可访问性行为。

## ADDED Requirements

### Requirement: 页面登录门禁与故障分流

`/me` SHALL 在服务端校验会话：无 `auth_token` 或资料接口返回 401、403、423 时 MUST 302 到 `/login?next=%2Fme`，MUST NOT 渲染表单；接口返回 502、网络失败或超时时 MUST NOT 重定向，MUST 渲染可读错误态与重试入口；MUST NOT 在服务端调用续期端点。

#### Scenario: 未登录访问

- **WHEN** 浏览器无 `auth_token` 访问 `/me`
- **THEN** 返回重定向到 `/login?next=%2Fme`
- **AND** 页面不出现任何表单控件

#### Scenario: 会话失效

- **WHEN** 资料接口返回 401、403 或 423
- **THEN** 重定向到登录页，且只重定向一次

#### Scenario: 后端不可达

- **WHEN** 资料接口返回 502 或请求超时
- **THEN** 页面渲染「个人资料暂时打不开」与重试入口
- **AND** 不跳转到登录页，页面不出现 500

#### Scenario: 重试后恢复

- **WHEN** 在错误态点击重试且后端恢复
- **THEN** 页面渲染已回填的表单
- **AND** 重试期间按钮显示进行中文案并禁用

### Requirement: 表单回填与空值呈现

`/me` SHALL 回填昵称、头像地址、简介与兴趣四项资料；昵称为空时输入框 MUST 以派生名（`用户` 加账号标识后 6 位）作为占位提示；头像为空时 MUST 渲染首字符圆形占位；兴趣 MUST 呈现 6 个固定标签且选中态与接口一致；MUST NOT 因字段为空而隐藏控件。

#### Scenario: 资料完整

- **WHEN** 接口返回四项均有值的资料
- **THEN** 三个输入值与兴趣选中态与响应一致

#### Scenario: 资料全空

- **WHEN** 接口返回四项均为空的新用户资料
- **THEN** 昵称输入框显示派生名占位，头像显示首字符，兴趣一项未选
- **AND** 计数分别为 `0 / 32`、`0 / 160`、`已选 0 / 5`

#### Scenario: 派生名不足六位

- **WHEN** 账号标识不足 6 位
- **THEN** 占位名使用标识的全部数字，不补零

### Requirement: 保存成功反馈

提交合法资料且接口返回 200 时，页面 MUST 就地显示成功提示，MUST NOT 跳转或刷新整页；表单值 MUST 以响应返回的资料覆盖；修改任一字段后成功提示 MUST 消失。

#### Scenario: 保存成功

- **WHEN** 提交四项合法资料且接口返回 200
- **THEN** 页面出现「资料已保存」，地址栏不变
- **AND** 表单值等于响应返回的资料

#### Scenario: 再次编辑清除提示

- **WHEN** 保存成功后修改昵称
- **THEN** 「资料已保存」不再显示

### Requirement: 字段级错误呈现

接口返回 400 且 `data.fields` 非空时，页面 MUST 在每个命中字段旁显示对应 `message`，MUST NOT 清空或回滚其他字段的输入；字段错误 MUST 通过 `aria-invalid` 与 `aria-describedby` 关联；多项错误 MUST 全部呈现，不合并。

#### Scenario: 单字段错误

- **WHEN** 接口返回 `field` 为 `nickname` 的 400
- **THEN** 昵称旁显示该 `message`
- **AND** 头像地址、简介与兴趣的已输入内容不变

#### Scenario: 多字段错误

- **WHEN** 接口同时返回 `nickname` 与 `bio` 两项错误
- **THEN** 两处均显示各自 `message`，顺序按服务端返回顺序

### Requirement: 保存中防重复提交

提交期间保存按钮 MUST 禁用并显示进行中文案，重复点击 MUST NOT 发出第二次请求；请求结束（成功或失败）后按钮 MUST 恢复可用。

#### Scenario: 连续点击

- **WHEN** 在保存请求返回前连续点击保存
- **THEN** 只发出一次请求
- **AND** 按钮处于禁用态并标记 `aria-busy="true"`

#### Scenario: 失败后恢复

- **WHEN** 保存因网络失败结束
- **THEN** 按钮恢复可用，已输入内容保留

### Requirement: 头像呈现与失败兜底

头像 SHALL 在地址为空或图片加载失败时渲染首字符圆形占位，MUST NOT 出现破图图标；图片 MUST 显式提供 `alt`；占位 MUST 由样式实现，MUST NOT 发起额外网络请求；清空地址输入后预览 MUST 立即回到占位。

#### Scenario: 无头像

- **WHEN** 头像地址为空
- **THEN** 预览显示昵称首字符或派生名首字符

#### Scenario: 图片加载失败

- **WHEN** 头像地址指向不可加载的资源
- **THEN** 预览切换为首字符占位
- **AND** 输入框中的地址不被清空

### Requirement: 兴趣选择与上限

兴趣 MUST 以 6 个可切换标签呈现，已选数量 MUST 可见；达到 5 个上限时未选中项 MUST 禁用并给出可达上限的说明；取消一项后 MUST 恢复可用；切换 MUST 可用键盘完成。

#### Scenario: 达到上限

- **WHEN** 已选中 5 个兴趣
- **THEN** 其余标签为禁用态且不可聚焦
- **AND** 计数显示 `已选 5 / 5` 并出现上限说明

#### Scenario: 解除上限

- **WHEN** 从 5 个取消到 4 个
- **THEN** 其余标签恢复可用，上限说明移除

#### Scenario: 键盘切换

- **WHEN** 键盘聚焦任一兴趣标签并按下空格或回车
- **THEN** 该标签的选中态翻转，`aria-pressed` 随之变化

### Requirement: 可访问性与双视口

`/me` MUST 在桌面 1400 与移动 390 视口下无横向溢出；所有交互元素 MUST 有可见 `focus-visible` 环与可访问名称；表单 MUST 有可访问名称；成功提示 MUST 通过常驻的 `role="status"` 区域播报；错误文本 MUST 使用 `role="alert"`。

#### Scenario: 移动端无溢出

- **WHEN** 在 390 宽度视口打开 `/me`
- **THEN** 页面为单列布局，保存按钮占满可用宽度
- **AND** 不出现横向滚动条

#### Scenario: 键盘遍历

- **WHEN** 从地址栏开始连续按 Tab
- **THEN** 依次经过头像地址、昵称、简介、6 个兴趣与保存
- **AND** 每个停留位置有可见焦点环

#### Scenario: 成功可被读屏播报

- **WHEN** 保存成功
- **THEN** `role="status"` 区域文本由空变为「资料已保存」
