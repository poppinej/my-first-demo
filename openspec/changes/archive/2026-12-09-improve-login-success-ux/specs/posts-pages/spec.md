# Spec Delta

## ADDED Requirements

### Requirement: 列表页提供发布入口

`/posts` 列表页 SHALL 在页头提供一个指向 `/posts/create` 的可聚焦「写攻略」入口。该入口 MUST 在列表有内容时同样呈现，MUST NOT 依赖空态才出现。未登录用户经该入口进入发布页时，SHALL 沿用发布页既有的登录门禁：跳转登录页并携带回到发布页的地址，登录成功后回到发布页。

#### Scenario: 有帖子时仍可看到发布入口

- **WHEN** 已登录用户打开存在帖子的 `/posts`
- **THEN** 页头出现指向 `/posts/create` 的「写攻略」入口

#### Scenario: 从列表进入发布页

- **WHEN** 用户点击列表页头的「写攻略」入口
- **THEN** 页面进入 `/posts/create` 并呈现发布表单

#### Scenario: 未登录经入口进入发布页

- **WHEN** 未登录用户点击列表页头的「写攻略」入口
- **THEN** 页面跳转到 `/login?next=%2Fposts%2Fcreate`
- **AND** 登录成功后回到 `/posts/create` 而非首页

#### Scenario: 列表为空时入口不重复缺失

- **WHEN** 站点没有任何已发布帖子时打开 `/posts`
- **THEN** 页头仍显示「写攻略」入口，空态原有发布提示保持可见
